#!/usr/bin/env python3
"""Testy rozpoznání jmen bez seznamu. Spuštění: python3 ochrana-dat/test_jmena.py"""
import contextlib
import io
import json
import os
import re
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import jmena as j
import scrubber as s


class Koren(unittest.TestCase):
    def test_skloňování_a_rody_dávají_stejný_kmen(self):
        skupiny = [
            ["Novák", "Nováka", "Novákovi", "Novákem", "Nováková", "Novákové", "Novákovou", "NOVÁK"],
            ["Černý", "Černého", "Černému", "Černým", "Černá", "Černou"],
            ["Krejčí", "Krejčího", "Krejčímu", "Krejčím"],
            ["Procházka", "Procházky", "Procházkovi", "Procházkou", "Procházková"],
            ["Svoboda", "Svobodu", "Svobodovi", "Svobodová"],
            ["Král", "Králem", "Králi", "Králová"],
        ]
        for skupina in skupiny:
            self.assertEqual({j.koren(x) for x in skupina}, {j.koren(skupina[0])}, skupina)

    def test_ruzna_jmena_ruzne_otisky(self):
        self.assertNotEqual(j.otisk("Novák"), j.otisk("Dvořák"))
        self.assertEqual(len(j.otisk("Novák")), 16)

    def test_otisk_neobsahuje_jmeno(self):
        self.assertNotIn("novak", j.otisk("Novák"))


class KrestniJmena(unittest.TestCase):
    def setUp(self):
        # Test nesmí záviset na jménech nastavených v prostředí (OCHRANA_JMENA, OCHRANA_JMENA_HASHE).
        env = mock.patch.dict(os.environ, {"OCHRANA_JMENA": "", "OCHRANA_JMENA_HASHE": ""})
        env.start()
        self.addCleanup(env.stop)
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.mapa = s.Mapa(Path(self.tmp.name) / "mapa.json")
        self.cfg = s.nacti_pravidla()

    def scrub(self, text, cfg=None):
        return s.scrub(text, self.mapa, cfg or self.cfg, ulozit=False)[0]

    def test_krestni_a_prijmeni_i_ve_skloňování(self):
        for text in [
            "Volal Jan Svoboda ráno.",
            "Poslali jsme Janě Svobodové balík.",
            "Objednala Lence Nové dárek.",
            "Karlovi Novákovi jsme odpověděli.",
            "Viděli jsme Petra Horáka.",
            "Marie Dvořáková psala.",
        ]:
            cisty = self.scrub(text)
            self.assertIn("<OSOBA_", cisty, text)
            for slovo in ("Svobod", "Novák", "Horák", "Dvořák", "Nové"):
                self.assertNotIn(slovo, cisty, text)

    def test_cela_dvojice_je_jeden_token(self):
        self.assertEqual(self.scrub("Volal Jan Svoboda ráno."), "Volal <OSOBA_1> ráno.")

    def test_nemaskovat_bezny_text(self):
        for text in [
            "Petr volal včera.",  # jen křestní jméno bez příjmení
            "Eva Praha kampaň",  # za jménem je město
            "AkuWand Next Gen, kampaň Black Friday",
            "Jan zítra nepřijde.",  # příjmení s malým písmenem
            "jan novák",  # vše malými
            "Valentýn 2027 a Vánoce",
        ]:
            self.assertEqual(self.scrub(text), text, text)

    def test_jde_vypnout(self):
        cfg = {**self.cfg, "krestni_jmena": False}
        self.assertEqual(self.scrub("Volal Jan Svoboda.", cfg), "Volal Jan Svoboda.")

    def test_povolena_hodnota_se_nemaskuje(self):
        cfg = {**self.cfg, "povolene_hodnoty": ["Jan Novák"]}
        self.assertEqual(self.scrub("Podepsal Jan Novák.", cfg), "Podepsal Jan Novák.")


class Otisky(unittest.TestCase):
    def setUp(self):
        # Test nesmí záviset na jménech nastavených v prostředí (OCHRANA_JMENA, OCHRANA_JMENA_HASHE).
        env = mock.patch.dict(os.environ, {"OCHRANA_JMENA": "", "OCHRANA_JMENA_HASHE": ""})
        env.start()
        self.addCleanup(env.stop)
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.mapa = s.Mapa(Path(self.tmp.name) / "mapa.json")

    def cfg(self, **dalsi):
        with mock.patch.dict(os.environ, {"OCHRANA_JMENA_HASHE": ""}):
            cfg = s.nacti_pravidla()
        return {**cfg, **dalsi}

    def scrub(self, text, cfg):
        return s.scrub(text, self.mapa, cfg, ulozit=False)[0]

    def test_prijmeni_podle_otisku_bez_krestniho(self):
        cfg = self.cfg(jmena_hashe=[j.otisk("Zelinka")])
        self.assertEqual(self.scrub("Zákazník Zelinková napsal.", cfg), "Zákazník <OSOBA_1> napsal.")
        # Jiný pád = jiná značka (záměrně: při obnově textu zůstane správné skloňování).
        self.assertEqual(self.scrub("Napsal jsem Zelinkovi.", cfg), "Napsal jsem <OSOBA_2>.")

    def test_jiná_jména_zůstanou(self):
        cfg = self.cfg(jmena_hashe=[j.otisk("Zelinka")])
        text = "Zákazník Horáková napsal."
        self.assertEqual(self.scrub(text, cfg), text)

    def test_krestni_plus_otisk_je_jeden_token(self):
        cfg = self.cfg(jmena_hashe=[j.otisk("Zelinka")])
        self.assertEqual(self.scrub("Volal Jan Zelinka.", cfg), "Volal <OSOBA_1>.")

    def test_otisky_z_promenne_prostredi(self):
        with mock.patch.dict(os.environ, {"OCHRANA_JMENA_HASHE": f"{j.otisk('Zelinka')}, {j.otisk('Horák')}"}):
            cfg = s.nacti_pravidla()
        self.assertEqual(cfg["jmena_hashe"][-2:], [j.otisk("Zelinka"), j.otisk("Horák")])
        self.assertEqual(self.scrub("Zelinka a Horáková", cfg), "<OSOBA_1> a <OSOBA_2>")

    def test_velka_pismena(self):
        cfg = self.cfg(jmena_hashe=[j.otisk("Zelinka")])
        self.assertEqual(self.scrub("ZELINKA", cfg), "<OSOBA_1>")

    def test_nevelke_slovo_se_neberou(self):
        cfg = self.cfg(jmena_hashe=[j.otisk("Zelinka")])
        self.assertEqual(self.scrub("zelinka", cfg), "zelinka")


class Nastroj(unittest.TestCase):
    def test_vypise_jen_otisky_ne_jmena(self):
        with tempfile.TemporaryDirectory() as tmp:
            soubor = Path(tmp) / "jmena.txt"
            soubor.write_text("Jan Zelinka\nPetra Horáková\nFirma Alfa\n", encoding="utf-8")
            ven = io.StringIO()
            with contextlib.redirect_stdout(ven):
                j.main(["jmena.py", str(soubor)])
        radek = ven.getvalue().strip()
        self.assertTrue(radek.startswith("OCHRANA_JMENA_HASHE="))
        for jmeno in ("zelinka", "horak", "alfa", "Zelinka", "Horáková"):
            self.assertNotIn(jmeno, radek)
        self.assertEqual(
            radek.split("=", 1)[1].split(","),
            [j.otisk("Zelinka"), j.otisk("Horáková"), j.otisk("Alfa")],
        )


@unittest.skipUnless(shutil.which("node"), "node není nainstalovaný")
class StrankaHashJmen(unittest.TestCase):
    """Stránka hash-jmen.html musí počítat stejné otisky jako jmena.py, jinak by se jména nezachytila."""

    def test_js_a_python_davaji_stejne_otisky(self):
        html = (Path(__file__).resolve().parent / "hash-jmen.html").read_text(encoding="utf-8")
        js = re.search(r"<script>(.*?)</script>", html, re.S).group(1)
        slova = ["Zelinka", "Horáková", "Černý", "Černého", "Krejčí", "Procházka", "Procházkovi", "Dvořák",
                 "Alfa", "Šťastný", "Ťuk", "Ždárský", "Králová", "Beneš", "Benešová", "a" * 70]
        with tempfile.TemporaryDirectory() as tmp:
            (Path(tmp) / "hash.js").write_text(js, encoding="utf-8")
            (Path(tmp) / "run.js").write_text(
                'const h = require("./hash.js"); const w = JSON.parse(process.argv[2]);'
                "console.log(JSON.stringify(w.map(x => [h.koren(x), h.otisk(x)])));",
                encoding="utf-8",
            )
            ven = subprocess.run(["node", "run.js", json.dumps(slova)], cwd=tmp, capture_output=True, text=True, check=True)
        self.assertEqual(json.loads(ven.stdout), [[j.koren(w), j.otisk(w)] for w in slova])


if __name__ == "__main__":
    unittest.main(verbosity=2)
