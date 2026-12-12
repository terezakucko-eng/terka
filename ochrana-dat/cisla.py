#!/usr/bin/env python3
"""Finanční čísla: tržby, náklady, marže, profity (README, kapitola 8).

Jen standardní knihovna. Dvě úrovně:

  najdi_castky(text, cfg)       částky v běžném textu (e-mail, dokument, prompt, zápis souboru):
                                číslo s měnou (Kč, €, Ft, lei, лв, zł ...) nebo číslo kousek za
                                slovem jako tržba, náklady, marže, zisk, rozpočet. Částka s měnou
                                od cisla.prah_czk (ceny produktů pod ním jsou zelená data), číslo
                                u klíčového slova od cisla.prah_kontext_czk. Vrací (od, do) úseky.
  maskuj_tabulku(text, mapa)    přísný režim pro surové tabulky: zamaskuje KAŽDÉ číslo kromě
                                struktury (dny 1–31, roky, data, časy, vzorce). Čísla dostanou
                                vratné tokeny <CASTKA_n>, <PROCENTO_n>, <CISLO_n>.

Brána (Apps Script v ochrana-dat/brana/) je hlavní ochrana: surová čísla nikdy neopustí
Google a Claude dostane jen odvozené poměry. Tenhle modul je druhá pojistka v Claude Code.
"""
from __future__ import annotations

import os
import re
from typing import Optional

MENY = {
    "kč": "CZK", "kc": "CZK", "czk": "CZK",
    "€": "EUR", "eur": "EUR", "euro": "EUR",
    "ft": "HUF", "huf": "HUF",
    "lei": "RON", "ron": "RON",
    "лв": "BGN", "лв.": "BGN", "bgn": "BGN",
    "zł": "PLN", "zl": "PLN", "pln": "PLN",
    "$": "USD", "usd": "USD",
}
_MENA_ZA = r"(?:Kč|Kc|CZK|€|EUR|euro|Ft|HUF|lei|RON|лв\.?|BGN|zł|PLN|USD|\$)"
_MENA_PRED = r"(?:€|EUR|CZK|USD|\$)"
# Číslo: tisíce oddělené mezerou (i nezlomitelnou) nebo tečkou, desetinná čárka/tečka.
_CISLO = r"[-+−]?(?:\d{1,3}(?:[   ]\d{3})+|\d{1,3}(?:\.\d{3}){2,}|\d+)(?:[.,]\d+)?"
_NASOBEK = r"(?:\s*(?P<nas>mld|mil|tis|k|M)\.?)?"
_NASOBKY = {"mld": 1e9, "mil": 1e6, "tis": 1e3, "k": 1e3, "M": 1e6}

_S_MENOU_ZA = re.compile(rf"(?<![\w.,])(?P<c>{_CISLO}){_NASOBEK}\s*(?P<m>{_MENA_ZA})(?![\w])", re.IGNORECASE)
_S_MENOU_PRED = re.compile(rf"(?<![\w])(?P<m>{_MENA_PRED})\s*(?P<c>{_CISLO}){_NASOBEK}(?![\w])", re.IGNORECASE)
_DATUM = re.compile(
    r"\b\d{1,2}\.\s?\d{1,2}\.(?:\s?\d{2,4})?|\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}:\d{2}(?::\d{2})?\b|\b\d{4}_\d{2}\b"
)


def cislo(text: str) -> Optional[float]:
    """'1 250 728,40' -> 1250728.4, '12.5' -> 12.5, '1.250.728' -> 1250728."""
    t = text.strip().replace("−", "-").replace(" ", " ").replace(" ", " ")
    if re.fullmatch(r"[-+]?\d{1,3}(?:\.\d{3}){2,}(?:,\d+)?", t):
        t = t.replace(".", "")
    t = t.replace(" ", "").replace(",", ".")
    try:
        return float(t)
    except ValueError:
        return None


def nastaveni(cfg: dict) -> dict:
    c = dict(cfg.get("cisla") or {})
    c.setdefault("prah_czk", 10000)
    c.setdefault("prah_kontext_czk", 100)
    c.setdefault("kurzy_czk", {"CZK": 1})
    c.setdefault("klicova_slova", [])
    c.setdefault("brana", [])
    c.setdefault("nastroje_tabulek", [])
    return c


def brana(cfg: dict) -> set[str]:
    """ID tabulek brány: z pravidel (lokálně) a z proměnné prostředí OCHRANA_BRANA (čárky, středníky, mezery)."""
    ids = {str(i).strip() for i in nastaveni(cfg)["brana"] if str(i).strip()}
    ids |= {i.strip() for i in re.split(r"[,;\s]+", os.environ.get("OCHRANA_BRANA", "")) if i.strip()}
    return ids


def _v_datu(text: str, od: int, do: int, data: list[tuple[int, int]]) -> bool:
    return any(a <= od and do <= b for a, b in data)


def _hodnota_czk(c: str, nasobek: Optional[str], mena: str, kurzy: dict) -> Optional[float]:
    v = cislo(c)
    if v is None:
        return None
    if nasobek:
        v *= _NASOBKY.get(nasobek, _NASOBKY.get(nasobek.lower(), 1))
    return abs(v) * float(kurzy.get(mena, 1))


def najdi_castky(text: str, cfg: dict) -> list[tuple[int, int]]:
    """Úseky s částkami nad prahem. Čísla v datech, procenta a roky se ignorují."""
    n = nastaveni(cfg)
    prah, prah_k, kurzy = float(n["prah_czk"]), float(n["prah_kontext_czk"]), n["kurzy_czk"]
    data = [(m.start(), m.end()) for m in _DATUM.finditer(text)]
    slova = [re.escape(s) for s in n["klicova_slova"] if str(s).strip()]
    kontext_pred = re.compile(rf"(?i)(?:{'|'.join(slova)})[^\n]{{0,40}}$") if slova else None
    useky: list[tuple[int, int]] = []

    def pridej(od: int, do: int) -> None:
        if not _v_datu(text, od, do, data) and all(do <= a or od >= b for a, b in useky):
            useky.append((od, do))

    for vzor in (_S_MENOU_ZA, _S_MENOU_PRED):
        for m in vzor.finditer(text):
            mena = MENY.get(m.group("m").lower().rstrip("."), MENY.get(m.group("m").lower(), "CZK"))
            v = _hodnota_czk(m.group("c"), m.group("nas"), mena, kurzy)
            s_kontextem = bool(kontext_pred and kontext_pred.search(text[max(0, m.start() - 40) : m.start()]))
            if v is not None and v >= (prah_k if s_kontextem else prah):
                pridej(m.start(), m.end())
    if slova:
        kontext = re.compile(
            # Mezi slovem a číslem nesmí být znaky kódu a výrazů (násobení * i znak ×, dělení / i znak ÷, závorky,
            # přiřazení, porovnání), aby se nezablokoval běžný kód a vzorce, které počítají procenta.
            # Věty a tabulky („tržba za prosinec …“, „náklady: …“) projdou.
            rf"(?i)(?:{'|'.join(slova)})[^\d\n*/()\[\]{{}};=<>+|&×÷]{{0,30}}?(?<![\w.,])(?P<c>{_CISLO}){_NASOBEK}(?![\w%]|\s*%|\s*p\.\s?b)"
        )
        for m in kontext.finditer(text):
            c = m.group("c")
            v = _hodnota_czk(c, m.group("nas"), "CZK", kurzy)
            hodnota = cislo(c)
            if v is None or v < prah_k:
                continue
            if hodnota is not None and float(hodnota).is_integer() and 1900 <= hodnota <= 2100 and not m.group("nas"):
                continue  # rok
            pridej(m.start("c"), m.end())
    return sorted(useky)


# ---------------------------------------------------------------- přísný režim pro surové tabulky

_CISLO_V_TABULCE = re.compile(
    rf"(?<![\w.,])(?:(?P<mp>{_MENA_PRED})\s*)?(?P<c>{_CISLO}){_NASOBEK}"
    rf"(?:\s*(?P<m>{_MENA_ZA})|\s*(?P<p>%|p\.\s?b\.?))?(?![\w])",
    re.IGNORECASE,
)


def _strukturalni(m: re.Match) -> bool:
    """Den v měsíci, pořadí a rok bez měny a procent nejsou citlivé a jsou potřeba pro orientaci."""
    if m.group("mp") or m.group("m") or m.group("p") or m.group("nas"):
        return False
    c = m.group("c")
    if not re.fullmatch(r"\d+", c):
        return False
    v = int(c)
    return v <= 31 or 1900 <= v <= 2100


def maskuj_tabulku(text: str, mapa) -> tuple[str, dict[str, int]]:
    """Zamaskuje všechna čísla v buňce nebo textu ze surové tabulky. Vzorce (začínají '=') nechá být:
    jsou to odkazy a struktura, ne hodnoty."""
    if not text or text.lstrip().startswith("=") or not re.search(r"\d", text):
        return text, {}
    data = [(m.start(), m.end()) for m in _DATUM.finditer(text)]
    pocty: dict[str, int] = {}
    ven: list[str] = []
    pozice = 0
    for m in _CISLO_V_TABULCE.finditer(text):
        if _strukturalni(m) or _v_datu(text, m.start(), m.end(), data):
            continue
        typ = "CASTKA" if (m.group("m") or m.group("mp")) else "PROCENTO" if m.group("p") else "CISLO"
        ven.append(text[pozice : m.start()])
        ven.append(mapa.token(typ, m.group(0)))
        pozice = m.end()
        pocty[typ] = pocty.get(typ, 0) + 1
    if not pocty:
        return text, {}
    ven.append(text[pozice:])
    return "".join(ven), pocty
