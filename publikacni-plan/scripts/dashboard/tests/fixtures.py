"""Synthetic workbooks in the layout the extraction reads. Every number is made up by the formulas below."""
from __future__ import annotations

import datetime as dt
import os

import openpyxl
from openpyxl.utils import column_index_from_string as at

CODES = ['RS CZ', 'RS SK', 'SE HU', 'SE RO', 'SE BG', 'SE HR', 'SE SI', 'KS CZ', 'KS SK']
CZ_MONTHS = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec']
ESHOP = {'CZ eshop': 'RS CZ', 'SK eshop': 'RS SK', 'HU eshop': 'SE HU', 'RO': 'SE RO', 'HR': 'SE HR', 'SL': 'SE SI', 'BG': 'SE BG', 'Kondomshop CZ': 'KS CZ', 'Kondomshop SK': 'KS SK'}
OTHERS = ['Flagranti CZ', 'Flagranti SK', 'B2B', 'Prodejny']
CHANNELS = [('Google Ads', 'Paid', 'Ne', 0.5, 0.1), ('Brand search', 'Paid', 'Ano', 0.3, 0.02), ('Direct', 'Direct', 'Ne', 0.2, 0)]
# the daily sheet's own channels: name, kind, share of revenue, visits and orders, ad spend as a share of the market's revenue
SHEET_CHANNELS = [('Google ads sea', 'paid', 0.4, 0.1), ('Google organic brand', 'brand', 0.2, 0), ('Seznam organic brand', 'brand', 0.1, 0),
                  ('Direct', 'direct', 0.3, 0), ('Ostatní performance (bez sessions)', 'paid', 0, 0.01), ('Arukereso', 'nonpaid', 0, 0)]
LOG_FROM = dt.date(2026, 10, 30)      # the first morning the sheet took a snapshot
LAST_YEAR = (dt.date(2025, 7, 1), dt.date(2026, 1, 31))


def month_days(m: str) -> list[dt.date]:
    y, mo = int(m[:4]), int(m[5:7])
    d, out = dt.date(y, mo, 1), []
    while d.month == mo:
        out.append(d)
        d += dt.timedelta(days=1)
    return out


def months(first: str, last: str) -> list[str]:
    out, n = [], int(first[:4]) * 12 + int(first[5:7]) - 1
    while f'{n // 12:04d}-{n % 12 + 1:02d}' <= last:
        out.append(f'{n // 12:04d}-{n % 12 + 1:02d}')
        n += 1
    return out


def dates(first: dt.date, last: dt.date):
    d = first
    while d <= last:
        yield d
        d += dt.timedelta(days=1)


def day_revenue(code: str, d: dt.date) -> int:
    return 1000 + 100 * CODES.index(code) + d.day


def day_plan(code: str, d: dt.date) -> int:
    return 1100 + 100 * CODES.index(code)


def day_visits(code: str, d: dt.date) -> int:
    return 200 + 10 * CODES.index(code) + d.day


def day_orders(code: str, d: dt.date) -> int:
    return 20 + CODES.index(code)


def last_year_revenue(code: str, d: dt.date) -> int:
    """Revenue of day `d` (a day of the year before) as it was invoiced."""
    return 900 + 100 * CODES.index(code) + d.day


def month_revenue(code: str, m: str) -> int:
    return sum(day_revenue(code, d) for d in month_days(m))


def month_visits(code: str, m: str) -> int:
    return sum(day_visits(code, d) for d in month_days(m))


# Power BI's estimate of all visits: the measured sessions times a consent factor, for the markets it covers
CONSENT = {'RS CZ': 2, 'RS SK': 3}


def estimated(code: str, visits):
    return visits * CONSENT.get(code, 1)


def day_visits_estimated(code: str, d: dt.date) -> int:
    return estimated(code, day_visits(code, d))


def month_orders(code: str, m: str) -> int:
    return sum(day_orders(code, d) for d in month_days(m))


def month_target(code: str, m: str) -> int:
    return month_revenue(code, m) + 5000


def cost(row: int, mo: int, kind: int) -> int:
    """kind: 0 year before, 1 finance plan, 2 marketing plan, 3 actual."""
    return (100, 200, 210, 190)[kind] + 10 * row + mo


def put(ws, row: int, values, start: int = 1) -> None:
    for i, v in enumerate(values):
        if v is not None:
            ws.cell(row, start + i, v)


def moment(d: dt.date, hour: int = 0) -> dt.datetime:
    return dt.datetime(d.year, d.month, d.day, hour)


# ---------- avengers ----------

def _overview(ws, m: str, today: dt.date, target=month_target) -> None:
    put(ws, 10, ['Trh', 'Runrate', 'Target', 'Rozdíl', 'Plnění'])
    put(ws, 11, ['RS CZ', 1, 2, 3, 4])
    put(ws, 23, ['Trh', 'MTD', 'Target MTD', 'Rozdíl', 'Plnění'])
    put(ws, 24, ['RS CZ', 5, 6, 7, 8])
    put(ws, 41, ['PODKLADY', 'dotahují se automaticky každé ráno, nepřepisovat'])
    put(ws, 42, ['Trh', 'Tržba MTD', 'Spend Google Ads MTD', 'GM1 MTD', 'Target tržby (měsíc)', 'Target spend celkem (měsíc)', 'Target GM1', 'Target spend Google Ads (měsíc)'])
    for i, code in enumerate(CODES):
        so_far = sum(day_revenue(code, d) for d in month_days(m) if d < today)
        put(ws, 43 + i, [code, float(so_far), 1.0, 1.0, float(target(code, m)), 1, 1.0, 1.0])
    put(ws, 43 + len(CODES), ['TOTAL', 1.0, 1.0, 1.0, 1.0])


def _curves(ws, m: str, today: dt.date, actuals: bool) -> None:
    put(ws, 3, [None, *CODES, 'TOTAL', None, 'SKUTEČNOST (Ʃ Sales) — denně, z BI'])
    put(ws, 4, ['Faktor runrate', *[1.0] * len(CODES)])
    put(ws, 5, ['Den', *CODES, 'TOTAL', None, 'Den', *CODES])
    days = month_days(m)
    for d in days:
        put(ws, 5 + d.day, [float(d.day), *[float(day_plan(code, d)) for code in CODES], 1.0])
    put(ws, 37, ['MTD', *[1.0] * len(CODES)])
    if not actuals:
        return
    for title, start, value in (('SKUTEČNOST NÁVŠTĚV — denně (BI Σ Web sessions)', at('BK'), day_visits), ('SKUTEČNOST OBJEDNÁVEK — denně (BI # Invoiced orders)', at('BW'), day_orders)):
        put(ws, 3, [title], start)
        put(ws, 5, ['Den', *CODES, 'TOTAL'], start)
        for d in days:
            put(ws, 5 + d.day, [d.day, *[float(value(code, d)) if d < today else None for code in CODES]], start)
        put(ws, 37, ['MTD', *[1.0] * len(CODES)], start)


def so_far(code: str, m: str, through, value) -> float:
    """What the days of the month add up to through that day."""
    return float(sum(value(code, d) for d in month_days(m) if through and d <= through))


def _channel_tabs(calc, inputs, m: str, through, total_off: float = 0.0, rename: dict | None = None) -> None:
    """The two channel tabs of a month: results so far by market and channel, and the inputs with sessions and orders."""
    rename = rename or {}
    put(calc, 1, ['Marketing P&L po kanálech'])
    put(calc, 5, ['Data k datu:', moment(through) if through else None, 'Den:', through.day if through else None])
    put(calc, 7, ['SOUHRN — TOTAL za trh', 'Plán tržby', 'Runrate tržby'])
    for i, code in enumerate(CODES):
        put(calc, 8 + i, [code, 1.0, 1.0])
    put(inputs, 1, ['VSTUPY'])
    put(inputs, 2, ['Trh', 'Kanál', 'typ', 'Podíl MTD'])
    put(inputs, 2, [rename.get(h, h) for h in ('Sessions MTD (měřené = GA Sessions est × poměr)', 'Objednávky MTD (GA Orders est)', 'Target sessions – měsíc')], 22)
    line, at_input = 19, 3
    for code in CODES:
        revenue, visits, orders = (so_far(code, m, through, value) for value in (day_revenue, day_visits, day_orders))
        put(calc, line, [code, '— kanály'])
        put(calc, line + 1, [None, None, 'TRŽBA', None, None, None, None, 'PPC SPEND', None, None, None, None, None, 'MARKETING PROFIT 1'])
        put(calc, line + 2, ['Kanál', 'typ', 'Plnění', 'Plán', 'Runrate', 'Rozdíl vs plán', 'MTD', 'Plnění', 'Plán', 'Runrate', 'Zbývá kreditu', 'MTD', 'zdroj', 'Plnění', 'Plán', 'Runrate'])
        line += 3
        for name, kind, share, spend in SHEET_CHANNELS:
            put(calc, line, [name, kind, 1.0, 1.0, 1.0, 1.0, revenue * share, 1.0, 1.0, 1.0, 1.0, revenue * spend, 'Google Ads'])
            put(inputs, at_input, [code, name, kind, share])
            put(inputs, at_input, [visits * share, orders * share, 1.0], 22)
            line, at_input = line + 1, at_input + 1
        put(calc, line, ['Σ Placené nonbrand', None, 1.0, 1.0, 1.0, 1.0, revenue * 0.4, 1.0, 1.0, 1.0, 1.0, revenue * 0.11])
        put(calc, line + 1, [f'TOTAL {code}', None, 1.0, 1.0, 1.0, 1.0, revenue + (total_off if code == CODES[0] else 0), 1.0, 1.0, 1.0, 1.0, revenue * 0.11])
        line, at_input = line + 2, at_input + 7


def avengers(path: str, today: dt.date, closed_through: str = '2026-10', rename: dict | None = None, drop_tabs: tuple = (), plain_curves: tuple = ('2026-10',),
             channel_total_off: float = 0.0) -> None:
    """`today` is the morning of the last snapshot; the month tabs go from 2026_10 to its month.
    `plain_curves`: months whose daily tab is in the older layout, without visits and orders."""
    rename = rename or {}
    wb = openpyxl.Workbook()
    wb.remove(wb.active)

    ws = wb.create_sheet('Uzavřené měsíce – data')
    head = ['Měsíc', 'Stav', 'Trh', 'Tržba', 'Target tržby', 'Plnění tržby', 'PPC spend', 'Target spend', 'Plnění spendu', 'GM1', 'Target GM1',
            'Marketing profit 1', 'Plán MP1', 'Rozdíl MP1', 'PNO', 'Target PNO', 'Zapsáno']
    ws.append([rename.get(h, h) for h in head])
    for m in months('2026-01', closed_through):
        mo = int(m[5:7])
        label = dt.datetime(2026, mo, 1) if mo == 9 else f'{CZ_MONTHS[mo - 1]} {m[:4]}'   # one month is a real date in the sheet too
        for code in CODES:
            ws.append([label, 'finální (BI) · target spend: FP plán', code, float(month_revenue(code, m)), float(month_target(code, m))])
        ws.append([label, 'finální', 'TOTAL', 1.0, 1.0])

    this_month = today.strftime('%Y-%m')
    backup = wb.create_sheet(f'ZÁLOHA {this_month.replace("-", "_")} Přehled trhů (st')
    _overview(backup, this_month, today, target=lambda code, m: 1)
    for m in months('2026-10', this_month):
        name = m.replace('-', '_')
        if m > '2026-10':
            _overview(wb.create_sheet(f'{name} Přehled trhů'), m, today)
        _curves(wb.create_sheet(f'{name} Křivky targetu'), m, today, actuals=m not in plain_curves)
    settled = today - dt.timedelta(days=2)
    wb.create_sheet(f'ZÁLOHA {this_month.replace("-", "_")} Kanály vstupy (s')
    for m in months('2026-11', this_month):
        name, days = m.replace('-', '_'), month_days(m)
        through = None if settled < days[0] else min(settled, days[-1])
        _channel_tabs(wb.create_sheet(f'{name} Kanály výpočet'), wb.create_sheet(f'{name} Kanály vstupy'), m, through, channel_total_off, rename)

    ws = wb.create_sheet('Log DUZP data')
    ws.append(['Snímek (kdy staženo)', 'Den', 'Trh', 'Tržba v tu chvíli', 'Plán dne', 'Stáří (dny)'])
    for taken in dates(LOG_FROM, today):
        for age in range(8, 0, -1):
            d = taken - dt.timedelta(days=age)
            for code in CODES:
                seen = day_revenue(code, d) if age >= 2 else day_revenue(code, d) / 2   # a day-old day is still half invoiced
                ws.append([moment(taken, 6), moment(d), code, float(seen), float(day_plan(code, d)), age])

    ws = wb.create_sheet('Loni po dnech')
    order = ['RS SK', 'SE HU', 'KS CZ', 'KS SK', 'SE RO', 'SE BG', 'SE HR', 'SE SI']
    ws.append(['Datum letos', 'Loňské datum', 'RS CZ', 'RS SK', 'SE HU', 'KS CZ', 'KS SK', None, 'Loňské tržby po dnech (DUZP)', 'Loni skutečnost bez úprav (RS CZ)', *order])
    for d in dates(*LAST_YEAR):
        ws.append([moment(d + dt.timedelta(days=364)), moment(d), 1.0, 1.0, 1.0, 1.0, 1.0, None, None,
                   float(last_year_revenue('RS CZ', d)), *[float(last_year_revenue(code, d)) for code in order]])

    for name in drop_tabs:
        wb.remove(wb[name])
    wb.save(path)


# ---------- drivers ----------

def history(business: str, m: str):
    """(traffic, orders, revenue) of the budget model, in thousands."""
    mo = int(m[5:7])
    if business in ESHOP:
        code = ESHOP[business]
        return month_visits(code, m) / 1000, month_orders(code, m) / 1000, 0.9 * month_revenue(code, m) / 1000   # goods only: a bit less than invoiced
    if business.startswith('Flagranti'):
        return (0.0, 0.0, 50.0 + mo) if m >= '2026-04' else (0.0, 0.0, 0.0)
    return (None, 0.0, 80.0) if business == 'B2B' else (0.0, 2.0, 300.0)


def drivers(path: str, legend: bool = True) -> None:
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = 'Data'
    ws.append(['Skupina', 'Business', 'Year', 'Month', 'Traffic', 'Orders', 'Revenue', 'GP'])
    for business in [*ESHOP, *OTHERS]:
        for m in months('2024-01', '2026-12'):
            traffic, orders, revenue = history(business, m)
            ws.append(['Skupina', business, float(m[:4]), float(m[5:7]), traffic, orders, revenue, 1.0])
    ws = wb.create_sheet('Legend')
    ws.append(['LEGEND & METHODOLOGY'])
    ws.append([])
    ws.append(['Model methodology'])
    ws.append(['Zdroj dat', 'Sloupce Skupina/Business/Year/Month. ' + ('Historie (hardcoded, černě) = 2024-01 až 2026-10. ' if legend else '') + 'Od 2026-11 dál je vše plán.'])
    wb.save(path)


# ---------- data (Power BI) ----------

def power_bi(path: str, through: str = '2026-11', partial: str = '') -> None:
    """`partial`: a month loaded only halfway."""
    wb = openpyxl.Workbook()
    wb.remove(wb.active)
    for tab, code, allocated in (('Data CZ', 'RS CZ', 'Sales allocated (Kč)'), ('Data SK', 'RS SK', 'Order value allocated (Kč)')):
        ws = wb.create_sheet(tab)
        ws.append(['Rok', 'Měsíc', 'Eshop', 'Kanál', 'Sessions', 'Estimated', 'Transakce', 'Tržby GA (Kč)', allocated, 'Náklady Ads (Kč)', 'Typ', 'Zdroj',
                   'Skupina', 'Podskupina', 'Brand', 'Orders est', 'Sales est (Kč)', 'GP est incl services (Kč)', 'GP est products (Kč)'])
        for m in months('2024-11', through):
            k = 0.5 if m == partial else 1
            revenue, visits, orders = k * month_revenue(code, m), k * month_visits(code, m), k * month_orders(code, m)
            for name, group, brand, share, cost_share in CHANNELS:
                ws.append([float(m[:4]), float(m[5:7]), code, f' {name}', visits * share, estimated(code, visits * share), None, None, None, revenue * cost_share, None, None,
                           group, None, brand, orders * share, revenue * share, None, None])
            ws.append([float(m[:4]), float(m[5:7]), code, 'Total', float(visits), float(estimated(code, visits)), None, None, None, None, None, None, None, None, None, float(orders), float(revenue), None, None])
    wb.save(path)


# ---------- finplan ----------

COST_ROWS = [
    ('MKT_Performance', 'RS', 'CZ', 'PPC Google Ads', 'Performance'),
    ('MKT_Performance', 'RS', 'SK', 'PPC Google Ads', 'Performance'),
    ('MKT_TV, rádio, Outdoor', 'RS', 'X', 'TV kampaň', 'Brand'),
    ('MKT_IT', 'RS, KS', 'X', 'Licence nástrojů', 'Ostatní'),
    ('MKT_Performance', 'KS', 'CZ', 'Heureka', 'Performance'),
]


def _cost_tab(ws, year: int, rows, extra_after_total=(), total_off: float = 0.0, actual_months: int = 11) -> None:
    put(ws, 1, [1.0])
    put(ws, 2, ['Projekt', 'Doména', 'Země', 'Číslo střediska', 'Účet', 'Popis', 'MKT profit', 'Kategorie'])
    for mo in range(12):
        put(ws, 1, [CZ_MONTHS[mo].capitalize()], 9 + mo * 4)
        put(ws, 2, [f'YOY {year - 1}', f'FP plán {year}', f'MKT plán {year}', f'Skutečnost {year}'], 9 + mo * 4)

    def values(i: int):
        return [cost(i, mo + 1, kind) if kind < 3 or mo < actual_months else None for mo in range(12) for kind in range(4)]

    line, totals, by_tag = 4, [0.0] * 48, {}
    for i, (project, domain, country, description, tag) in enumerate(rows):
        put(ws, line, [project, domain, country, 100.0 + i, '518', description, 'MKT_profit_1', tag, *values(i)])
        for j, v in enumerate(values(i)):
            totals[j] += v or 0
            by_tag.setdefault(tag, [0.0] * 48)[j] += v or 0
        line += 1
    put(ws, line, [None, None, None, None, None, 'Σ 518 – součet účtu', '', '', *totals])     # a subtotal row: no label, must not count twice
    put(ws, line + 2, ['MKT TOTAL', None, None, None, None, '(Σ všech sekcí)', None, None, *[t + total_off for t in totals]])
    line += 4
    for project, description, tag in extra_after_total:                                        # projects outside the marketing total
        put(ws, line, [project, 'RS', 'CZ', 1.0, '518', description, None, tag, *[1000.0] * 48])
        line += 1
    for tag, sums in by_tag.items():
        put(ws, line + 1, [tag, None, None, None, None, None, None, None, *sums])
        line += 1


INVOICE_HEAD = ['BGT ID', 'BGT popis', 'Číslo dokladu', 'Firma', 'Zaúčtováno', 'Popis', 'Plnění', 'Splatnost', 'BezDPH', 'Celkem', 'Měsíc', 'Rok']
INVOICES = [
    (518301.0, 'TV', 'FP-1001/2026', 'Televize Vzor', 'Spoty listopad', dt.datetime(2026, 11, 30), 400000.4, 11.0, 2026.0),
    (518503.0, 'Billboardy', 'FP-1002/2026', 'Plochy Vzor', 'Billboardy Vánoce', dt.datetime(2026, 11, 20), 60000.0, 11.0, 2026.0),
    (518332.0, 'Náklady na výrobu TV spotů', 'FP-1002/2026', 'Plochy Vzor', 'Tisk plakátů', dt.datetime(2026, 11, 20), 9000.0, 11.0, 2026.0),
    (518777.0, 'Ostatní IT - licence', 'FP-0900/2026', 'Nástroje Vzor', 'Roční licence', None, 1000.0, 11.0, 2026.0),       # a yearly invoice booked month by month
    (518777.0, 'Ostatní IT - licence', 'FP-0900/2026', 'Nástroje Vzor', 'Roční licence', None, 1000.0, 12.0, 2026.0),
    (518411.0, 'Emailing', 'FP-1003/2026', 'Rozesílka Vzor', 'Dobropis', dt.datetime(2026, 11, 5), -500.0, 11.0, 2026.0),    # a credit note
    (518411.0, 'Emailing', 'FP-1004/2026', 'Rozesílka Vzor', 'Bez částky', dt.datetime(2026, 11, 6), None, 11.0, 2026.0),
    (518401.0, 'PPC Google - CZ', 'FP-0100/2025', 'Reklama Vzor', 'Kredit prosinec', dt.datetime(2025, 12, 31), 250000.0, 12.0, 2025.0),
    (518401.0, 'PPC Google - CZ', 'FP-0050/2024', 'Reklama Vzor', 'Starý rok', dt.datetime(2024, 5, 31), 100.0, 5.0, 2024.0),
    (None, 'Poznámka pod čarou', None, None, None, None, None, None, '2026-27'),
]


def _invoice_tab(ws, head) -> None:
    ws.append(head)
    for account, line, doc, supplier, what, supplied, amount, month, year in INVOICES:
        ws.append([account, line, doc, supplier, None, what, supplied, supplied, amount, None if amount is None else amount * 1.21, month, year])


def finplan(path: str, total_off: float = 0.0, with_next_year: bool = True, invoice_head=INVOICE_HEAD) -> None:
    wb = openpyxl.Workbook()
    wb.remove(wb.active)
    _cost_tab(wb.create_sheet('Náklady_MKT_2026_TERKA'), 2026, COST_ROWS, total_off=total_off)
    flat = wb.create_sheet('Náklady_MKT_2026_TEREZA')                                           # a working copy in another layout
    flat.append(['Projekt', 'Země', 'Účet', 'Popis', None, 'YOY_2025_01', 'FP_PLAN_2026_01'])
    flat.append(['MKT_Dárky', 'CZ', 1.0, 'Dárky', 'Brand', 5.0, 6.0])
    if with_next_year:
        rows = [*COST_ROWS, ('MKT_Prodejny', 'PR', 'CZ', 'Billboard u prodejny', 'Brand')]
        _cost_tab(wb.create_sheet('Náklady_MKT_2027'), 2027, rows, extra_after_total=[('PROJ_Retence', 'Retence – analýza', 'Ostatní')], actual_months=0)
    if invoice_head:
        _invoice_tab(wb.create_sheet('Schválené FA_VZOR'), invoice_head)
    wb.save(path)


def make(folder: str, today: dt.date = dt.date(2026, 12, 3), **options) -> dict[str, str]:
    """Writes the four workbooks and returns their paths by source key."""
    paths = {key: os.path.join(folder, f'{key}.xlsx') for key in ('avengers', 'finplan', 'drivers', 'data')}
    avengers(paths['avengers'], today, **{k: options[k] for k in ('closed_through', 'rename', 'drop_tabs', 'plain_curves', 'channel_total_off') if k in options})
    finplan(paths['finplan'], **{k: options[k] for k in ('total_off', 'with_next_year', 'invoice_head') if k in options})
    drivers(paths['drivers'], **{k: options[k] for k in ('legend',) if k in options})
    power_bi(paths['data'], **{k: options[k] for k in ('through', 'partial') if k in options})
    return paths
