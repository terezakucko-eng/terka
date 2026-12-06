#!/usr/bin/env python3
"""Přehled událostí ochrany dat z logu (jen počty podle typu, žádné hodnoty).

  python3 ochrana-dat/prehled.py          # posledních 7 dní
  python3 ochrana-dat/prehled.py 30       # posledních 30 dní

Riziko = zakazano, zablokovano-blok, CHYBA-hooku, oslabeno. Ostatní je běžný provoz.
Návratový kód 1, když se v období vyskytlo riziko.
"""
import json
import os
import sys
import time
from collections import Counter
from pathlib import Path

LOG = Path(os.environ.get("OCHRANA_LOG", Path(__file__).resolve().parent / "log" / "ochrana.jsonl"))
RIZIKO = {"zakazano", "zablokovano-blok", "CHYBA-hooku", "oslabeno"}


def main(dny: int = 7) -> int:
    if not LOG.is_file():
        print("Log zatím neexistuje, ochrana nic nezachytila.")
        return 0
    od = time.strftime("%Y-%m-%dT%H:%M:%S", time.localtime(time.time() - dny * 86400))
    akce, typy, rizika = Counter(), Counter(), []
    for radek in LOG.read_text(encoding="utf-8").splitlines():
        try:
            z = json.loads(radek)
        except ValueError:
            continue
        if z.get("ts", "") < od:
            continue
        akce[z["akce"]] += 1
        for typ, n in z.get("nalezy", {}).items():
            typy[typ] += n
        if z["akce"] in RIZIKO:
            rizika.append(z)
    print(f"Posledních {dny} dní: {sum(akce.values())} událostí")
    for a, n in akce.most_common():
        print(f"  {a}: {n}")
    if typy:
        print("Nálezy podle typu:", dict(typy.most_common()))
    if rizika:
        print(f"\nRIZIKO ({len(rizika)}):")
        for z in rizika[-20:]:
            print(f"  {z['ts']}  {z['udalost']:8} {z['nastroj']:30} {z['akce']}  {z.get('nalezy') or ''}")
        return 1
    print("\nŽádné riziko.")
    return 0


if __name__ == "__main__":
    sys.exit(main(int(sys.argv[1]) if len(sys.argv) > 1 else 7))
