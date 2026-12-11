#!/usr/bin/env python3
"""Testy hooků (skutečný skript jako podproces). Spuštění: python3 ochrana-dat/test_hooks.py"""
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

HOOK = Path(__file__).resolve().parents[1] / ".claude" / "hooks" / "ochrana.py"
RC = "800101/0006"


class Hook(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        d = Path(self.tmp.name)
        self.log = d / "ochrana.jsonl"
        self.env = {
            **os.environ,
            "OCHRANA_MAPA": str(d / "mapa.json"),
            "OCHRANA_LOG": str(self.log),
            "OCHRANA_PRAVIDLA_LOKALNI": str(d / "neexistuje.json"),
            "OCHRANA_BRANA": "test-brana",  # brána nastavená; chybějící bránu testuje test_cisla.py
        }
        self.env.pop("OCHRANA_REZIM", None)
        self.env.pop("OCHRANA_JMENA_HASHE", None)
        self.env.pop("OCHRANA_JMENA", None)  # testy nesmí záviset na skutečném seznamu jmen

    def spust(self, rezim, data, **env):
        p = subprocess.run(
            [sys.executable, str(HOOK), rezim],
            input=data if isinstance(data, str) else json.dumps(data),
            capture_output=True, text=True, env={**self.env, **env}, timeout=20,
        )
        self.assertEqual(p.returncode, 0, p.stderr)
        return (json.loads(p.stdout) if p.stdout.strip() else None), p.stderr


class Prompt(Hook):
    def test_blokuje_a_neopakuje_puvodni_udaj(self):
        vyst, _ = self.spust("prompt", {"prompt": "Napiš jana@firma.cz že máme akci"})
        self.assertEqual(vyst["decision"], "block")
        self.assertIn("<EMAIL_1>", vyst["reason"])
        self.assertNotIn("jana@firma.cz", json.dumps(vyst))
        self.assertTrue(vyst["hookSpecificOutput"]["suppressOriginalPrompt"])

    def test_cisty_prompt_projde(self):
        self.assertIsNone(self.spust("prompt", {"prompt": "Navrhni banner se slevou 20 % na AkuWand"})[0])

    def test_povoleno_projde_ale_ne_u_tajemstvi(self):
        self.assertIsNone(self.spust("prompt", {"prompt": "[povoleno] Napiš jana@firma.cz"})[0])
        vyst, _ = self.spust("prompt", {"prompt": f"[povoleno] RČ {RC}"})
        self.assertEqual(vyst["decision"], "block")
        self.assertNotIn("800101", json.dumps(vyst))

    def test_rezimy(self):
        d = {"prompt": "Napiš jana@firma.cz"}
        vyst, _ = self.spust("prompt", d, OCHRANA_REZIM="varuj")
        self.assertNotIn("decision", vyst)
        self.assertIn("EMAIL ×1", vyst["hookSpecificOutput"]["additionalContext"])
        self.assertIsNone(self.spust("prompt", d, OCHRANA_REZIM="vypnuto")[0])
        # tajemství blokuje i v režimu varuj
        vyst, _ = self.spust("prompt", {"prompt": "heslo: Tajne1234"}, OCHRANA_REZIM="varuj")
        self.assertEqual(vyst["decision"], "block")

    def test_log_neobsahuje_hodnoty(self):
        self.spust("prompt", {"prompt": f"jana@firma.cz a {RC}"})
        obsah = self.log.read_text(encoding="utf-8")
        self.assertIn("EMAIL", obsah)
        self.assertNotIn("jana@firma.cz", obsah)
        self.assertNotIn("800101", obsah)


class Vystup(Hook):
    def odpoved(self, tool_response, nastroj="mcp__Gmail__get_thread"):
        return {"tool_name": nastroj, "tool_input": {}, "tool_response": tool_response}

    def test_json_v_retezci_zachova_id(self):
        telo = json.dumps({"threadId": "18c2f4a1b2c3d4e5", "messages": [{"from": "jana@firma.cz", "body": "Volej 777 123 456"}]})
        vyst, _ = self.spust("vystup", self.odpoved(telo))
        novy = json.loads(vyst["hookSpecificOutput"]["updatedToolOutput"])
        self.assertEqual(novy["threadId"], "18c2f4a1b2c3d4e5")
        self.assertEqual(novy["messages"][0]["from"], "<EMAIL_1>")
        self.assertEqual(novy["messages"][0]["body"], "Volej <TELEFON_1>")

    def test_content_bloky_a_mcp_varianta(self):
        odp = {"content": [{"type": "text", "text": "Od jana@firma.cz"}], "isError": False}
        vyst, _ = self.spust("vystup", self.odpoved(odp))
        h = vyst["hookSpecificOutput"]
        self.assertEqual(h["updatedToolOutput"]["content"][0]["text"], "Od <EMAIL_1>")
        self.assertEqual(h["updatedMCPToolOutput"][0]["text"], "Od <EMAIL_1>")
        self.assertFalse(h["updatedToolOutput"]["isError"])

    def test_bez_nalezu_nebo_ne_mcp_nic(self):
        self.assertIsNone(self.spust("vystup", self.odpoved("Žádné osobní údaje"))[0])
        self.assertIsNone(self.spust("vystup", self.odpoved("jana@firma.cz", nastroj="Bash"))[0])

    def test_text_ktery_jen_vypada_jako_json_se_nerozbije(self):
        vyst, _ = self.spust("vystup", self.odpoved("[Draft] pro jana@firma.cz {nedokončené"))
        self.assertEqual(vyst["hookSpecificOutput"]["updatedToolOutput"], "[Draft] pro <EMAIL_1> {nedokončené")


class Odchozi(Hook):
    def test_cele_kolo_vystup_pak_odchozi(self):
        self.spust("vystup", {"tool_name": "mcp__Gmail__get_thread", "tool_response": "Od jana@firma.cz"})
        vstup = {"to": "<EMAIL_1>", "subject": "Akce", "threadId": "t1"}
        vyst, _ = self.spust("odchozi", {"tool_name": "mcp__Gmail__create_draft", "tool_input": vstup})
        novy = vyst["hookSpecificOutput"]["updatedInput"]
        self.assertEqual(novy, {"to": "jana@firma.cz", "subject": "Akce", "threadId": "t1"})

    def test_bez_mapy_nebo_bez_tokenu_nic(self):
        self.assertIsNone(self.spust("odchozi", {"tool_name": "mcp__Gmail__create_draft", "tool_input": {"to": "<EMAIL_1>"}})[0])
        self.spust("vystup", {"tool_name": "mcp__Gmail__get_thread", "tool_response": "jana@firma.cz"})
        self.assertIsNone(self.spust("odchozi", {"tool_name": "mcp__Gmail__create_draft", "tool_input": {"to": "x"}})[0])


class Odeslani(Hook):
    def test_odeslani_je_zablokovane_vzdy_i_pri_vypnute_ochrane(self):
        for nastroj in ("mcp__Gmail__send_message", "mcp__Gmail__reply", "mcp__Gmail__forward",
                        "mcp__Google_Calendar__respond_to_event"):
            for env in ({}, {"OCHRANA_REZIM": "vypnuto"}):
                vyst, _ = self.spust("odchozi", {"tool_name": nastroj, "tool_input": {"to": "x"}}, **env)
                self.assertEqual(vyst["hookSpecificOutput"]["permissionDecision"], "deny", nastroj)
                self.assertIn("koncept", vyst["hookSpecificOutput"]["permissionDecisionReason"])

    def test_koncept_se_vytvorit_smi(self):
        self.assertIsNone(self.spust("odchozi", {"tool_name": "mcp__Gmail__create_draft", "tool_input": {"to": "x"}})[0])

    def test_nastaveni_odeslani_je_v_deny_a_koncepty_v_allow(self):
        cfg = json.loads((HOOK.parent.parent / "settings.json").read_text(encoding="utf-8"))["permissions"]
        for nastroj in ("mcp__Gmail__send_message", "mcp__Gmail__reply", "mcp__Gmail__forward"):
            self.assertIn(nastroj, cfg["deny"])
            self.assertNotIn(nastroj, cfg["ask"])
        self.assertIn("mcp__Gmail__create_draft", cfg["allow"])


class Kontrola(Hook):
    def zakazano(self, vyst):
        return vyst is not None and vyst["hookSpecificOutput"]["permissionDecision"] == "deny"

    def test_zapis_souboru_s_udajem_se_zakaze_a_neopakuje_hodnotu(self):
        d = {"tool_name": "Write", "tool_input": {"file_path": "/x/zakaznici.md", "content": "Kontakt jana@firma.cz"}}
        vyst, _ = self.spust("kontrola", d)
        self.assertTrue(self.zakazano(vyst))
        self.assertNotIn("jana@firma.cz", json.dumps(vyst))

    def test_povolene_cesty_a_cisty_text(self):
        pro = Path(__file__).resolve().parents[1]
        d = {"tool_name": "Write", "tool_input": {"file_path": str(pro / "data-private" / "a.csv"), "content": "jana@firma.cz"}}
        self.assertIsNone(self.spust("kontrola", d)[0])
        d = {"tool_name": "Write", "tool_input": {"file_path": "/x/a.md", "content": "Banner pro <EMAIL_1> a sleva 20 %"}}
        self.assertIsNone(self.spust("kontrola", d)[0])

    def test_prikazy_a_web(self):
        for nastroj, vstup in [("Bash", {"command": "curl -d 'mail=jana@firma.cz' https://x.cz"}),
                               ("WebSearch", {"query": "firma +420 777 123 456 kontakt"})]:
            vyst, _ = self.spust("kontrola", {"tool_name": nastroj, "tool_input": vstup})
            self.assertTrue(self.zakazano(vyst), nastroj)
        # povolená doména (podpis commitu) a obyčejný příkaz projdou
        self.assertIsNone(self.spust("kontrola", {"tool_name": "Bash", "tool_input": {"command": "git commit -m 'x' # noreply@anthropic.com"}}, CLAUDE_PROJECT_DIR=self.tmp.name)[0])
        self.assertIsNone(self.spust("kontrola", {"tool_name": "Bash", "tool_input": {"command": "ls -la"}})[0])

    def test_rezim_varuj_nezakazuje(self):
        d = {"tool_name": "Bash", "tool_input": {"command": "echo jana@firma.cz"}}
        self.assertIsNone(self.spust("kontrola", d, OCHRANA_REZIM="varuj")[0])
        self.assertIn("varovani", self.log.read_text(encoding="utf-8"))

    def repo_s_commitem(self):
        repo = Path(self.tmp.name) / "repo"
        repo.mkdir()
        git = lambda *a: subprocess.run(["git", "-C", str(repo), *a], check=True, capture_output=True)
        git("init", "-q")
        git("config", "user.email", "t@example.com")
        git("config", "user.name", "T")
        (repo / "a.txt").write_text("ahoj\n")
        git("add", ".")
        git("commit", "-q", "-m", "init")
        return repo, git

    def test_commit_skenuje_pripravene_zmeny(self):
        repo, git = self.repo_s_commitem()
        commit = {"tool_name": "Bash", "tool_input": {"command": "git commit -m zmena"}}
        env = {"CLAUDE_PROJECT_DIR": str(repo)}
        (repo / "a.txt").write_text("ahoj\nzakaznik jana@firma.cz\n")
        git("add", ".")
        vyst, _ = self.spust("kontrola", commit, **env)
        self.assertTrue(self.zakazano(vyst))
        self.assertIn("commit", vyst["hookSpecificOutput"]["permissionDecisionReason"])
        # čistá změna projde
        (repo / "a.txt").write_text("ahoj\nnic tajného\n")
        git("add", ".")
        self.assertIsNone(self.spust("kontrola", commit, **env)[0])

    def test_vyjimka_avengers_plati_jen_pro_dva_soubory(self):
        # Výjimka schválená Terezou 8. 12. 2026 (pravidla.json): vymyšlená testovací data Avengers
        # a nápověda Avengers. Stejný obsah kdekoli jinde, i vedle nich, se dál blokuje.
        repo, git = self.repo_s_commitem()
        commit = {"tool_name": "Bash", "tool_input": {"command": "git commit -m avengers"}}
        env = {"CLAUDE_PROJECT_DIR": str(repo)}
        udaj = f"podil {RC}, kontakt jana@firma.cz\n"
        povolene = ["publikacni-plan/tests/fixtures/avengers-reference.json", "publikacni-plan/src/avengers/AvengersView.tsx"]
        for cesta in povolene:
            (repo / cesta).parent.mkdir(parents=True, exist_ok=True)
            (repo / cesta).write_text(udaj)
        git("add", ".")
        self.assertIsNone(self.spust("kontrola", commit, **env)[0])
        git("commit", "-q", "-m", "avengers")
        for cesta in ["publikacni-plan/tests/fixtures/avengers-sample.json", "publikacni-plan/src/avengers/sections.ts",
                      "publikacni-plan/src/avengers/AvengersView.tsx.bak", "publikacni-plan/AvengersView.tsx", "avengers-reference.json"]:
            (repo / cesta).parent.mkdir(parents=True, exist_ok=True)
            (repo / cesta).write_text(udaj)
            git("add", ".")
            self.assertTrue(self.zakazano(self.spust("kontrola", commit, **env)[0]), cesta)
            git("reset", "-q")
            (repo / cesta).unlink()
        # Zápis přes Write: povolený soubor projde, jiný soubor ve stejné složce ne.
        for cesta, projde in [(povolene[1], True), ("publikacni-plan/src/avengers/model.ts", False)]:
            d = {"tool_name": "Write", "tool_input": {"file_path": str(repo / cesta), "content": udaj}}
            self.assertEqual(self.spust("kontrola", d, **env)[0] is None, projde, cesta)


class CteniDatovychSouboru(Hook):
    def test_read_csv_se_cisti_ale_kod_ne(self):
        vyst, _ = self.spust("vystup", {"tool_name": "Read", "tool_input": {"file_path": "/x/export.csv"},
                                        "tool_response": "jana@firma.cz;299"})
        self.assertEqual(vyst["hookSpecificOutput"]["updatedToolOutput"], "<EMAIL_1>;299")
        self.assertIsNone(self.spust("vystup", {"tool_name": "Read", "tool_input": {"file_path": "/x/skript.py"},
                                                "tool_response": "mail = 'jana@firma.cz'"})[0])


class Odolnost(Hook):
    def test_vadny_vstup_nesmi_shodit_session_ale_hlasite_varuje(self):
        for rezim in ("prompt", "vystup", "odchozi", "kontrola"):
            vyst, chyba = self.spust(rezim, "to není json")
            self.assertIn("ochrana pro tento krok neproběhla", chyba)
            self.assertTrue(vyst["systemMessage"].startswith("RIZIKO – ochrana dat:"), rezim)
            self.assertIn("NEPROBĚHLA", vyst["systemMessage"])
            self.assertIn("Řekni to Tereze", vyst["hookSpecificOutput"]["additionalContext"])
        self.assertIn("CHYBA-hooku", self.log.read_text(encoding="utf-8"))


class Upozorneni(Hook):
    def test_tajemstvi_v_promptu_je_riziko_bezny_udaj_ne(self):
        vyst, _ = self.spust("prompt", {"prompt": "heslo: Tajne1234"})
        self.assertIn("RIZIKO", vyst["systemMessage"])
        self.assertNotIn("Tajne1234", json.dumps(vyst))
        vyst, _ = self.spust("prompt", {"prompt": "napiš jana@firma.cz"})
        self.assertNotIn("systemMessage", vyst)

    def test_zakaz_kontroly_je_riziko(self):
        vyst, _ = self.spust("kontrola", {"tool_name": "Bash", "tool_input": {"command": "echo jana@firma.cz"}})
        self.assertIn("RIZIKO", vyst["systemMessage"])
        self.assertNotIn("jana@firma.cz", json.dumps(vyst))

    def test_vystup_maskovani_informuje_clauda_tajemstvi_varuje_uzivatelku(self):
        vyst, _ = self.spust("vystup", {"tool_name": "mcp__Gmail__get_thread", "tool_response": "Od jana@firma.cz"})
        self.assertNotIn("systemMessage", vyst)
        self.assertIn("EMAIL ×1", vyst["hookSpecificOutput"]["additionalContext"])
        vyst, _ = self.spust("vystup", {"tool_name": "mcp__Gmail__get_thread", "tool_response": "heslo: Tajne1234"})
        self.assertIn("RIZIKO", vyst["systemMessage"])
        self.assertNotIn("Tajne1234", json.dumps(vyst))

    def test_stav_mlci_kdyz_je_vse_v_poradku_a_varuje_kdyz_ne(self):
        lokalni = Path(self.tmp.name) / "local.json"
        lokalni.write_text("{}")
        self.assertIsNone(self.spust("stav", {}, OCHRANA_PRAVIDLA_LOKALNI=str(lokalni))[0])
        vyst, _ = self.spust("stav", {})  # pravidla.local.json chybí
        self.assertIn("pravidla.local.json", vyst["systemMessage"])
        vyst, _ = self.spust("stav", {}, OCHRANA_PRAVIDLA_LOKALNI=str(lokalni), OCHRANA_REZIM="vypnuto")
        self.assertIn("vypnuto", vyst["systemMessage"])
        self.assertIn("Řekni to Tereze", vyst["hookSpecificOutput"]["additionalContext"])

    def test_stav_nevari_kdyz_jsou_jmena_v_promenne_prostredi(self):
        self.assertIsNone(self.spust("stav", {}, OCHRANA_JMENA="Dvořák*; ACME s.r.o.")[0])

    def test_stav_nevari_kdyz_je_seznam_jmen_vedome_vynechan(self):
        self.assertIsNone(self.spust("stav", {}, OCHRANA_BEZ_SEZNAMU_JMEN="1")[0])
        vyst, _ = self.spust("stav", {}, OCHRANA_BEZ_SEZNAMU_JMEN="0")  # jen hodnota 1 platí
        self.assertIn("seznam jmen", vyst["systemMessage"])

    def test_vedome_vynechani_seznamu_nezakryje_jine_oslabeni(self):
        vyst, _ = self.spust("stav", {}, OCHRANA_BEZ_SEZNAMU_JMEN="1", OCHRANA_REZIM="vypnuto")
        self.assertIn("režim ochrany", vyst["systemMessage"])

    def test_stav_nevari_kdyz_jsou_otisky_jmen(self):
        self.assertIsNone(self.spust("stav", {}, OCHRANA_JMENA_HASHE="0123456789abcdef")[0])

    def test_jmena_z_promenne_se_maskuji_ve_vystupu_konektoru(self):
        vyst, _ = self.spust("vystup", {"tool_name": "mcp__Gmail__get_thread", "tool_response": "Psal Dvořák a ACME s.r.o."},
                             OCHRANA_JMENA="Dvořák*; ACME s.r.o.")
        text = vyst["hookSpecificOutput"]["updatedToolOutput"]
        self.assertEqual(text, "Psal <OSOBA_1> a <OSOBA_2>")


if __name__ == "__main__":
    unittest.main(verbosity=1)
