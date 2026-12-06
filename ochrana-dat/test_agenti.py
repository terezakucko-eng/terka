#!/usr/bin/env python3
"""Kontrola definic agentů marketingového týmu. Spuštění: python3 ochrana-dat/test_agenti.py

Hlídá princip nejmenších práv: žádný agent nesmí mít Gmail, zápis do souborů, příkazy ani zápis
do Disku, Tabulek, Kalendáře a Basecampu. Bez toho by agent obešel ochranu dat.
"""
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
AGENTI = sorted((ROOT / ".claude" / "agents").glob("*.md"))
TYM = ROOT / "marketing-tym"

POVOLENE_NASTROJE = {
    "Read", "Grep", "Glob", "WebSearch", "WebFetch",
    "mcp__Google_Drive__search_files", "mcp__Google_Drive__read_file_content",
    "mcp__Google_Sheets__get_spreadsheet", "mcp__Google_Sheets__get_values",
    "mcp__Google_Calendar__list_events",
}
OCEKAVANI = {
    "head-marketingu", "planovac-kampani", "planovac-medii", "mediaboard", "tv-specialista", "radio-specialista",
    "ooh-specialista", "ppc-specialista", "zbozove-srovnavace", "web-kampane", "facebook-specialista",
    "instagram-specialista", "linkedin-specialista", "newsletter-specialista", "sms-specialista",
    "pr-specialista", "grafik", "copywriter", "datovy-analytik", "mereni-a-tracking", "monitoring-konkurence",
}


def hlavicka(soubor: Path) -> tuple[dict, str]:
    text = soubor.read_text(encoding="utf-8")
    m = re.match(r"---\n(.*?)\n---\n(.*)", text, re.S)
    assert m, f"{soubor.name}: chybí hlavička"
    pole = {}
    for radek in m.group(1).splitlines():
        klic, _, hodnota = radek.partition(":")
        pole[klic.strip()] = hodnota.strip()
    return pole, m.group(2)


class Agenti(unittest.TestCase):
    def test_je_jich_presne_jedenadvacet_a_podle_planu(self):
        self.assertEqual({a.stem for a in AGENTI}, OCEKAVANI)
        self.assertEqual(len(AGENTI), 21)

    def test_nazev_odpovida_souboru_a_popis_neni_prazdny(self):
        for a in AGENTI:
            pole, _ = hlavicka(a)
            self.assertEqual(pole["name"], a.stem)
            self.assertGreater(len(pole["description"]), 60, a.name)

    def test_nastroje_jsou_jen_ctecí(self):
        for a in AGENTI:
            pole, _ = hlavicka(a)
            nastroje = {n.strip() for n in pole["tools"].split(",")}
            self.assertFalse(nastroje - POVOLENE_NASTROJE, f"{a.name}: nepovolený nástroj {nastroje - POVOLENE_NASTROJE}")
            self.assertTrue({"Read", "Grep", "Glob"} <= nastroje, a.name)

    def test_zadny_agent_nema_gmail_zapis_ani_prikazy(self):
        for a in AGENTI:
            pole, _ = hlavicka(a)
            for zakazane in ("Gmail", "Bash", "Write", "Edit", "send", "update", "create", "delete", "trash"):
                self.assertNotIn(zakazane, pole["tools"], f"{a.name}: {zakazane}")

    def test_kazdy_agent_odkazuje_na_zaklad_a_neodesila(self):
        for a in AGENTI:
            _, telo = hlavicka(a)
            self.assertIn("marketing-tym/ZAKLAD.md", telo, a.name)
            self.assertIn("## Nikdy", telo, a.name)

    def test_odkazy_na_soubory_existuji(self):
        for a in list(AGENTI) + [TYM / "ZAKLAD.md", TYM / "README.md"]:
            for cesta in re.findall(r"`((?:brand-radce|marketing-tym|marketingovy-plan|ochrana-dat|\.claude)/[\w./-]+)`", a.read_text(encoding="utf-8")):
                if "<" in cesta or cesta.endswith("/"):
                    continue
                self.assertTrue((ROOT / cesta).exists(), f"{a.name}: chybí {cesta}")

    def test_slovo_dzin_jen_v_zakazu(self):
        for a in list(AGENTI) + [TYM / "ZAKLAD.md", TYM / "README.md"]:
            for radek in a.read_text(encoding="utf-8").splitlines():
                if re.search(r"d[žz]in", radek, re.I):
                    self.assertTrue(re.search(r"zakáz|ne džin|nepoužívá|Pozor|„Džinu“|neplat", radek, re.I), f"{a.name}: {radek}")

    def test_prehled_obsahuje_vsechny_agenty(self):
        readme = (TYM / "README.md").read_text(encoding="utf-8")
        for jmeno in OCEKAVANI:
            self.assertIn(f"`{jmeno}`", readme, jmeno)


if __name__ == "__main__":
    unittest.main(verbosity=2)
