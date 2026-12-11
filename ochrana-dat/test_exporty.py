#!/usr/bin/env python3
"""Testy čištění exportů. Spuštění: python3 ochrana-dat/test_exporty.py"""
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import exporty as e
import scrubber as s

CSV = (
    "Číslo objednávky;Jméno;Příjmení;E-mail;Telefon;Ulice;Město;Nákupní cena;Cena;Poznámka;ID zákazníka;Produkt\n"
    "1001;Jana;Nováková;jana@firma.cz;+420 777 123 456;Dlouhá 12;Praha;120;299;Volejte 602 111 222;C-77;AkuWand Next Gen\n"
    "1002;Petr;Svoboda;petr@firma.cz;603 333 444;Krátká 5;Brno;80;199;;C-78;Dárková sada\n"
    "1003;Jana;Nováková;jana@firma.cz;+420 777 123 456;Dlouhá 12;Praha;120;299;;C-77;AkuWand Next Gen\n"
)


class Exporty(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.mapa = s.Mapa(Path(self.tmp.name) / "mapa.json")
        self.cfg = s.nacti_pravidla()

    def test_pravidla_sloupcu(self):
        self.assertEqual(e.pravidlo_sloupce("Nákupní cena", self.cfg)[0], "zahodit")
        self.assertEqual(e.pravidlo_sloupce("E-mail", self.cfg), ("tokenizovat", "EMAIL"))
        self.assertEqual(e.pravidlo_sloupce("ID zákazníka", self.cfg), ("tokenizovat", "ZAKAZNIK"))
        self.assertEqual(e.pravidlo_sloupce("Město", self.cfg)[0], "scrub")
        self.assertEqual(e.pravidlo_sloupce("Název produktu", self.cfg)[0], "scrub")
        self.assertEqual(e.pravidlo_sloupce("Cena", self.cfg)[0], "scrub")

    def test_ocisteni(self):
        cisty, _, souhrn = e.ocisti(CSV, self.cfg, self.mapa)
        for tajne in ["Nováková", "Svoboda", "jana@", "petr@", "777 123", "Dlouhá", "602 111", "120", "C-77"]:
            self.assertNotIn(tajne, cisty, tajne)
        radky = [r.split(";") for r in cisty.strip().split("\n")]
        hl = radky[0]
        self.assertNotIn("Nákupní cena", hl)
        self.assertEqual(souhrn["sloupcu_zahozeno"], 1)
        # stejný zákazník = stejné tokeny; ceny, města a produkty zůstanou
        i = {h: n for n, h in enumerate(hl)}
        self.assertEqual(radky[1][i["E-mail"]], radky[3][i["E-mail"]])
        self.assertNotEqual(radky[1][i["E-mail"]], radky[2][i["E-mail"]])
        self.assertEqual(radky[1][i["Město"]], "Praha")
        self.assertEqual(radky[1][i["Cena"]], "299")
        self.assertEqual(radky[1][i["Produkt"]], "AkuWand Next Gen")
        # volný text se prohledá
        self.assertRegex(radky[1][i["Poznámka"]], r"^Volejte <TELEFON_\d+>$")

    def test_cp1250_a_oddelovac(self):
        cesta = Path(self.tmp.name) / "stary.csv"
        cesta.write_bytes("Jméno,Cena\nŠtěpán,100\n".encode("cp1250"))
        text = e.nacti_text(cesta)
        self.assertIn("Štěpán", text)
        cisty, _, _ = e.ocisti(text, self.cfg, self.mapa)
        self.assertEqual(cisty, "Jméno,Cena\n<OSOBA_1>,100\n")

    def test_cli_zapise_soubor_a_nezmeni_vstup(self):
        vstup = Path(self.tmp.name) / "obj.csv"
        vstup.write_text(CSV, encoding="utf-8")
        vyst = Path(self.tmp.name) / "cisty" / "obj.csv"
        env = {"OCHRANA_MAPA": str(Path(self.tmp.name) / "m.json"), "PATH": "/usr/bin:/bin"}
        p = subprocess.run([sys.executable, str(Path(e.__file__)), str(vstup), "-o", str(vyst)],
                           capture_output=True, text=True, env=env)
        self.assertEqual(p.returncode, 0, p.stderr)
        self.assertNotIn("jana@", vyst.read_text(encoding="utf-8"))
        self.assertIn("jana@", vstup.read_text(encoding="utf-8"))
        self.assertIn("ZAHOZEN", p.stdout)

    def test_excel_se_odmitne(self):
        x = Path(self.tmp.name) / "a.xlsx"
        x.write_bytes(b"x")
        self.assertEqual(e.main(["exporty.py", str(x)]), 2)


if __name__ == "__main__":
    unittest.main(verbosity=1)
