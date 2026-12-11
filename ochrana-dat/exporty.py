#!/usr/bin/env python3
"""Očistí export (CSV/TSV, např. z e-shopu nebo Ads) dřív, než se ho dotkne Claude.

  python3 ochrana-dat/exporty.py data-private/objednavky.csv
  -> data-cisty/objednavky.csv   (a krátká zpráva, co se s jakým sloupcem stalo)

Surový export patří do data-private/ (Claude ho nesmí číst, je v .gitignore).
Claude pracuje jen s výsledkem v data-cisty/.

Pravidla podle názvu sloupce (pravidla.json, klíč „sloupce“):
  zahodit      sloupec se úplně vypustí (marže, nákupní ceny, dodavatelé)
  tokenizovat  hodnoty se nahradí tokeny <TYP_N> (jména, e-maily, telefony, ulice, ID zákazníka)
  ostatní      každá buňka projde detekcí (volný text, poznámky), čísla a ceny zůstanou

Tabulky z Excelu (.xlsx) nejdřív ulož jako CSV. Jen standardní knihovna.
"""
from __future__ import annotations

import argparse
import csv
import io
import re
import sys
import unicodedata
from pathlib import Path
from typing import Optional

import scrubber as s

KOREN_PROJEKTU = s.KOREN.parent


def norm_hlavicka(h: str) -> str:
    bez = unicodedata.normalize("NFKD", h).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", " ", bez.lower()).strip()


def _shoda(hlavicka: str, klic: str) -> bool:
    """Klíč musí být v hlavičce jako souvislá posloupnost celých slov."""
    return f" {norm_hlavicka(klic)} " in f" {hlavicka} "


def pravidlo_sloupce(hlavicka: str, cfg: dict) -> tuple[str, Optional[str]]:
    """Vrací ("zahodit", None) | ("tokenizovat", TYP) | ("scrub", None). Nejdelší shoda vyhrává."""
    n = norm_hlavicka(hlavicka)
    sl = cfg.get("sloupce", {})
    if any(_shoda(n, k) for k in sl.get("zahodit", [])):
        return "zahodit", None
    nejlepsi: Optional[tuple[int, str]] = None
    for klic, typ in sl.get("tokenizovat", {}).items():
        if _shoda(n, klic) and (nejlepsi is None or len(klic) > nejlepsi[0]):
            nejlepsi = (len(klic), typ)
    return ("tokenizovat", nejlepsi[1]) if nejlepsi else ("scrub", None)


def nacti_text(cesta: Path) -> str:
    syrova = cesta.read_bytes()
    for kodovani in ("utf-8-sig", "cp1250"):
        try:
            return syrova.decode(kodovani)
        except UnicodeDecodeError:
            continue
    return syrova.decode("latin-1")


def oddelovac(text: str) -> str:
    try:
        return csv.Sniffer().sniff(text[:8192], delimiters=",;\t").delimiter
    except csv.Error:
        return ";"


def ocisti(text: str, cfg: dict, mapa: s.Mapa) -> tuple[str, list[str], dict]:
    """Vrací (čistý CSV text, výpis akcí, souhrn)."""
    odd = oddelovac(text)
    radky = list(csv.reader(io.StringIO(text), delimiter=odd))
    if not radky:
        return "", [], {}
    hlavicka, data = radky[0], radky[1:]
    akce = [pravidlo_sloupce(h, cfg) for h in hlavicka]
    nalezy: dict[str, int] = {}

    def buňka(hodnota: str, typ: Optional[str], rezim: str) -> str:
        if not hodnota.strip():
            return hodnota
        if rezim == "tokenizovat":
            return mapa.token(typ, hodnota)
        cisty, nl = s.scrub(hodnota, mapa, cfg, ulozit=False)
        for t, n in s.souhrn(nl).items():
            nalezy[t] = nalezy.get(t, 0) + n
        return cisty

    ponechane = [i for i, (rez, _) in enumerate(akce) if rez != "zahodit"]
    ven_hlavicka = [hlavicka[i] for i in ponechane]
    ven_data = []
    for r in data:
        r = r + [""] * (len(hlavicka) - len(r))
        ven_data.append([buňka(r[i], akce[i][1], akce[i][0]) for i in ponechane])

    vystup = io.StringIO()
    w = csv.writer(vystup, delimiter=odd, lineterminator="\n")
    w.writerow(ven_hlavicka)
    w.writerows(ven_data)

    vypis = []
    for h, (rez, typ) in zip(hlavicka, akce):
        popis = {"zahodit": "ZAHOZEN", "tokenizovat": f"tokeny {typ}", "scrub": "kontrola textu"}[rez]
        vypis.append(f"  {h}: {popis}")
    souhrn = {"radku": len(data), "sloupcu_zahozeno": len(hlavicka) - len(ponechane), "nalezy_v_textu": nalezy,
              "bez_pravidla": [h for h, (rez, _) in zip(hlavicka, akce) if rez == "scrub"]}
    return vystup.getvalue(), vypis, souhrn


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("vstup", type=Path)
    ap.add_argument("-o", "--vystup", type=Path, help="výchozí: data-cisty/<název>.csv v kořeni projektu")
    a = ap.parse_args(argv[1:])
    if not a.vstup.is_file():
        print(f"Soubor {a.vstup} neexistuje.", file=sys.stderr)
        return 2
    if a.vstup.suffix.lower() in {".xlsx", ".xls"}:
        print("Excel nejdřív ulož jako CSV (Soubor > Uložit jako > CSV).", file=sys.stderr)
        return 2
    cfg = s.nacti_pravidla()
    mapa = s.Mapa()
    cisty, vypis, souhrn = ocisti(nacti_text(a.vstup), cfg, mapa)
    mapa.uloz()
    cil = a.vystup or KOREN_PROJEKTU / "data-cisty" / (a.vstup.stem + ".csv")
    cil.parent.mkdir(parents=True, exist_ok=True)
    cil.write_text(cisty, encoding="utf-8")
    print(f"Hotovo: {cil}  ({souhrn['radku']} řádků)")
    print("\n".join(vypis))
    if souhrn["nalezy_v_textu"]:
        print("Nálezy v textových sloupcích:", souhrn["nalezy_v_textu"])
    print(
        "\nPozor: sloupce označené „kontrola textu“ jsou jen projité detekcí. Pokud jsou mezi nimi další osobní údaje "
        "nebo obchodní tajemství (marže, dodavatelé), přidej je do pravidla.json (sloupce) a spusť znovu."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
