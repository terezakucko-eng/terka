#!/usr/bin/env python3
"""Pseudonymizační vrstva pro Růžového slona.

Jen standardní knihovna. Dělá dvě věci:

  scrub(text)    nahradí citlivé údaje tokeny (<EMAIL_1>, <OSOBA_2> ...)
                 a nejcitlivější (tajemství, karty, rodná čísla) úplně utají.
  restore(text)  vrátí tokeny zpátky na původní hodnoty z lokální mapy.

Mapa token <-> hodnota zůstává jen na disku (ochrana-dat/.mapa/, mimo git,
práva 600) a nikdy neodchází do Claude. Stejná hodnota dostane vždy stejný
token, takže model pozná, že jde o tutéž osobu, aniž by ji znal.

Třídy nálezů:
  blok    nevratně utajeno jako [UTAJENO:TYP]; nikdy se neposílá, nejde obnovit
  maskuj  vratný token <TYP_N>

Částky (tržby, náklady, marže, profity) hledá modul cisla.py, typ CASTKA.

Použití z příkazové řádky:
  python3 scrubber.py scrub  < vstup.txt > cisty.txt
  python3 scrubber.py restore < odpoved.txt > puvodni.txt
  python3 scrubber.py check  < vstup.txt     (jen vypíše nálezy, nic nemění)
"""
from __future__ import annotations

import json
import os
import re
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Callable, Iterable, Optional

sys.path.insert(0, str(Path(__file__).resolve().parent))
import jmena as _jmena  # noqa: E402
import cisla as _cisla  # noqa: E402

KOREN = Path(__file__).resolve().parent
PRAVIDLA = Path(os.environ.get("OCHRANA_PRAVIDLA", KOREN / "pravidla.json"))
PRAVIDLA_LOKALNI = Path(os.environ.get("OCHRANA_PRAVIDLA_LOKALNI", KOREN / "pravidla.local.json"))
MAPA = Path(os.environ.get("OCHRANA_MAPA", KOREN / ".mapa" / "mapa.json"))

PISMENO = "A-Za-zÁ-Žá-ž"
VELKE = "A-ZÁ-Ž"

# ---------------------------------------------------------------- validátory


def _luhn(cislice: str) -> bool:
    soucet = 0
    for i, c in enumerate(reversed(cislice)):
        n = int(c)
        if i % 2:
            n *= 2
            if n > 9:
                n -= 9
        soucet += n
    return soucet % 10 == 0


def _znamka_karty(c: str) -> bool:
    """Předpona a délka skutečné karty. Samotný Luhn projde u každého desátého čísla."""
    d = len(c)
    if c[0] == "4":
        return d in (13, 16, 19)  # Visa
    if d == 16 and (51 <= int(c[:2]) <= 55 or 2221 <= int(c[:4]) <= 2720):
        return True  # Mastercard
    if d == 15 and c[:2] in ("34", "37"):
        return True  # Amex
    if 12 <= d <= 19 and (c[:2] == "50" or 56 <= int(c[:2]) <= 69):
        return True  # Maestro, Discover
    return False


def _karta(shoda: str) -> Optional[int]:
    cisla = re.sub(r"\D", "", shoda)
    if 13 <= len(cisla) <= 19 and _znamka_karty(cisla) and _luhn(cisla):
        return len(shoda)
    return None


def _rodne_cislo(shoda: str) -> Optional[int]:
    c = re.sub(r"\D", "", shoda)
    if len(c) != 10:
        return None
    rr, mm, dd = int(c[0:2]), int(c[2:4]), int(c[4:6])
    if mm > 70:
        mm -= 70
    elif mm > 50:
        mm -= 50
    elif mm > 20:
        mm -= 20
    if not (1 <= mm <= 12 and 1 <= dd <= 31):
        return None
    zbytek = int(c[:9]) % 11
    if zbytek == 10:
        zbytek = 0
    if zbytek != int(c[9]):
        return None
    return len(shoda)


def _iban(shoda: str) -> Optional[int]:
    """Zkouší zkracovat shodu po čtveřicích, dokud neprojde kontrola mod 97."""
    skupiny = list(re.finditer(r"[A-Z0-9]+", shoda))
    for konec in range(len(skupiny), 0, -1):
        cast = shoda[: skupiny[konec - 1].end()]
        c = cast.replace(" ", "")
        if not 15 <= len(c) <= 34:
            continue
        presun = c[4:] + c[:4]
        cislo = "".join(str(int(z, 36)) for z in presun)
        if int(cislo) % 97 == 1:
            return len(cast)
    return None


_VAHY_UCTU = (6, 3, 7, 9, 10, 5, 8, 4, 2, 1)


def _kontrola_uctu(cast: str) -> bool:
    cast = cast.zfill(10)
    return len(cast) == 10 and sum(int(c) * v for c, v in zip(cast, _VAHY_UCTU)) % 11 == 0


def _ucet_cz(shoda: str) -> Optional[int]:
    telo, _, banka = shoda.partition("/")
    predcisli, _, cislo = telo.rpartition("-")
    if not banka or len(banka) != 4 or not cislo:
        return None
    if predcisli and not _kontrola_uctu(predcisli):
        return None
    return len(shoda) if _kontrola_uctu(cislo) else None


def _telefon(shoda: str) -> Optional[int]:
    cisla = re.sub(r"\D", "", shoda)
    return len(shoda) if 9 <= len(cisla) <= 14 else None


# ---------------------------------------------------------------- detektory


@dataclass(frozen=True)
class Detektor:
    typ: str
    trida: str  # "blok" | "maskuj"
    regex: re.Pattern
    validator: Optional[Callable[[str], Optional[int]]] = None


def _r(vzor: str, flags: int = 0) -> re.Pattern:
    return re.compile(vzor, flags)


# Pořadí = priorita při překryvu (dřív uvedený vyhrává).
DETEKTORY: list[Detektor] = [
    Detektor("TAJEMSTVI", "blok", _r(r"-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)")),
    Detektor(
        "TAJEMSTVI",
        "blok",
        _r(
            r"\b(?:sk-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}"
            r"|xox[baprs]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{35}"
            r"|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,})\b"
        ),
    ),
    Detektor("TAJEMSTVI", "blok", _r(r"\bBearer\s+[A-Za-z0-9._~+/=-]{20,}")),
    Detektor(
        "TAJEMSTVI",
        "blok",
        _r(r"(?i)\b(?:heslo|password|passwd|token|secret|api[_-]?key|pin)\b\s*[:=]\s*(?P<h>[^\s,;]{4,})"),
    ),
    # (?<!\d[,.]) = nezačínat uvnitř desetinného čísla: číslice za desetinnou čárkou (indexy a procenta
    # z brány) nejsou karta, rodné číslo ani telefon (falešné poplachy, Tereza 11. 12. 2026)
    Detektor("KARTA", "blok", _r(r"(?<![\d-])(?<!\d[,.])(?:\d[ -]?){12,18}\d(?![\d-])"), _karta),
    Detektor("RODNE_CISLO", "blok", _r(r"(?<![\d/])(?<!\d[,.])\d{6}/?\d{4}(?![\d/])"), _rodne_cislo),
    Detektor("IBAN", "maskuj", _r(r"\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{1,4}){3,8}\b"), _iban),
    Detektor("UCET", "maskuj", _r(r"(?<![\d/-])(?:\d{1,6}-)?\d{2,10}/\d{4}(?![\d/])"), _ucet_cz),
    Detektor("EMAIL", "maskuj", _r(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}")),
    Detektor("TELEFON", "maskuj", _r(r"(?<![\w+])(?<!\d[,.])(?:\+|00)\d{1,3}(?:[ .-]?\d){7,12}(?!\d)"), _telefon),
    Detektor("TELEFON", "maskuj", _r(r"(?<![\d/.-])(?<!\d,)[2-9]\d{2}[ ]\d{3}[ ]\d{3}(?![\d/])")),
    Detektor("TELEFON", "maskuj", _r(r"(?<![\d/.-])(?<!\d,)[67]\d{8}(?![\d/])")),
    Detektor("ICO", "maskuj", _r(r"(?i)\bIČ[O]?\b\s*[:.]?\s*(?P<h>\d{8})\b")),
    Detektor("DIC", "maskuj", _r(r"\b(?:CZ|SK)\d{8,10}\b")),
    Detektor(
        "ADRESA",
        "maskuj",
        _r(
            # PSČ má přesně 5 číslic: za ním nesmí být další číslice (jinak se chytá desetinné číslo za slovem)
            rf"\b[{VELKE}][{PISMENO}.-]+(?: [{PISMENO}.-]+)? \d{{1,4}}(?:/\d{{1,4}})?[A-Za-z]?,\s*\d{{3}} ?\d{{2}}(?!\d)"
            rf"(?: [{VELKE}][{PISMENO}]+)?"
        ),
    ),
    Detektor(  # hlavičky e-mailů: jméno a příjmení před adresou v lomených závorkách
        "OSOBA",
        "maskuj",
        _r(
            rf"(?P<h>[{VELKE}][{PISMENO}.'’-]+(?: [{VELKE}][{PISMENO}.'’-]+){{1,3}})\"?\s*<(?=[^<>\s@]+@)"
        ),
    ),
    Detektor(
        "OSOBA",
        "maskuj",
        _r(
            rf"\b(?i:paní|pan|pana|panu|panem|slečna|slečno|Mgr\.|Ing\.|Bc\.|MUDr\.|JUDr\.|Dr\.)\s+"
            rf"(?P<h>[{VELKE}][{PISMENO}]+(?:\s+[{VELKE}][{PISMENO}]+)?)"
        ),
    ),
]


# ---------------------------------------------------------------- konfigurace


def nacti_pravidla() -> dict:
    """Spojí pravidla.json (v gitu, bez jmen) s pravidla.local.json (mimo git, jména)."""
    cfg: dict = {
        "povolene_emaily": [],
        "povolene_domeny": [],
        "povolene_hodnoty": [],
        "jmena": [],
        "jmena_hashe": [],
        "krestni_jmena": True,
        "cisla_objednavek": [],
        "preskocit_klice": [],
        "povolene_cesty_zapisu": [],
        "sloupce": {"zahodit": [], "tokenizovat": {}},
        "tridy": {},
        "cisla": {},
    }
    for soubor in (PRAVIDLA, PRAVIDLA_LOKALNI):
        if soubor.is_file():
            try:
                data = json.loads(soubor.read_text(encoding="utf-8"))
            except (OSError, ValueError):
                continue
            for klic, hodnota in data.items():
                if klic.startswith("_"):
                    continue
                if isinstance(cfg.get(klic), list) and isinstance(hodnota, list):
                    cfg[klic] = cfg[klic] + hodnota
                elif isinstance(cfg.get(klic), dict) and isinstance(hodnota, dict):
                    cfg[klic] = {**cfg[klic], **hodnota}
                else:
                    cfg[klic] = hodnota
    # Jména z proměnné prostředí (zadává se v nastavení prostředí, ne v chatu); oddělovač je středník.
    z_env = [j.strip() for j in re.split(r"[;\n]", os.environ.get("OCHRANA_JMENA", "")) if j.strip()]
    cfg["jmena"] = cfg["jmena"] + z_env
    # Otisky příjmení (OCHRANA_JMENA_HASHE): jména v nastavení prostředí nejsou čitelně. Viz jmena.py.
    z_hashu = [h.strip() for h in re.split(r"[,;\s]+", os.environ.get("OCHRANA_JMENA_HASHE", "")) if h.strip()]
    cfg["jmena_hashe"] = list(cfg["jmena_hashe"]) + z_hashu
    return cfg


def _detektory_z_konfigurace(cfg: dict) -> list[Detektor]:
    dalsi: list[Detektor] = []
    jmena = []
    for j in cfg["jmena"]:
        j = str(j).strip()
        if not j:
            continue
        if j.endswith("*"):  # kmen: Novák* zachytí Novák, Nováková, Novákovi, Novákem ...
            jmena.append(re.escape(j[:-1]) + r"[\wá-ž]*")
        else:
            jmena.append(re.escape(j))
    if jmena:
        dalsi.append(Detektor("OSOBA", "maskuj", _r(r"(?<![\w])(?:" + "|".join(jmena) + r")(?![\w])", re.IGNORECASE)))
    for vzor in cfg["cisla_objednavek"]:
        try:
            dalsi.append(Detektor("OBJEDNAVKA", "maskuj", _r(vzor)))
        except re.error:
            continue
    return dalsi


# ---------------------------------------------------------------- mapa


def _norm_telefon(hodnota: str) -> str:
    """Stejné číslo v různém zápisu (777 123 456 / +420777123456) = jeden token."""
    c = re.sub(r"\D", "", hodnota)
    if c.startswith("00"):
        c = c[2:]
    return "420" + c if len(c) == 9 else c


class Mapa:
    """Dvousměrná mapa hodnota <-> token. Žije na disku, nikdy v gitu."""

    def __init__(self, cesta: Path = MAPA):
        self.cesta = cesta
        self.dopredu: dict[str, str] = {}  # "TYP|normalizovaná hodnota" -> token
        self.hodnoty: dict[str, str] = {}  # token -> původní hodnota
        self.pocitadla: dict[str, int] = {}
        self.zmeneno = False
        if cesta.is_file():
            try:
                data = json.loads(cesta.read_text(encoding="utf-8"))
                self.dopredu = data.get("dopredu", {})
                self.hodnoty = data.get("hodnoty", {})
                self.pocitadla = data.get("pocitadla", {})
            except (OSError, ValueError):
                pass

    @staticmethod
    def _klic(typ: str, hodnota: str) -> str:
        if typ in {"EMAIL", "OSOBA", "ADRESA"}:
            norm = re.sub(r"\s+", " ", hodnota.strip().lower())
        elif typ == "TELEFON":
            norm = _norm_telefon(hodnota)
        else:
            norm = re.sub(r"\s+", "", hodnota)
        return f"{typ}|{norm}"

    def token(self, typ: str, hodnota: str) -> str:
        klic = self._klic(typ, hodnota)
        if klic not in self.dopredu:
            self.pocitadla[typ] = self.pocitadla.get(typ, 0) + 1
            token = f"<{typ}_{self.pocitadla[typ]}>"
            self.dopredu[klic] = token
            self.hodnoty[token] = hodnota.strip()
            self.zmeneno = True
        return self.dopredu[klic]

    def uloz(self) -> None:
        if not self.zmeneno:
            return
        self.cesta.parent.mkdir(parents=True, exist_ok=True)
        data = {"dopredu": self.dopredu, "hodnoty": self.hodnoty, "pocitadla": self.pocitadla}
        tmp = self.cesta.with_suffix(".tmp")
        fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=1)
        os.replace(tmp, self.cesta)
        self.zmeneno = False


# ---------------------------------------------------------------- jádro


@dataclass
class Nalez:
    typ: str
    trida: str
    od: int
    do: int
    hodnota: str


def najdi(text: str, cfg: Optional[dict] = None) -> list[Nalez]:
    """Najde všechny citlivé úseky, překryvy řeší prioritou a pořadím."""
    cfg = cfg or nacti_pravidla()
    tridy = cfg.get("tridy", {})
    povolene = {e.lower() for e in cfg["povolene_emaily"]} | {str(h).lower() for h in cfg["povolene_hodnoty"]}
    domeny = {d.lower().lstrip("@") for d in cfg["povolene_domeny"]}
    kandidati: list[tuple[int, int, int, Nalez]] = []
    priorita = 0
    for det in DETEKTORY + _detektory_z_konfigurace(cfg):
        priorita += 1
        for m in det.regex.finditer(text):
            od, do = m.start(), m.end()
            if det.validator:
                delka = det.validator(m.group(0))
                if delka is None:
                    continue
                do = od + delka
            if "h" in det.regex.groupindex and m.group("h") is not None:
                od, do = m.start("h"), m.end("h")
            hodnota = text[od:do]
            if hodnota.lower() in povolene:
                continue
            if det.typ == "EMAIL" and hodnota.rpartition("@")[2].lower() in domeny:
                continue
            trida = tridy.get(det.typ, det.trida)
            kandidati.append((priorita, od, do, Nalez(det.typ, trida, od, do, hodnota)))
    # Částky (tržby, náklady, marže, profity): přednost před telefony a účty, ale ne před tajemstvím,
    # kartou a rodným číslem. Viz cisla.py a README, kapitola 8.
    pri_castky = next(i for i, d in enumerate(DETEKTORY, 1) if d.typ == "IBAN") - 0.5
    for od, do in _cisla.najdi_castky(text, cfg):
        hodnota = text[od:do]
        if hodnota.lower() in povolene:
            continue
        kandidati.append((pri_castky, od, do, Nalez("CASTKA", tridy.get("CASTKA", "maskuj"), od, do, hodnota)))
    # Jména bez seznamu: nejdřív „Křestní Příjmení“, pak otisky příjmení (nižší priorita než vše výše).
    jmenne: list[tuple[int, int]] = []
    if cfg.get("krestni_jmena", True):
        jmenne += _jmena.najdi_krestni(text)
    jmenne_otisky = _jmena.najdi_otisky(text, cfg.get("jmena_hashe", []))
    for skupina in (jmenne, jmenne_otisky):
        priorita += 1
        for od, do in skupina:
            hodnota = text[od:do]
            if hodnota.lower() in povolene:
                continue
            kandidati.append((priorita, od, do, Nalez("OSOBA", tridy.get("OSOBA", "maskuj"), od, do, hodnota)))
    # Přednost má dřívější detektor; při shodě delší nález.
    kandidati.sort(key=lambda k: (k[0], -(k[2] - k[1]), k[1]))
    vybrane: list[Nalez] = []
    for _, od, do, nalez in kandidati:
        if all(do <= v.od or od >= v.do for v in vybrane):
            vybrane.append(nalez)
    return sorted(vybrane, key=lambda n: n.od)


def scrub(text: str, mapa: Optional[Mapa] = None, cfg: Optional[dict] = None, ulozit: bool = True) -> tuple[str, list[Nalez]]:
    cfg = cfg or nacti_pravidla()
    nalezy = najdi(text, cfg)
    if not nalezy:
        return text, []
    mapa = mapa or Mapa()
    ven: list[str] = []
    pozice = 0
    for n in nalezy:
        ven.append(text[pozice : n.od])
        ven.append(f"[UTAJENO:{n.typ}]" if n.trida == "blok" else mapa.token(n.typ, n.hodnota))
        pozice = n.do
    ven.append(text[pozice:])
    if ulozit:
        mapa.uloz()
    return "".join(ven), nalezy


_TOKEN = re.compile(r"<([A-Z_]+)_(\d+)>")


def restore(text: str, mapa: Optional[Mapa] = None) -> str:
    hodnoty = (mapa or Mapa()).hodnoty
    if not hodnoty:
        return text
    return _TOKEN.sub(lambda m: hodnoty.get(m.group(0), m.group(0)), text)


def projdi_json(data, funkce: Callable[[str], str], preskocit: Iterable[str] = ()):
    """Projde libovolnou strukturu a zpracuje každý řetězec. Klíče z `preskocit`
    (id vláken, zpráv, souborů) se nechávají beze změny, aby šlo dál volat nástroje."""
    preskocit = {p.lower() for p in preskocit}
    if isinstance(data, str):
        return funkce(data)
    if isinstance(data, list):
        return [projdi_json(x, funkce, preskocit) for x in data]
    if isinstance(data, dict):
        return {
            k: (v if str(k).lower() in preskocit else projdi_json(v, funkce, preskocit)) for k, v in data.items()
        }
    return data


def souhrn(nalezy: list[Nalez]) -> dict[str, int]:
    vysledek: dict[str, int] = {}
    for n in nalezy:
        vysledek[n.typ] = vysledek.get(n.typ, 0) + 1
    return vysledek


def main(argv: list[str]) -> int:
    if len(argv) < 2 or argv[1] not in {"scrub", "restore", "check"}:
        print(__doc__)
        return 2
    vstup = sys.stdin.read()
    if argv[1] == "scrub":
        cisty, _ = scrub(vstup)
        sys.stdout.write(cisty)
    elif argv[1] == "restore":
        sys.stdout.write(restore(vstup))
    else:
        nalezy = najdi(vstup)
        for typ, pocet in sorted(souhrn(nalezy).items()):
            print(f"{typ}: {pocet}")
        return 1 if nalezy else 0
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
