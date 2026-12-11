#!/usr/bin/env python3
"""Hooky ochrany dat (anonymizační vrstva kolem Claude).

  ochrana.py prompt    UserPromptSubmit  zablokuje prompt s osobními údaji a ukáže čistou verzi
  ochrana.py vystup    PostToolUse       přepíše výstup konektorů (Gmail, Disk ...) na tokeny
  ochrana.py odchozi   PreToolUse        vrátí tokeny na skutečné hodnoty v argumentech konektorů
  ochrana.py kontrola  PreToolUse        zakáže zápis souborů, příkazy, web a commity s osobními údaji
  ochrana.py stav      SessionStart      upozorní, když je ochrana oslabená (režim, chybějící seznam jmen)

Režim (proměnná OCHRANA_REZIM): blokuj (výchozí) | varuj | vypnuto.
Prompt začínající „[povoleno]“ projde, pokud v něm nejsou tajemství, karty ani rodná čísla.

Chyba hooku nikdy neshodí session (fail-open), ale je to RIZIKO: vypíše se viditelné varování,
Claude dostane pokyn to oznámit a událost se zapíše do logu. Riziko = tajný údaj, zablokovaná akce,
selhání hooku nebo oslabená ochrana. Běžné maskování (osobní údaj z e-mailu) je jen oznámení v kontextu.
Log obsahuje jen počty podle typu, nikdy hodnoty.
"""
from __future__ import annotations

import fnmatch
import json
import os
import re
import subprocess
import sys
import time
import traceback
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "ochrana-dat"))
import cisla  # noqa: E402
import scrubber as s  # noqa: E402

LOG = Path(os.environ.get("OCHRANA_LOG", s.KOREN / "log" / "ochrana.jsonl"))
NAHLED_MAX = 3000
PROJEKT = Path(os.environ.get("CLAUDE_PROJECT_DIR") or Path(__file__).resolve().parents[2])
# Datové soubory, které se při čtení (Read) čistí stejně jako výstup konektorů.
DATOVE_PRIPONY = {".csv", ".tsv", ".eml", ".vcf", ".ics", ".txt", ".log"}


def rezim() -> str:
    r = os.environ.get("OCHRANA_REZIM", "blokuj").lower()
    return r if r in {"blokuj", "varuj", "vypnuto"} else "blokuj"


def log(udalost: str, nastroj: str, pocty: dict, akce: str) -> None:
    try:
        LOG.parent.mkdir(parents=True, exist_ok=True)
        zaznam = {"ts": time.strftime("%Y-%m-%dT%H:%M:%S"), "udalost": udalost, "nastroj": nastroj, "nalezy": pocty, "akce": akce}
        with LOG.open("a", encoding="utf-8") as f:
            f.write(json.dumps(zaznam, ensure_ascii=False) + "\n")
    except OSError:
        pass


def vypis(data: dict) -> None:
    sys.stdout.write(json.dumps(data, ensure_ascii=False))


EVENT = {"prompt": "UserPromptSubmit", "vystup": "PostToolUse", "odchozi": "PreToolUse",
         "kontrola": "PreToolUse", "stav": "SessionStart"}


def riziko(zprava: str) -> dict:
    """Viditelné varování pro uživatelku (systemMessage). Používá se jen u skutečného rizika."""
    return {"systemMessage": f"RIZIKO – ochrana dat: {zprava}"}


def kontext(udalost: str, text: str) -> dict:
    """Pokyn pro Clauda, aby riziko oznámil v odpovědi."""
    return {"hookSpecificOutput": {"hookEventName": udalost, "additionalContext": text}}


# ------------------------------------------------------------------ prompt


def prompt(data: dict) -> None:
    text = data.get("prompt", "")
    if rezim() == "vypnuto" or not text:
        return
    cisty, nalezy = s.scrub(text)
    if not nalezy:
        return
    pocty = s.souhrn(nalezy)
    popis = ", ".join(f"{typ} ×{n}" for typ, n in sorted(pocty.items()))
    blok = any(n.trida == "blok" for n in nalezy)
    povoleno = text.lstrip().lower().startswith("[povoleno]")

    if povoleno and not blok:
        log("prompt", "-", pocty, "povoleno-uzivatelem")
        return
    if rezim() == "varuj" and not blok:
        log("prompt", "-", pocty, "varovani")
        vypis(
            {
                "hookSpecificOutput": {
                    "hookEventName": "UserPromptSubmit",
                    "additionalContext": f"Ochrana dat: prompt obsahuje osobní údaje ({popis}). "
                    "Neopakuj je ve výstupech, nezapisuj je do souborů ani do nástrojů.",
                }
            }
        )
        return

    nahled = cisty if len(cisty) <= NAHLED_MAX else cisty[:NAHLED_MAX] + "\n[… zkráceno]"
    if blok:
        rada = "Tajemství, platební karty a rodná čísla se nikdy neposílají. Pošli prosím znovu čistou verzi níže."
    else:
        rada = (
            "Pošli prosím znovu čistou verzi níže (tokeny se do odpovědi vrátí na původní hodnoty), "
            "nebo začni zprávu slovem [povoleno], pokud je to záměr."
        )
    reason = f"Ochrana dat: prompt nebyl odeslán, našla jsem {popis}.\n{rada}\n\n--- čistá verze ---\n{nahled}"
    log("prompt", "-", pocty, "zablokovano-blok" if blok else "zablokovano")
    odpoved = {
        "decision": "block",
        "reason": reason,
        "hookSpecificOutput": {"hookEventName": "UserPromptSubmit", "suppressOriginalPrompt": True},
    }
    if blok:
        odpoved.update(riziko(f"v promptu je tajný údaj ({popis}). Nic se neodeslalo. Pokud je to skutečné heslo, klíč nebo karta, bylo by ho dobré změnit."))
    vypis(odpoved)


# ------------------------------------------------------------------ finanční čísla (README, kapitola 8)

CTENI_DISKU = {"mcp__Google_Drive__read_file_content", "mcp__Google_Drive__download_file_content"}
TABULKOVE_TYPY = ("application/vnd.google-apps.spreadsheet", "text/csv", "spreadsheetml", "text/tab-separated-values")


def id_souboru(vstup: dict) -> str:
    for k in ("spreadsheetId", "spreadsheet_id", "fileId", "file_id"):
        if vstup.get(k):
            return str(vstup[k])
    return ""


def surova_tabulka(nastroj: str, vstup: dict, cfg: dict, odpoved=None) -> bool:
    """Čtení tabulky, která není brána: všechna čísla ve výstupu se zamaskují (přísný režim).
    Disk se počítá jen u tabulek a CSV (podle typu ve vstupu nebo ve výstupu)."""
    brana = cisla.brana(cfg)
    if nastroj in cisla.nastaveni(cfg)["nastroje_tabulek"]:
        return id_souboru(vstup) not in brana
    if nastroj in CTENI_DISKU and id_souboru(vstup) not in brana:
        typy = json.dumps(vstup, ensure_ascii=False) + (json.dumps(odpoved, ensure_ascii=False)[:20000] if odpoved is not None else "")
        return any(t in typy for t in TABULKOVE_TYPY)
    return False


def maskuj_ciselne_hodnoty(data, mapa: s.Mapa, pocty: dict):
    """Čísla uložená jako čísla (numberValue v get_spreadsheet) se v přísném režimu taky zamaskují.
    Struktura (sheetId, startRow, počty řádků) zůstává, protože není pod klíčem numberValue."""
    if isinstance(data, list):
        return [maskuj_ciselne_hodnoty(x, mapa, pocty) for x in data]
    if isinstance(data, dict):
        novy = {}
        for k, v in data.items():
            if k == "numberValue" and isinstance(v, (int, float)) and not isinstance(v, bool):
                novy[k] = mapa.token("CISLO", repr(v))
                pocty["CISLO"] = pocty.get("CISLO", 0) + 1
            else:
                novy[k] = maskuj_ciselne_hodnoty(v, mapa, pocty)
        return novy
    return data


# ------------------------------------------------------------------ výstup nástrojů


def vystup(data: dict) -> None:
    nastroj = data.get("tool_name", "")
    if rezim() == "vypnuto" or "tool_response" not in data:
        return
    if nastroj == "Read":
        pripona = Path(str((data.get("tool_input") or {}).get("file_path", ""))).suffix.lower()
        if pripona not in DATOVE_PRIPONY:
            return
    elif not nastroj.startswith("mcp__"):
        return
    cfg = s.nacti_pravidla()
    mapa = s.Mapa()
    pocty: dict[str, int] = {}
    blok_pocet = [0]
    prisne = surova_tabulka(nastroj, data.get("tool_input") or {}, cfg, data.get("tool_response"))

    def text(t: str) -> str:
        """Zpracuje jeden řetězec. Řetězec, který je sám JSON (konektory to dělají často),
        se rozparsuje, aby se nesahalo na id, a zase složí."""
        celkem_pred = sum(pocty.values())
        horni = t.lstrip()[:1]
        if horni in ("{", "["):
            try:
                obj = json.loads(t)
            except ValueError:
                obj = None
            if obj is not None:
                if prisne:
                    obj = maskuj_ciselne_hodnoty(obj, mapa, pocty)
                novy = s.projdi_json(obj, text, cfg["preskocit_klice"])
                return json.dumps(novy, ensure_ascii=False) if sum(pocty.values()) > celkem_pred else t
        if prisne:
            t, nalezy_cisel = cisla.maskuj_tabulku(t, mapa)
            for typ, n in nalezy_cisel.items():
                pocty[typ] = pocty.get(typ, 0) + n
        cisty, nalezy = s.scrub(t, mapa, cfg, ulozit=False)
        blok_pocet[0] += sum(1 for n in nalezy if n.trida == "blok")
        for typ, n in s.souhrn(nalezy).items():
            pocty[typ] = pocty.get(typ, 0) + n
        return cisty

    puvodni = data["tool_response"]
    if prisne:
        puvodni = maskuj_ciselne_hodnoty(puvodni, mapa, pocty)
    novy = s.projdi_json(puvodni, text, cfg["preskocit_klice"])
    if not pocty:
        return
    mapa.uloz()
    log("vystup", nastroj, pocty, "pseudonymizovano" if rezim() == "blokuj" else "pseudonymizovano-varuj")
    mcp = novy["content"] if isinstance(novy, dict) and isinstance(novy.get("content"), list) else novy
    popis = ", ".join(f"{typ} ×{n}" for typ, n in sorted(pocty.items()))
    odpoved = {
        "hookSpecificOutput": {
            "hookEventName": "PostToolUse",
            "updatedToolOutput": novy,
            "updatedMCPToolOutput": mcp,
            "additionalContext": f"Ochrana dat: ve výstupu nástroje {nastroj} bylo zamaskováno {popis}. "
            + ("Je to surová tabulka mimo bránu, proto jsou čísla tokeny (<CISLO_n>, <CASTKA_n>, <PROCENTO_n>). "
               "Nepočítej s nimi a neodhaduj je; analýzy dělej nad tabulkou brány. Tokeny se při zápisu zpět vrátí. "
               if prisne else "")
            + "Zmiň to Tereze jednou větou a nezkoušej údaje odhadovat.",
        }
    }
    if blok_pocet[0]:
        odpoved.update(riziko(f"výstup nástroje {nastroj} obsahoval tajný údaj (heslo, klíč, karta nebo rodné číslo). Byl utajen, ale stojí za to zjistit, odkud se tam vzal."))
    vypis(odpoved)


# ------------------------------------------------------------------ odchozí argumenty


# Nástroje, které odesílají zprávu. Tereza (11. 12. 2026): nic se neodesílá, vždy vznikne koncept
# a odešle ho ona sama v mailu nebo v Basecampu. Platí bez ohledu na režim ochrany a nejde to povolit v chatu.
ODESILACI_NASTROJE = {
    "mcp__Gmail__send_message", "mcp__Gmail__reply", "mcp__Gmail__forward",
    "mcp__Google_Calendar__respond_to_event",
}


def odchozi(data: dict) -> None:
    nastroj = data.get("tool_name", "")
    vstup = data.get("tool_input")
    if nastroj in ODESILACI_NASTROJE:
        log("odchozi", nastroj, {"ODESLANI": 1}, "zablokovano")
        vypis({"hookSpecificOutput": {
            "hookEventName": "PreToolUse",
            "permissionDecision": "deny",
            "permissionDecisionReason": (
                "Nic se neodesílá. Vytvoř koncept (mcp__Gmail__create_draft nebo update_draft) a napiš Tereze, "
                "kde ho najde. Odešle ho sama v mailu nebo v Basecampu."
            ),
        }})
        return
    if rezim() == "vypnuto" or not nastroj.startswith("mcp__") or vstup is None:
        return
    vystup_hooku: dict = {"hookEventName": "PreToolUse"}
    # Čtení surové tabulky (ne brány) jen se souhlasem Terezy; čísla ve výstupu se navíc zamaskují.
    cfg = s.nacti_pravidla()
    if rezim() == "blokuj" and nastroj in cisla.nastaveni(cfg)["nastroje_tabulek"] and surova_tabulka(nastroj, vstup, cfg):
        log("odchozi", nastroj, {"SUROVA_TABULKA": 1}, "dotaz-na-souhlas")
        vystup_hooku["permissionDecision"] = "ask"
        vystup_hooku["permissionDecisionReason"] = (
            "Ochrana dat: čtení surové tabulky s finančními čísly (není to brána). Povol jen pro údržbu vzorců; "
            "čísla ve výstupu se zamaskují na tokeny. Analýzy patří nad tabulku brány."
        )
    mapa = s.Mapa()
    pocet = [0]

    def obnov(t: str) -> str:
        novy = s.restore(t, mapa)
        if novy != t:
            pocet[0] += 1
        return novy

    if mapa.hodnoty:
        novy = s.projdi_json(vstup, obnov)
        if pocet[0]:
            log("odchozi", nastroj, {"TOKEN": pocet[0]}, "tokeny-obnoveny")
            # updatedInput nahrazuje celý objekt, proto posíláme všechna pole, ne jen změněná.
            vystup_hooku["updatedInput"] = novy
    if len(vystup_hooku) > 1:
        vypis({"hookSpecificOutput": vystup_hooku})


# ------------------------------------------------------------------ kontrola všeho, co jde ven


def cesta_povolena(cesta: str, cfg: dict) -> bool:
    """Soubory, kam osobní údaje smí (testy, data-private, vzorové konfigurace)."""
    if not cesta:
        return False
    try:
        rel = str(Path(cesta).resolve().relative_to(PROJEKT.resolve()))
    except ValueError:
        rel = cesta
    return any(fnmatch.fnmatch(rel, vzor) for vzor in cfg["povolene_cesty_zapisu"])


def pridane_radky_v_diffu(cfg: dict) -> list[str]:
    """Texty přidané v necommitnutých změnách (po souborech), bez povolených cest."""
    try:
        vystup_git = subprocess.run(
            ["git", "diff", "HEAD", "-U0", "--no-color"], cwd=PROJEKT, capture_output=True, text=True, timeout=15
        ).stdout
    except (OSError, subprocess.SubprocessError):
        return []
    soubory: dict[str, list[str]] = {}
    aktualni = None
    for radek in vystup_git.splitlines():
        if radek.startswith("+++ "):
            aktualni = radek[6:] if radek.startswith("+++ b/") else None
        elif radek.startswith("+") and aktualni:
            soubory.setdefault(aktualni, []).append(radek[1:])
    return ["\n".join(r) for cesta, r in soubory.items() if not cesta_povolena(cesta, cfg)]


def kontrola(data: dict) -> None:
    nastroj = data.get("tool_name", "")
    vstup = data.get("tool_input") or {}
    if rezim() == "vypnuto":
        return
    cfg = s.nacti_pravidla()
    if nastroj in {"Write", "Edit", "NotebookEdit"}:
        if cesta_povolena(str(vstup.get("file_path") or vstup.get("notebook_path") or ""), cfg):
            return
    texty: list[str] = []
    preskocit = {"file_path", "notebook_path", "old_string"}
    s.projdi_json(vstup, lambda t: texty.append(t) or t, preskocit)
    kam = {"Write": "soubor", "Edit": "soubor", "NotebookEdit": "soubor", "Bash": "příkaz",
           "WebSearch": "webové vyhledávání", "WebFetch": "webový požadavek"}.get(nastroj, "volání nástroje")
    if nastroj == "Bash" and re.search(r"\bgit\s+commit\b", str(vstup.get("command", ""))):
        texty += pridane_radky_v_diffu(cfg)
        kam = "commit"
    pocty: dict[str, int] = {}
    for t in texty:
        for typ, n in s.souhrn(s.najdi(t, cfg)).items():
            pocty[typ] = pocty.get(typ, 0) + n
    if not pocty:
        return
    popis = ", ".join(f"{typ} ×{n}" for typ, n in sorted(pocty.items()))
    if rezim() == "varuj":
        log("kontrola", nastroj, pocty, "varovani")
        return
    log("kontrola", nastroj, pocty, "zakazano")
    vypis(
        {
            **riziko(f"zablokováno: {kam} obsahoval osobní údaje ({popis}). Nic se nezapsalo ani neodeslalo."),
            "hookSpecificOutput": {
                "hookEventName": "PreToolUse",
                "permissionDecision": "deny",
                "permissionDecisionReason": (
                    f"Ochrana dat: {kam} obsahuje osobní údaje ({popis}). Nezapisuj je do souborů, příkazů, commitů "
                    "ani na web. Použij tokeny (<EMAIL_1>), data-private/ pro surové exporty, nebo požádej Terezu "
                    "o výjimku v pravidla.json (povolene_cesty_zapisu)."
                ),
            }
        }
    )


def stav(_data: dict) -> None:
    """SessionStart: upozorní, když je ochrana oslabená nebo neúplná. Když je vše v pořádku, mlčí."""
    varovani = []
    r = rezim()
    if r != "blokuj":
        varovani.append(f"režim ochrany je „{r}“ (bezpečný je „blokuj“); osobní údaje v promptech nejsou blokovány.")
    ma_jmena = os.environ.get("OCHRANA_JMENA", "").strip() or os.environ.get("OCHRANA_JMENA_HASHE", "").strip()
    bez_seznamu = os.environ.get("OCHRANA_BEZ_SEZNAMU_JMEN", "").strip() == "1"  # vědomé rozhodnutí Terezy (11. 12. 2026)
    if not s.PRAVIDLA_LOKALNI.is_file() and not ma_jmena and not bez_seznamu:
        varovani.append("chybí seznam jmen (proměnná OCHRANA_JMENA nebo OCHRANA_JMENA_HASHE v nastavení prostředí, "
                        "nebo ochrana-dat/pravidla.local.json): bez něj se zachytí jen e-maily, telefony, účty, oslovení, "
                        "jména v hlavičkách e-mailů a dvojice „Křestní Příjmení“. Když seznam vědomě nechceš, nastav proměnnou "
                        "OCHRANA_BEZ_SEZNAMU_JMEN=1 (upozornění pak zmizí, ochrana se nemění).")
    if not cisla.brana(s.nacti_pravidla()):
        varovani.append("není nastavená brána pro finanční čísla (proměnná OCHRANA_BRANA): surové tabulky se jen "
                        "maskují v Claude Code; Claude na webu, v aplikaci a dashboard je čtou bez ochrany.")
    if not varovani:
        return
    log("stav", "-", {"VAROVANI": len(varovani)}, "oslabeno")
    text = " ".join(varovani)
    vypis({**riziko(text), **kontext("SessionStart", f"Ochrana dat je oslabená: {text} Řekni to Tereze hned v první odpovědi.")})


REZIMY = {"prompt": prompt, "vystup": vystup, "odchozi": odchozi, "kontrola": kontrola, "stav": stav}


def main() -> int:
    if len(sys.argv) != 2 or sys.argv[1] not in REZIMY:
        print(__doc__, file=sys.stderr)
        return 0
    try:
        data = json.load(sys.stdin)
        REZIMY[sys.argv[1]](data)
    except Exception:  # noqa: BLE001 - hook nesmí shodit session
        print("ochrana.py: chyba hooku, ochrana pro tento krok neproběhla:\n" + traceback.format_exc(), file=sys.stderr)
        log(sys.argv[1], "-", {}, "CHYBA-hooku")
        zprava = f"hook „{sys.argv[1]}“ selhal, ochrana pro tento krok NEPROBĚHLA. Data v něm mohla projít bez kontroly."
        vypis({**riziko(zprava), **kontext(EVENT[sys.argv[1]], f"Ochrana dat: {zprava} Řekni to Tereze hned a nepokračuj s citlivými daty, dokud se to neopraví.")})
    return 0


if __name__ == "__main__":
    sys.exit(main())
