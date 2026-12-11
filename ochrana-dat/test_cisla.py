#!/usr/bin/env python3
"""Testy vrstvy pro finanční čísla (cisla.py a napojení do hooků). Spuštění: python3 ochrana-dat/test_cisla.py

Všechna čísla tady jsou vymyšlená."""
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

import cisla as c
import scrubber as s

HOOK = Path(__file__).resolve().parents[1] / ".claude" / "hooks" / "ochrana.py"


class Zaklad(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.mapa = s.Mapa(Path(self.tmp.name) / "mapa.json")
        self.cfg = s.nacti_pravidla()

    def scrub(self, text):
        return s.scrub(text, self.mapa, self.cfg, ulozit=False)[0]


class CastkyVTextu(Zaklad):
    def test_castky_s_menou_nad_prahem(self):
        for text in ["Rozpočet kampaně 199 000 Kč bez DPH", "Tržba za prosinec 38,3 mil. Kč", "Nabídka € 12 000",
                     "Obrat 1.250.000 CZK", "Spend 50 tis. Kč", "Faktura na 2 500 000 Ft", "Celkem 45 000 lei"]:
            self.assertIn("<CASTKA_", self.scrub(text), text)

    def test_cislo_u_klicoveho_slova_i_bez_meny(self):
        for text in ["plán 46 464 629", "náklady 2 699 Kč", "marže 18 500", "zisk: 1 250", "GM1 4 378 845",
                     "runrate 19 589 465", "target dne 1 774 684"]:
            self.assertIn("<CASTKA_", self.scrub(text), text)

    def test_ceny_produktu_procenta_data_a_roky_zustanou(self):
        for text in ["Sleva 20 % do 6. 12. 2026, cena 1 299 Kč", "AkuWand za 1 490 Kč", "PNO 13,0 %",
                     "plnění plánu 82,3 %", "Kampaň 2027 a tržba 2026", "plán na 9. 12. 2026", "formát 1066 × 1600 px",
                     "Data k 9.12.2026 · den 9 z 31"]:
            self.assertEqual(self.scrub(text), text, text)

    def test_kod_s_vyrazy_neni_castka(self):
        for text in ["const pct = c / p.plan * 100;", "plan = 1000", "target[1200]", "if (plan > 5000) {",
                     "x(p.plan) + 1500"]:
            self.assertEqual(self.scrub(text), text, text)

    def test_nasobeni_sta_pro_procenta_neni_castka(self):
        # Výpočet procent v kódu a ve vzorcích: znak × a ÷ stejně jako * a /. Dřív to hook bral jako částku.
        for text in ["plnění_planu = skutecnost ÷ plan × 100", "PNO = naklady / trzba × 100", "pct = zisk × 100 / trzba",
                     "podil = tržba_kanalu ÷ tržba_celkem × 100", "plan × 100"]:
            self.assertEqual(self.scrub(text), text, text)

    def test_nasobeni_nesmi_schovat_skutecnou_castku(self):
        # Věta s částkou za slovem a měnou se maskuje dál, i když se v textu objeví ×.
        self.assertIn("<CASTKA_", self.scrub("Rozpočet 199 000 Kč, formát 1066 × 1600 px"))
        self.assertIn("<CASTKA_", self.scrub("tržba za prosinec 38,3 mil. Kč"))

    def test_obnova_vraci_puvodni_castku(self):
        text = "Rozpočet 199 000 Kč a tržba 38,3 mil. Kč"
        cisty = self.scrub(text)
        self.assertNotIn("199 000", cisty)
        self.assertEqual(s.restore(cisty, self.mapa), text)

    def test_stejna_castka_stejny_token(self):
        self.assertEqual(self.scrub("rozpočet 199 000 Kč a znovu rozpočet 199000 Kč"), "rozpočet <CASTKA_1> a znovu rozpočet <CASTKA_1>")


class PrisnyRezimTabulky(Zaklad):
    def maskuj(self, text):
        return c.maskuj_tabulku(text, self.mapa)[0]

    def test_kazde_cislo_v_bunce(self):
        for text in ["11 979 155 Kč", "-17 793 998 Kč", "25340362,44", "0,9914754162", "46365", "1 004"]:
            self.assertRegex(self.maskuj(text), r"^<(CASTKA|CISLO)_\d+>$", text)
        self.assertRegex(self.maskuj("82,3%"), r"^<PROCENTO_\d+>$")
        self.assertRegex(self.maskuj("+4,4 p. b."), r"^<PROCENTO_\d+>$")

    def test_struktura_zustava(self):
        for text in ["9", "31", "2026", "RS CZ", "Data k 9. 12. · den 9 z 31", "'2026_12 Přehled trhů'!A2:F8",
                     "=SUM(B2:B9)*1,2816", "=IFERROR(B13/C13;\"\")", "út 1. 12.", "2026-12-09", "12:00"]:
            self.assertEqual(self.maskuj(text), text, text)

    def test_cisla_v_textove_bunce(self):
        vystup = self.maskuj("uplynulo 28,4% měsíce · predikce tržby 40 059 678 Kč · přesnost ±1,2%")
        self.assertNotIn("40 059 678", vystup)
        self.assertNotIn("28,4", vystup)
        self.assertIn("uplynulo", vystup)
        self.assertEqual(s.restore(vystup, self.mapa), "uplynulo 28,4% měsíce · predikce tržby 40 059 678 Kč · přesnost ±1,2%")


class Hooky(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        d = Path(self.tmp.name)
        self.env = {**os.environ, "OCHRANA_MAPA": str(d / "mapa.json"), "OCHRANA_LOG": str(d / "log.jsonl"),
                    "OCHRANA_PRAVIDLA_LOKALNI": str(d / "neexistuje.json"), "OCHRANA_BRANA": "brana-1"}
        for k in ("OCHRANA_REZIM", "OCHRANA_JMENA", "OCHRANA_JMENA_HASHE"):
            self.env.pop(k, None)

    def spust(self, rezim, data, **env):
        p = subprocess.run([sys.executable, str(HOOK), rezim], input=json.dumps(data), capture_output=True,
                           text=True, env={**self.env, **env}, timeout=20)
        self.assertEqual(p.returncode, 0, p.stderr)
        return json.loads(p.stdout) if p.stdout.strip() else None

    def tabulka(self, sid):
        odpoved = {"content": [{"type": "text", "text": json.dumps(
            {"range": "'Přehled'!A1:C3", "values": [["Trh", "Tržba", "Plnění"], ["RS CZ", "19 589 465 Kč", "52,4%"],
                                                    ["Den", "9", "2026"]]}, ensure_ascii=False)}]}
        return {"tool_name": "mcp__Google_Sheets__get_values", "tool_input": {"spreadsheetId": sid, "range": "'Přehled'!A1:C3"},
                "tool_response": odpoved}

    def test_surova_tabulka_vsechna_cisla_tokeny(self):
        vyst = self.spust("vystup", self.tabulka("surova-avengers"))
        text = json.dumps(vyst, ensure_ascii=False)
        self.assertNotIn("19 589 465", text)
        self.assertNotIn("52,4", text)
        self.assertIn("RS CZ", text)
        self.assertIn('"2026"', vyst["hookSpecificOutput"]["updatedMCPToolOutput"][0]["text"])
        self.assertIn("surová tabulka mimo bránu", vyst["hookSpecificOutput"]["additionalContext"])

    def test_brana_projde_bez_prisneho_rezimu(self):
        data = self.tabulka("brana-1")
        data["tool_response"]["content"][0]["text"] = json.dumps({"values": [["Trh", "Plnění %"], ["RS CZ", "52,4"]]})
        self.assertIsNone(self.spust("vystup", data))

    def test_number_value_v_get_spreadsheet(self):
        data = {"tool_name": "mcp__Google_Sheets__get_spreadsheet", "tool_input": {"spreadsheetId": "surova"},
                "tool_response": {"content": [{"type": "text", "text": json.dumps(
                    {"sheets": [{"properties": {"sheetId": 7}, "data": [{"startRow": 37, "rowData": [{"values": [
                        {"userEnteredValue": {"numberValue": 175438.69}},
                        {"userEnteredValue": {"formulaValue": "=SUM(B2:B9)"}}]}]}]}]})}]}}
        text = self.spust("vystup", data)["hookSpecificOutput"]["updatedMCPToolOutput"][0]["text"]
        self.assertNotIn("175438", text)
        self.assertIn("=SUM(B2:B9)", text)
        self.assertIn('"sheetId": 7', text)
        self.assertIn('"startRow": 37', text)

    def test_cteni_surove_tabulky_chce_souhlas(self):
        vyst = self.spust("odchozi", {"tool_name": "mcp__Google_Sheets__get_values",
                                      "tool_input": {"spreadsheetId": "surova", "range": "A1:B2"}})
        self.assertEqual(vyst["hookSpecificOutput"]["permissionDecision"], "ask")
        self.assertIsNone(self.spust("odchozi", {"tool_name": "mcp__Google_Sheets__get_values",
                                                 "tool_input": {"spreadsheetId": "brana-1", "range": "A1:B2"}}))

    def test_cele_kolo_tokeny_se_pri_zapisu_vrati(self):
        vyst = self.spust("vystup", self.tabulka("surova"))
        text = vyst["hookSpecificOutput"]["updatedMCPToolOutput"][0]["text"]
        token = json.loads(text)["values"][1][1]
        zapis = self.spust("odchozi", {"tool_name": "mcp__Google_Sheets__update_values",
                                       "tool_input": {"spreadsheetId": "surova", "range": "B2", "values": [[token]]}})
        self.assertEqual(zapis["hookSpecificOutput"]["updatedInput"]["values"], [["19 589 465 Kč"]])

    def test_castka_v_promptu_a_v_zapisu(self):
        vyst = self.spust("prompt", {"prompt": "Tržba za listopad byla 31 546 542 Kč, napiš shrnutí"})
        self.assertEqual(vyst["decision"], "block")
        self.assertNotIn("31 546 542", json.dumps(vyst, ensure_ascii=False))
        vyst = self.spust("kontrola", {"tool_name": "Write", "tool_input": {"file_path": "poznamka.md",
                                                                             "content": "rozpočet 250 000 Kč"}})
        self.assertEqual(vyst["hookSpecificOutput"]["permissionDecision"], "deny")

    def test_bez_brany_varuje_pri_startu(self):
        lokalni = Path(self.tmp.name) / "pravidla.local.json"
        lokalni.write_text(json.dumps({"jmena": ["Dvořák*"]}), encoding="utf-8")
        env = {**self.env, "OCHRANA_PRAVIDLA_LOKALNI": str(lokalni)}
        env.pop("OCHRANA_BRANA")
        p = subprocess.run([sys.executable, str(HOOK), "stav"], input="{}", capture_output=True, text=True, env=env, timeout=20)
        self.assertIn("brána pro finanční čísla", p.stdout)
        self.assertIsNone(self.spust("stav", {}, OCHRANA_PRAVIDLA_LOKALNI=str(lokalni)))


if __name__ == "__main__":
    unittest.main(verbosity=1)
