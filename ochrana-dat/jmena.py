#!/usr/bin/env python3
"""Rozpoznání jmen osob bez čitelného seznamu zákazníků.

Dvě vrstvy (obě běží lokálně, nic se nikam neposílá):

1. Křestní jména: „Křestní Příjmení“ (i ve skloňování) se zachytí podle veřejného
   seznamu běžných českých a slovenských křestních jmen (krestni_jmena.txt).
2. Otisky příjmení: v nastavení prostředí (OCHRANA_JMENA_HASHE) nejsou jména čitelně,
   jen krátké otisky jejich kmene. Skript text projde, z každého slova s velkým
   písmenem udělá otisk kmene a porovná.

Otisk je 64 bitů ze SHA-256. Není to šifra: kdo zná seznam jmen, může zkusit hádat
(slovníkový útok). Chrání proti náhodnému přečtení, ne proti cílenému útoku.

Omezení: jméno bez křestního, které není v otiscích, zůstane nezachycené. Totéž platí
pro jména na fotkách a v PDF.
"""
from __future__ import annotations

import hashlib
import re
import sys
import unicodedata
from pathlib import Path
from typing import Iterable

VELKE = "A-ZÁ-Ž"
PISMENO = "A-Za-zÁ-Žá-ž"
SEZNAM = Path(__file__).resolve().parent / "krestni_jmena.txt"

# Koncovky skloňování příjmení (nejdelší první). Odebírá se nejvýš jedna.
_KONCOVKY = (
    "ovych", "ovymi", "ovou", "ovym", "ovi", "ova", "ove", "ovu",
    "eho", "emu", "iho", "imu", "ych", "ymi", "ach",
    "ou", "ym", "im", "em", "um",
    "a", "e", "i", "y", "u", "o",
)

# Velká slova, která za křestním jménem příjmení nejsou (měsíce, dny, města, značka).
_NEJSOU_PRIJMENI = {
    "praha", "brno", "ostrava", "plzen", "bratislava", "kosice", "olomouc", "liberec",
    "leden", "unor", "brezen", "duben", "kveten", "cerven", "cervenec", "srpen", "zari",
    "rijen", "listopad", "prosinec", "pondeli", "utery", "streda", "ctvrtek", "patek",
    "sobota", "nedele", "slon", "slona", "slonem", "ruzovy", "ruzoveho", "next", "gen",
    "wand", "akuwand", "valentyn", "vanoce", "black", "friday", "kampan", "sleva",
    "collection", "edition", "shop", "eshop", "design", "group", "store",
}


def _fold(text: str) -> str:
    """Malá písmena bez diakritiky: Novák -> novak."""
    rozlozeno = unicodedata.normalize("NFD", text.lower())
    return "".join(c for c in rozlozeno if unicodedata.category(c) != "Mn")


def koren(slovo: str) -> str:
    """Kmen příjmení bez koncovky: Novák, Nováka, Novákovi, Nováková -> novak."""
    s = _fold(slovo)
    for k in _KONCOVKY:
        if s.endswith(k) and len(s) - len(k) >= 3:
            return s[: -len(k)]
    return s


def otisk(slovo: str) -> str:
    """16 hex znaků ze SHA-256 kmene. Stejný výpočet má stránka hash-jmen.html."""
    return hashlib.sha256(koren(slovo).encode("utf-8")).hexdigest()[:16]


def _tvary(jmeno: str) -> set[str]:
    """Skloňované tvary křestního jména bez diakritiky."""
    n = _fold(jmeno)
    tvary = {n}
    if n.endswith("a"):
        k = n[:-1]
        tvary |= {k + "y", k + "u", k + "o", k + "ou"}
        if k.endswith("k"):
            tvary.add(k[:-1] + "ce")
        elif k.endswith(("h", "g")):
            tvary.add(k[:-1] + "ze")
        else:
            tvary.add(k + "e")
    elif n.endswith("ie") or n.endswith("e"):
        tvary |= {n[:-1] + "i", n}
    elif n.endswith("i"):
        tvary |= {n + "ho", n + "mu", n + "m"}
    else:
        tvary |= {n + "a", n + "ovi", n + "e", n + "u", n + "em"}
        for konec in ("el", "ek"):
            if n.endswith(konec):
                kratky = n[:-2] + konec[1]
                tvary |= {kratky + "a", kratky + "ovi", kratky + "u", kratky + "em"}
    return tvary


_krestni_cache: set[str] | None = None


def krestni_tvary() -> set[str]:
    global _krestni_cache
    if _krestni_cache is None:
        tvary: set[str] = set()
        try:
            radky = SEZNAM.read_text(encoding="utf-8").splitlines()
        except OSError:
            radky = []
        for radek in radky:
            radek = radek.strip()
            if radek and not radek.startswith("#"):
                tvary |= _tvary(radek)
        _krestni_cache = tvary
    return _krestni_cache


_SLOVO = re.compile(rf"(?<![\w])[{VELKE}][{PISMENO}]{{2,}}(?![\w])")


def najdi_krestni(text: str) -> list[tuple[int, int]]:
    """Úseky „Křestní Příjmení“ (jedno mezerou oddělené, obě s velkým písmenem)."""
    tvary = krestni_tvary()
    if not tvary:
        return []
    slova = list(_SLOVO.finditer(text))
    nalezy: list[tuple[int, int]] = []
    i = 0
    while i < len(slova) - 1:
        a, b = slova[i], slova[i + 1]
        if (
            _fold(a.group(0)) in tvary
            and text[a.end() : b.start()] == " "
            and _fold(b.group(0)) not in _NEJSOU_PRIJMENI
        ):
            nalezy.append((a.start(), b.end()))
            i += 2
        else:
            i += 1
    return nalezy


def najdi_otisky(text: str, otisky: Iterable[str]) -> list[tuple[int, int]]:
    """Jednotlivá slova s velkým písmenem, jejichž otisk kmene je v seznamu."""
    mnozina = {o.strip().lower() for o in otisky if o and o.strip()}
    if not mnozina:
        return []
    return [(m.start(), m.end()) for m in _SLOVO.finditer(text) if otisk(m.group(0)) in mnozina]


def main(argv: list[str]) -> int:
    """Vyrobí řádek pro nastavení prostředí. Jména čte ze souboru nebo ze vstupu a nevypisuje je.

      python3 ochrana-dat/jmena.py jmena.txt          # jedno jméno na řádek
      python3 ochrana-dat/jmena.py --vse jmena.txt    # otisk každého slova, ne jen posledního
    """
    vse = "--vse" in argv
    soubory = [a for a in argv[1:] if not a.startswith("--")]
    text = Path(soubory[0]).read_text(encoding="utf-8") if soubory else sys.stdin.read()
    otisky: list[str] = []
    for radek in re.split(r"[;\n]", text):
        slova = [w for w in re.findall(rf"[{PISMENO}]{{3,}}", radek)]
        for w in slova if vse else slova[-1:]:
            o = otisk(w)
            if o not in otisky:
                otisky.append(o)
    print("OCHRANA_JMENA_HASHE=" + ",".join(otisky))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
