#!/usr/bin/env python3
"""Hooky ochrany dat (anonymizační vrstva kolem Claude).

  ochrana.py prompt    UserPromptSubmit  zablokuje prompt s osobními údaji a ukáže čistou verzi
  ochrana.py vystup    PostToolUse       přepíše výstup konektorů (Gmail, Disk ...) na tokeny
  ochrana.py odchozi   PreToolUse        vrátí tokeny na skutečné hodnoty v argumentech konektorů

Režim (proměnná OCHRANA_REZIM): blokuj (výchozí) | varuj | vypnuto.
Prompt začínající „[povoleno]“ projde, pokud v něm nejsou tajemství, karty ani rodná čísla.

Chyba hooku nikdy neshodí session (fail-open), ale vypíše se na stderr a zapíše do logu.
Log obsahuje jen počty podle typu, nikdy hodnoty.
"""
from __future__ import annotations

import json
import os
import sys
import time
import traceback
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "ochrana-dat"))
import scrubber as s  # noqa: E402

LOG = Path(os.environ.get("OCHRANA_LOG", s.KOREN / "log" / "ochrana.jsonl"))
NAHLED_MAX = 3000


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
    vypis(
        {
            "decision": "block",
            "reason": reason,
            "hookSpecificOutput": {"hookEventName": "UserPromptSubmit", "suppressOriginalPrompt": True},
        }
    )


# ------------------------------------------------------------------ výstup nástrojů


def vystup(data: dict) -> None:
    nastroj = data.get("tool_name", "")
    if rezim() == "vypnuto" or not nastroj.startswith("mcp__") or "tool_response" not in data:
        return
    cfg = s.nacti_pravidla()
    mapa = s.Mapa()
    pocty: dict[str, int] = {}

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
                novy = s.projdi_json(obj, text, cfg["preskocit_klice"])
                return json.dumps(novy, ensure_ascii=False) if sum(pocty.values()) > celkem_pred else t
        cisty, nalezy = s.scrub(t, mapa, cfg, ulozit=False)
        for typ, n in s.souhrn(nalezy).items():
            pocty[typ] = pocty.get(typ, 0) + n
        return cisty

    puvodni = data["tool_response"]
    novy = s.projdi_json(puvodni, text, cfg["preskocit_klice"])
    if not pocty:
        return
    mapa.uloz()
    log("vystup", nastroj, pocty, "pseudonymizovano" if rezim() == "blokuj" else "pseudonymizovano-varuj")
    mcp = novy["content"] if isinstance(novy, dict) and isinstance(novy.get("content"), list) else novy
    vypis(
        {
            "hookSpecificOutput": {
                "hookEventName": "PostToolUse",
                "updatedToolOutput": novy,
                "updatedMCPToolOutput": mcp,
            }
        }
    )


# ------------------------------------------------------------------ odchozí argumenty


def odchozi(data: dict) -> None:
    nastroj = data.get("tool_name", "")
    vstup = data.get("tool_input")
    if rezim() == "vypnuto" or not nastroj.startswith("mcp__") or vstup is None:
        return
    mapa = s.Mapa()
    if not mapa.hodnoty:
        return
    pocet = [0]

    def obnov(t: str) -> str:
        novy = s.restore(t, mapa)
        if novy != t:
            pocet[0] += 1
        return novy

    novy = s.projdi_json(vstup, obnov)
    if not pocet[0]:
        return
    log("odchozi", nastroj, {"TOKEN": pocet[0]}, "tokeny-obnoveny")
    # updatedInput nahrazuje celý objekt, proto posíláme všechna pole, ne jen změněná.
    vypis({"hookSpecificOutput": {"hookEventName": "PreToolUse", "updatedInput": novy}})


REZIMY = {"prompt": prompt, "vystup": vystup, "odchozi": odchozi}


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
    return 0


if __name__ == "__main__":
    sys.exit(main())
