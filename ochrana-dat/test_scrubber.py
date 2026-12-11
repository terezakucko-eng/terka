#!/usr/bin/env python3
"""Testy pseudonymizační vrstvy. Spuštění: python3 ochrana-dat/test_scrubber.py"""
import tempfile
import unittest
from pathlib import Path

import scrubber as s


def _iban(bban: str, cc: str = "CZ") -> str:
    cislo = "".join(str(int(c, 36)) for c in bban + cc + "00")
    return f"{cc}{98 - int(cislo) % 97:02d}{bban}"


def _platny_ucet() -> str:
    return next(f"{n}" for n in range(1000000, 2000000) if s._kontrola_uctu(f"{n:010d}"))


def _luhn_karta() -> str:
    zaklad = "411111111111111"
    return next(zaklad + str(d) for d in range(10) if s._luhn(zaklad + str(d)))


class Zaklad(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.mapa = s.Mapa(Path(self.tmp.name) / "mapa.json")
        self.cfg = s.nacti_pravidla()

    def scrub(self, text, cfg=None):
        return s.scrub(text, self.mapa, cfg or self.cfg, ulozit=False)


class Maskovani(Zaklad):
    def test_email_a_stejny_token(self):
        cisty, nalezy = self.scrub("Napiš jana@firma.cz a pak znovu Jana@Firma.cz, ne petr@firma.cz.")
        self.assertEqual(cisty, "Napiš <EMAIL_1> a pak znovu <EMAIL_1>, ne <EMAIL_2>.")
        self.assertEqual(len(nalezy), 3)

    def test_telefony(self):
        for tel in ["+420 777 123 456", "+421 905 123 456", "777 123 456", "777123456", "00420777123456"]:
            self.mapa = s.Mapa(Path(self.tmp.name) / f"m{tel[-4:]}{len(tel)}.json")
            cisty, _ = self.scrub(f"Volej {tel}.")
            self.assertEqual(cisty, "Volej <TELEFON_1>.", tel)

    def test_desetinna_cisla_nejsou_telefon_ani_rodne_cislo(self):
        # indexy a procenta z brány: číslice za desetinnou čárkou nejsou osobní údaj (falešné poplachy z 11. 12. 2026)
        for cislo in ["0,612345678", "0,07564070664", "0,000002033898589", "3,516638073", "62,9313506",
                      "0,8501011234", "1.777123456", "0,4111111111111111"]:
            cisty, nalezy = self.scrub(f"Hodnota {cislo} v tabulce.")
            self.assertEqual(cisty, f"Hodnota {cislo} v tabulce.", cislo)
            self.assertEqual(nalezy, [], cislo)

    def test_telefon_vedle_desetinneho_cisla_se_maskuje_dal(self):
        cisty, _ = self.scrub("Podíl 2,5 %, volej 777123456 nebo +420 777 123 456.")
        self.assertEqual(cisty, "Podíl 2,5 %, volej <TELEFON_1> nebo <TELEFON_1>.")

    def test_stejny_telefon_v_ruznem_zapisu_je_jeden_token(self):
        cisty, _ = self.scrub("A +420 777 123 456, B 777123456, C 00420777123456, D +421 777 123 456")
        self.assertEqual(cisty, "A <TELEFON_1>, B <TELEFON_1>, C <TELEFON_1>, D <TELEFON_2>")

    def test_iban_a_ucet(self):
        iban = _iban("08000000001920001453")
        spaced = " ".join(iban[i : i + 4] for i in range(0, len(iban), 4))
        for zapis in (iban, spaced):
            cisty, _ = self.scrub(f"Účet {zapis} děkuji")
            self.assertEqual(cisty, "Účet <IBAN_1> děkuji")
        self.assertEqual(self.scrub(f"Na {_platny_ucet()}/0800 pošli")[0], "Na <UCET_1> pošli")

    def test_ico_jen_s_popiskem(self):
        self.assertEqual(self.scrub("IČO: 12345678")[0], "IČO: <ICO_1>")
        self.assertEqual(self.scrub("číslo 12345678")[0], "číslo 12345678")

    def test_dic(self):
        self.assertEqual(self.scrub("DIČ CZ12345678")[0], "DIČ <DIC_1>")

    def test_adresa(self):
        cisty, _ = self.scrub("Doručit na Dlouhá 12/3, 110 00 Praha prosím")
        self.assertEqual(cisty, "Doručit na <ADRESA_1> prosím")

    def test_osoba_podle_osloveni(self):
        cisty, _ = self.scrub("Dobrý den, paní Nováková, děkuji. Pan Jan Svoboda volal.")
        self.assertIn("paní <OSOBA_1>,", cisty)
        self.assertIn("<OSOBA_2>", cisty)
        self.assertNotIn("Nováková", cisty)

    def test_jmena_z_konfigurace_se_skloňováním(self):
        cfg = {**self.cfg, "jmena": ["Dvořák*", "ACME s.r.o."]}
        cisty, _ = self.scrub("Dvořáková psala, volal Dvořákovi i ACME s.r.o. Dvorana zůstává.", cfg)
        self.assertEqual(cisty, "<OSOBA_1> psala, volal <OSOBA_2> i <OSOBA_3> Dvorana zůstává.")

    def test_cisla_objednavek_z_konfigurace(self):
        cfg = {**self.cfg, "cisla_objednavek": [r"\bOBJ-\d{6,}\b"]}
        self.assertEqual(self.scrub("Viz OBJ-1234567.", cfg)[0], "Viz <OBJEDNAVKA_1>.")

    def test_jmena_z_promenne_prostredi(self):
        import os
        from unittest import mock

        with mock.patch.dict(os.environ, {"OCHRANA_JMENA": "Dvořák*; ACME s.r.o.\nKrál*"}):
            cfg = s.nacti_pravidla()
        self.assertEqual(cfg["jmena"][-3:], ["Dvořák*", "ACME s.r.o.", "Král*"])
        cisty, _ = self.scrub("Dvořáková a Králem i ACME s.r.o.", cfg)
        self.assertEqual(cisty, "<OSOBA_1> a <OSOBA_2> i <OSOBA_3>")

    def test_povolene_emaily_a_domeny(self):
        cfg = {**self.cfg, "povolene_emaily": ["info@x.cz"], "povolene_domeny": ["firma.cz"]}
        cisty, _ = self.scrub("info@x.cz, kdokoli@firma.cz, cizi@jine.cz", cfg)
        self.assertEqual(cisty, "info@x.cz, kdokoli@firma.cz, <EMAIL_1>")


class Utajeni(Zaklad):
    def test_rodne_cislo(self):
        for zapis in ("800101/0006", "8001010006"):
            cisty, nalezy = self.scrub(f"RČ {zapis}.")
            self.assertEqual(cisty, "RČ [UTAJENO:RODNE_CISLO].")
            self.assertEqual(nalezy[0].trida, "blok")

    def test_karta(self):
        k = _luhn_karta()
        spaced = " ".join(k[i : i + 4] for i in range(0, 16, 4))
        self.assertEqual(self.scrub(f"Karta {spaced}.")[0], "Karta [UTAJENO:KARTA].")

    def test_dlouhe_cislo_s_platnym_luhnem_bez_znacky_karty_neni_karta(self):
        for n in range(10):
            c = "0042077712345" + str(n)
            if s._luhn(c):
                self.assertNotIn("KARTA", self.scrub(f"Volej {c}.")[0], c)

    def test_tajemstvi(self):
        self.assertEqual(self.scrub("heslo: Tajne1234!")[0], "heslo: [UTAJENO:TAJEMSTVI]")
        self.assertIn("[UTAJENO:TAJEMSTVI]", self.scrub("klíč sk-ant-abcdefghijklmnopqrstuvwxyz0123")[0])
        self.assertIn("[UTAJENO:TAJEMSTVI]", self.scrub("Authorization: Bearer abcdefghijklmnopqrstuvwxyz012345")[0])
        pem = "-----BEGIN PRIVATE KEY-----\nMIIabc\n-----END PRIVATE KEY-----"
        self.assertEqual(self.scrub(pem)[0], "[UTAJENO:TAJEMSTVI]")

    def test_utajene_se_neuklada_do_mapy(self):
        self.scrub("RČ 800101/0006")
        self.assertNotIn("800101", str(self.mapa.hodnoty) + str(self.mapa.dopredu))


class NesmiMaskovat(Zaklad):
    def test_bezne_texty(self):
        for text in [
            "Sleva 20 % do 6. 12. 2026, cena 1 299 Kč",
            "AkuWand Next Gen, fotka 10328M-000 a 1066 × 1600 px",
            "Kampaň 12/2026 a verze 3.2.1",
            "Rozměr 1900 × 1380, barva #DC004E",
            "Epocha 1733472000 a 1234567890",
            "Drive soubor 1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms",
            "Objednávka 1234567, IBAN CZ00 neplatný, karta 1234 5678 9012 3456",
        ]:
            cisty, nalezy = self.scrub(text)
            self.assertEqual(cisty, text, text)
            self.assertEqual(nalezy, [])


class Obnova(Zaklad):
    def test_kolo_tam_a_zpet(self):
        original = "Zákazník jana@firma.cz, tel. +420 777 123 456, paní Nováková."
        cisty, _ = s.scrub(original, self.mapa, self.cfg, ulozit=True)
        self.assertNotIn("jana@", cisty)
        self.assertEqual(s.restore(cisty, s.Mapa(self.mapa.cesta)), original)

    def test_soubor_mapy_ma_prava_600(self):
        s.scrub("a@b.cz", self.mapa, self.cfg, ulozit=True)
        self.assertEqual(self.mapa.cesta.stat().st_mode & 0o777, 0o600)

    def test_neznamy_token_zustane(self):
        self.assertEqual(s.restore("<EMAIL_99>", self.mapa), "<EMAIL_99>")


class Json(Zaklad):
    def test_id_se_nemeni_text_ano(self):
        data = {
            "threadId": "18c2f4a1b2c3d4e5",
            "id": "abc",
            "messages": [{"from": "jana@firma.cz", "body": "Volej 777 123 456", "messageId": "m1"}],
            "pocet": 3,
        }
        vysl = s.projdi_json(data, lambda t: s.scrub(t, self.mapa, self.cfg, ulozit=False)[0], self.cfg["preskocit_klice"])
        self.assertEqual(vysl["threadId"], "18c2f4a1b2c3d4e5")
        self.assertEqual(vysl["messages"][0]["from"], "<EMAIL_1>")
        self.assertEqual(vysl["messages"][0]["body"], "Volej <TELEFON_1>")
        self.assertEqual(vysl["messages"][0]["messageId"], "m1")
        self.assertEqual(vysl["pocet"], 3)


if __name__ == "__main__":
    unittest.main(verbosity=2)
