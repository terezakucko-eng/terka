"""Builds the dashboard dataset (see Metrics in src/lib/metrics.ts) from four source workbooks exported as xlsx.

Pure: it reads the files it is given and returns the dataset. No network and no clock; "now" is the newest
settled day found in the data.

The workbooks are other people's working files. Everything is therefore looked up by its label, and a layout
that does not look as expected raises LayoutError instead of guessing: a refresh that cannot be trusted must
not replace good data. Its message is Czech because the dashboard shows it to the people who use it, and it
names tabs and labels only, never values, because the workflow log is public.

Sources (the keys are used everywhere):
  avengers  daily revenue log, daily plans, visits and orders, monthly targets, months closed in the books,
            channels and ad spend of the month that is still running
  finplan   marketing costs by month with the Brand / Performance / Ostatní label
            and the approved invoices behind them (offered in the plan when costs are assigned to a campaign)
  drivers   budget model: monthly history of every business, also the ones without an e-shop
  data      Power BI export: monthly totals and the channel breakdown of the two biggest markets
"""
from __future__ import annotations

import collections
import datetime as dt
import re

import openpyxl

START = '2025-01'        # the dashboard begins here
SETTLE_DAYS = 2          # a day counts once a snapshot of it is this old; before that invoices are still coming in
DAILY_MONTHS_BACK = 2    # daily rows: the month of the newest settled day and this many months before it
PARTIAL = 0.97           # a Power BI month below this share of the invoiced revenue was not loaded in full
TOLERANCE = 0.005        # two sources agree when they are this close

MARKET = {
    'RS CZ': 'Růžový Slon CZ', 'RS SK': 'Růžový Slon SK', 'SE HU': 'Růžový Slon HU', 'SE RO': 'Růžový Slon RO',
    'SE BG': 'Růžový Slon BG', 'SE HR': 'Růžový Slon HR', 'SE SI': 'Růžový Slon SI', 'KS CZ': 'Kondomshop CZ', 'KS SK': 'Kondomshop SK',
}
BUSINESS = {
    'CZ eshop': 'Růžový Slon CZ', 'SK eshop': 'Růžový Slon SK', 'HU eshop': 'Růžový Slon HU', 'RO': 'Růžový Slon RO', 'HR': 'Růžový Slon HR',
    'SL': 'Růžový Slon SI', 'BG': 'Růžový Slon BG', 'Kondomshop CZ': 'Kondomshop CZ', 'Kondomshop SK': 'Kondomshop SK',
    'Flagranti CZ': 'Flagranti CZ', 'Flagranti SK': 'Flagranti SK', 'B2B': 'B2B', 'Prodejny': 'Prodejny',
}
NO_ESHOP = ('B2B', 'Prodejny')
MAIN = 'Růžový Slon CZ'   # the market every month must have
POWER_BI = (('Data CZ', 'Růžový Slon CZ'), ('Data SK', 'Růžový Slon SK'))
CZ_MONTHS = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec']

TAGS = ('Brand', 'Performance', 'Ostatní')
DOMAIN = {'RS': 'Růžový Slon', 'KS': 'Kondomshop'}
LINE_RULES = [
    (r'ppc google', 'Google Ads'), (r'seznam peněženka', 'Sklik'), (r'heureka|arukereso|compari|smind|ceneje|srovname', 'Srovnávače'),
    (r'^sms', 'SMS'), (r'emailing', 'E-mailing'), (r'affiliate', 'Affiliate'), (r'^tv ', 'TV'), (r'^rádio', 'Rádio'),
    (r'\bkin(o|a|ě|ech)?\b|cinestar', 'Kino'), (r'billboard', 'Billboardy'),
    (r'influ', 'Influenceři'), (r'meta$', 'Meta'), (r'display|bannery', 'Display'), (r'dárky|dary', 'Dárky'), (r'konference, eventy', 'Eventy'),
    (r'ostatní reklama', 'Ostatní reklama'), (r'ppc - ostatní|ostatní mkg', 'Ostatní performance'),
]
OTHER_LINES = {'MKT_Mzdy': 'Mzdy', 'MKT_Externí služby': 'Externí služby', 'MKT_IT': 'IT a licence', 'MKT_TV, rádio, Outdoor': 'Výroba spotů'}

# channels of a month Power BI does not have yet come from the daily sheet, which names a few of them differently
CHANNEL_NAME = {
    'Google organic brand': 'Brand organic', 'Seznam organic brand': 'Brand organic', 'Google organic nonbrand': 'Google organic',
    'Seznam organic nonbrand': 'Seznam organic', 'Ostatní performance (bez sessions)': 'Ostatní performance',
}
CHANNEL_KIND = {'paid': ('Paid', False), 'brand': ('Brand & Direct', True), 'direct': ('Brand & Direct', False), 'nonpaid': ('Organic', False)}
# and its ad spend by channel belongs to these cost lines of the finance plan
SPEND_LINE = [(r'^google ads', 'Google Ads'), (r'^seznam sklik', 'Sklik'), (r'^(heureka|zbozi|srovname|arukereso)', 'Srovnávače'), (r'^affil', 'Affiliate'),
              (r'^sms', 'SMS'), (r'^newsletter', 'E-mailing')]

SOURCE_LABEL = {'avengers': 'Denní přehled trhů', 'finplan': 'Finanční plán marketingu', 'drivers': 'Rozpočtový model', 'data': 'Export z Power BI'}


class LayoutError(Exception):
    """A source does not look the way the extraction expects."""

    def __init__(self, source: str, message: str):
        super().__init__(f'{source}: {message}')
        self.source = source
        self.message = message


# ---------- small helpers ----------

def num(v):
    return float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) else None


def r0(v):
    return None if v is None else int(round(v))


def ym(y, m) -> str:
    return f'{int(y):04d}-{int(m):02d}'


def month_end(m: str) -> dt.date:
    y, mo = int(m[:4]), int(m[5:7])
    return (dt.date(y + (mo == 12), mo % 12 + 1, 1)) - dt.timedelta(days=1)


def shift_month(m: str, by: int) -> str:
    n = int(m[:4]) * 12 + int(m[5:7]) - 1 + by
    return ym(n // 12, n % 12 + 1)


def same_weekday(d: str) -> str:
    """The day a year earlier that falls on the same weekday: 364 days back."""
    return (dt.date.fromisoformat(d) - dt.timedelta(days=364)).isoformat()


def same_date(d: str) -> str:
    """The same date a year earlier; 29 February becomes the 28th."""
    m = ym(int(d[:4]) - 1, int(d[5:7]))
    return f'{m}-{min(int(d[8:10]), month_end(m).day):02d}'


def close(a, b) -> bool:
    return a is not None and b is not None and abs(a - b) <= max(2, TOLERANCE * abs(b))


def text(v) -> str:
    return v.strip() if isinstance(v, str) else ''


def as_date(v):
    if isinstance(v, dt.datetime):
        return v.date()
    if isinstance(v, dt.date):
        return v
    if isinstance(v, (int, float)) and not isinstance(v, bool) and 20000 < v < 80000:   # a spreadsheet serial date
        return dt.date(1899, 12, 30) + dt.timedelta(days=int(v))
    return None


def as_moment(v):
    if isinstance(v, dt.datetime):
        return v
    d = as_date(v)
    return dt.datetime(d.year, d.month, d.day) if d else None


def load(path: str):
    return openpyxl.load_workbook(path, read_only=True, data_only=True)


def grid(book, source: str, tab: str, **kw) -> list[tuple]:
    if tab not in book.sheetnames:
        raise LayoutError(source, f'chybí list „{tab}“')
    return list(book[tab].iter_rows(values_only=True, **kw))


def columns(header, labels, source: str, tab: str) -> dict[str, int]:
    """Position of each wanted column. A label matches a header cell that starts with it."""
    cells = [text(c) for c in header]
    out = {}
    for label in labels:
        hit = [i for i, c in enumerate(cells) if c == label] or [i for i, c in enumerate(cells) if c.startswith(label)]
        if not hit:
            raise LayoutError(source, f'na listu „{tab}“ chybí sloupec „{label}“')
        out[label] = hit[0]
    return out


def month_key(v, source: str, tab: str) -> str:
    d = as_date(v)
    if d:
        return ym(d.year, d.month)
    s = text(v).lower()
    word = s.split(' ')[0] if s else ''
    year = re.search(r'(\d{4})', s)
    if word in CZ_MONTHS and year:
        return ym(year.group(1), CZ_MONTHS.index(word) + 1)
    m = re.match(r'(\d{4})-(\d{2})$', s)
    if m:
        return ym(m.group(1), m.group(2))
    raise LayoutError(source, f'na listu „{tab}“ je měsíc v nečekaném tvaru')


def market_run(header, start: int) -> dict[int, str]:
    """Market codes in the header cells from `start` on, until the first cell that is not one."""
    out = {}
    for i in range(start, len(header)):
        code = text(header[i])
        if code not in MARKET:
            break
        out[i] = MARKET[code]
    return out


# ---------- avengers ----------

def read_closed(book):
    """Months closed in the books: revenue and target per market, and the last month marked final."""
    tab = 'Uzavřené měsíce – data'
    rows = grid(book, 'avengers', tab, max_col=20)
    col = columns(rows[0], ['Měsíc', 'Stav', 'Trh', 'Tržba', 'Target tržby'], 'avengers', tab)
    out, final = {}, ''
    for r in rows[1:]:
        if not r[col['Měsíc']] or text(r[col['Trh']]) not in MARKET:
            continue
        m = month_key(r[col['Měsíc']], 'avengers', tab)
        revenue = num(r[col['Tržba']])
        out[(m, MARKET[text(r[col['Trh']])])] = {'revenue': revenue, 'target': num(r[col['Target tržby']])}
        if revenue is not None and text(r[col['Stav']]).lower().startswith('finální'):
            final = max(final, m)
    if not final:
        raise LayoutError('avengers', f'na listu „{tab}“ není žádný měsíc se stavem „finální“')
    return out, final


def month_tabs(book, title: str) -> dict[str, str]:
    """Tabs named "YYYY_MM <title>". Backup copies carry a prefix and do not match."""
    out = {}
    for name in book.sheetnames:
        m = re.match(r'^(\d{4})_(\d{2}) ' + re.escape(title) + r'$', name)
        if m:
            out[ym(m.group(1), m.group(2))] = name
    return out


def read_overview(book, tab: str):
    """The block the sheet fills in every morning: revenue so far and the target of the month, per market."""
    rows = grid(book, 'avengers', tab, max_row=120, max_col=12)
    for i, r in enumerate(rows):
        if text(r[0]) == 'Trh' and text(r[1]) == 'Tržba MTD':
            col = columns(r, ['Tržba MTD', 'Target tržby'], 'avengers', tab)
            out = {}
            for x in rows[i + 1:]:
                code = text(x[0])
                if code not in MARKET:
                    break
                out[MARKET[code]] = {'revenue': num(x[col['Tržba MTD']]), 'target': num(x[col['Target tržby']])}
            if out:
                return out
    raise LayoutError('avengers', f'na listu „{tab}“ chybí blok se sloupci „Tržba MTD“ a „Target tržby“')


def read_curves(book, tab: str, m: str, need_actuals: bool):
    """Daily plan of revenue per market, and the daily visits and orders where the tab has them."""
    rows = grid(book, 'avengers', tab, max_row=45, max_col=110)
    head_at = next((i for i, r in enumerate(rows[:12]) if text(r[0]) == 'Den'), None)
    if head_at is None:
        raise LayoutError('avengers', f'na listu „{tab}“ chybí řádek záhlaví začínající „Den“')
    head = rows[head_at]
    y, mo = int(m[:4]), int(m[5:7])

    def block(start: int) -> dict[tuple[str, str], float]:
        if text(head[start]) != 'Den':
            raise LayoutError('avengers', f'na listu „{tab}“ nezačíná denní blok sloupcem „Den“')
        markets = market_run(head, start + 1)
        if not markets:
            raise LayoutError('avengers', f'na listu „{tab}“ nemá denní blok sloupce trhů')
        out = {}
        for r in rows[head_at + 1:head_at + 32]:   # one row per day of the month; totals follow below
            day = num(r[start])
            if day is None or day != int(day) or not 1 <= day <= 31:
                continue
            try:
                d = dt.date(y, mo, int(day)).isoformat()
            except ValueError:
                continue
            for i, market in markets.items():
                if num(r[i]) is not None:
                    out[(d, market)] = num(r[i])
        return out

    def titled(prefix: str):
        for r in rows[:head_at]:
            for i, c in enumerate(r):
                if text(c).startswith(prefix):
                    return block(i)
        if need_actuals:
            raise LayoutError('avengers', f'na listu „{tab}“ chybí blok „{prefix}“')
        return {}

    return block(0), titled('SKUTEČNOST NÁVŠTĚV'), titled('SKUTEČNOST OBJEDNÁVEK')


def read_log(book):
    """Newest settled snapshot of every day and market: (revenue, plan of the day)."""
    tab = 'Log DUZP data'
    rows = grid(book, 'avengers', tab, max_col=8)
    col = columns(rows[0], ['Snímek', 'Den', 'Trh', 'Tržba v tu chvíli', 'Plán dne'], 'avengers', tab)
    latest, unread = {}, 0
    for r in rows[1:]:
        if r[col['Snímek']] is None or text(r[col['Trh']]) not in MARKET:
            continue
        taken, day = as_moment(r[col['Snímek']]), as_date(r[col['Den']])
        if taken is None or day is None:
            unread += 1
            continue
        if (taken.date() - day).days < SETTLE_DAYS:
            continue
        key = (day.isoformat(), MARKET[text(r[col['Trh']])])
        if key not in latest or taken >= latest[key][0]:
            latest[key] = (taken, num(r[col['Tržba v tu chvíli']]), num(r[col['Plán dne']]))
    if unread:
        raise LayoutError('avengers', f'na listu „{tab}“ jsou řádky s datem v nečekaném tvaru')
    settled = {k: (v[1], v[2]) for k, v in latest.items()}
    if not any(v[0] is not None for v in settled.values()):
        raise LayoutError('avengers', f'na listu „{tab}“ není žádný den starý aspoň dva dny')
    return settled


def read_last_year(book):
    """Revenue of single days of the year before, as it was invoiced."""
    tab = 'Loni po dnech'
    rows = grid(book, 'avengers', tab, max_col=30)
    head = rows[0]
    col = columns(head, ['Loňské datum', 'Loni skutečnost'], 'avengers', tab)
    first = col['Loni skutečnost']             # the column under this title is the main market, its neighbours carry their codes
    markets = {first: MAIN, **market_run(head, first + 1)}
    if len(markets) < 2:
        raise LayoutError('avengers', f'na listu „{tab}“ chybí za sloupcem „Loni skutečnost“ sloupce trhů')
    out = {}
    for r in rows[1:]:
        d = as_date(r[col['Loňské datum']])
        if d is None:
            continue
        for i, market in markets.items():
            if num(r[i]) is not None:
                out[(d.isoformat(), market)] = num(r[i])
    return out


# ---------- drivers (budget model) ----------

def read_history(book, through: str | None):
    """Monthly history of every business up to the last month the model holds as actuals (later rows are a plan)."""
    if not through:
        for r in grid(book, 'drivers', 'Legend', max_row=60, max_col=6):
            for c in r:
                m = re.search(r'Historie[^=]{0,40}=\s*\d{4}-\d{2}\s*až\s*(\d{4})-(\d{2})', text(c))
                if m:
                    through = ym(m.group(1), m.group(2))
    if not through or not re.match(r'^\d{4}-\d{2}$', through):
        raise LayoutError('drivers', 'na listu „Legend“ chybí věta, do kterého měsíce je historie skutečnost („Historie … = RRRR-MM až RRRR-MM“)')
    rows = grid(book, 'drivers', 'Data', max_col=10)
    col = columns(rows[0], ['Business', 'Year', 'Month', 'Traffic', 'Orders', 'Revenue'], 'drivers', 'Data')
    out = {}
    for r in rows[1:]:
        if not r[0] or num(r[col['Year']]) is None or num(r[col['Month']]) is None:
            continue
        m = ym(r[col['Year']], r[col['Month']])
        if m < START or m > through:
            continue
        business = text(r[col['Business']])
        if business not in BUSINESS:
            raise LayoutError('drivers', 'na listu „Data“ je středisko, které robot nezná')
        market = BUSINESS[business]
        thousands = lambda v: None if num(v) is None else num(v) * 1000   # noqa: E731
        sessions = thousands(r[col['Traffic']])
        out[(m, market)] = {
            'revenue': thousands(r[col['Revenue']]), 'orders': thousands(r[col['Orders']]),
            'sessions': sessions if market not in NO_ESHOP and sessions else None,
        }
    if not out:
        raise LayoutError('drivers', 'na listu „Data“ nejsou žádné řádky historie')
    return out, through


def read_channels_so_far(book, calc_tab: str, inputs_tab: str, m: str):
    """Channels of a month that is still running, as the daily sheet has them: revenue and ad spend so far from its
    calculation tab, measured sessions and orders so far from its inputs tab.

    Returns (the day they count through, {(market, channel of the sheet): {'kind', 'revenue', 'cost', 'sessions', 'orders'}}),
    or (None, {}) while the tab has no day of that month yet.
    """
    rows = grid(book, 'avengers', calc_tab, max_col=20)
    dated = next((r for r in rows[:12] if text(r[0]).startswith('Data k datu')), None)
    if dated is None:
        raise LayoutError('avengers', f'na listu „{calc_tab}“ chybí řádek „Data k datu“')
    through = as_date(dated[1])
    if through is None or ym(through.year, through.month) != m:
        return None, {}

    out, i = {}, 0
    while i < len(rows):
        code = text(rows[i][0])
        if code not in MARKET or 'kanály' not in text(rows[i][1]):
            i += 1
            continue
        head_at = next((j for j in range(i + 1, min(i + 5, len(rows))) if text(rows[j][0]) == 'Kanál'), None)
        if head_at is None:
            raise LayoutError('avengers', f'na listu „{calc_tab}“ chybí u trhu záhlaví začínající „Kanál“')
        blocks, head = [text(c) for c in rows[head_at - 1]], [text(c) for c in rows[head_at]]

        def so_far(block: str) -> int:
            """The column „MTD“ of the block of columns that starts under this title."""
            if block not in blocks or 'MTD' not in head[blocks.index(block):]:
                raise LayoutError('avengers', f'na listu „{calc_tab}“ chybí sloupec „MTD“ v bloku „{block}“')
            return head.index('MTD', blocks.index(block))
        revenue_at, cost_at, kind_at = so_far('TRŽBA'), so_far('PPC SPEND'), columns(rows[head_at], ['typ'], 'avengers', calc_tab)['typ']
        total, i = None, head_at + 1
        while i < len(rows) and total is None:
            name = text(rows[i][0])
            if name.startswith('TOTAL'):
                total = num(rows[i][revenue_at]) or 0
            elif name and not name.startswith('Σ'):
                out[(MARKET[code], name)] = {'kind': text(rows[i][kind_at]), 'revenue': num(rows[i][revenue_at]) or 0, 'cost': num(rows[i][cost_at]) or 0,
                                             'sessions': 0, 'orders': 0}
            i += 1
        mine = sum(x['revenue'] for (market, _), x in out.items() if market == MARKET[code])
        if total is None or abs(mine - total) > max(2, TOLERANCE * abs(total)):
            raise LayoutError('avengers', f'na listu „{calc_tab}“ nesedí u trhu součet kanálů na jeho řádek „TOTAL“')
    if not out:
        raise LayoutError('avengers', f'na listu „{calc_tab}“ nejsou bloky kanálů po trzích')

    rows = grid(book, 'avengers', inputs_tab, max_col=40)
    head_at = next((j for j, r in enumerate(rows[:6]) if text(r[0]) == 'Trh' and text(r[1]) == 'Kanál'), None)
    if head_at is None:
        raise LayoutError('avengers', f'na listu „{inputs_tab}“ chybí záhlaví začínající „Trh“, „Kanál“')
    col = columns(rows[head_at], ['Sessions MTD', 'Objednávky MTD'], 'avengers', inputs_tab)
    for r in rows[head_at + 1:]:
        key = (MARKET.get(text(r[0])), text(r[1]))
        if key in out:
            out[key]['sessions'], out[key]['orders'] = num(r[col['Sessions MTD']]) or 0, num(r[col['Objednávky MTD']]) or 0
    return through.isoformat(), out


# ---------- data (Power BI export) ----------

def read_power_bi(book):
    """Monthly totals and channel rows of the markets that have a channel breakdown, and their consent factors.

    Visits are Power BI's estimate of all visits (column „Estimated“: the measured sessions times the consent
    factor), the same way its orders and sales are estimates. `factors` keeps that factor by month and market,
    so that measured sessions from the other sources can be brought to the same scale.
    """
    totals, channels, factors = {}, collections.defaultdict(list), {}
    for tab, market in POWER_BI:
        rows = grid(book, 'data', tab, max_col=24)
        col = columns(rows[0], ['Rok', 'Měsíc', 'Kanál', 'Sessions', 'Estimated', 'Náklady Ads', 'Skupina', 'Brand', 'Orders est', 'Sales est'], 'data', tab)

        def visits(r):
            estimated = num(r[col['Estimated']])
            return estimated if estimated is not None else num(r[col['Sessions']])
        for r in rows[1:]:
            if not r[0] or num(r[col['Rok']]) is None or num(r[col['Měsíc']]) is None:
                continue
            m = ym(r[col['Rok']], r[col['Měsíc']])
            channel = text(r[col['Kanál']])
            if m < START or not channel:
                continue
            if channel == 'Total':
                totals[(m, market)] = {'revenue': num(r[col['Sales est']]), 'orders': num(r[col['Orders est']]), 'sessions': visits(r)}
                measured, estimated = num(r[col['Sessions']]), num(r[col['Estimated']])
                if measured and estimated:
                    factors[(m, market)] = estimated / measured
                continue
            channels[(m, market)].append({
                'm': m, 'market': market, 'channel': channel, 'group': text(r[col['Skupina']]), 'brand': text(r[col['Brand']]) == 'Ano',
                'sessions': r0(visits(r) or 0), 'orders': r0(num(r[col['Orders est']]) or 0),
                'revenue': r0(num(r[col['Sales est']]) or 0), 'cost': r0(num(r[col['Náklady Ads']]) or 0),
            })
        if not any(k[1] == market for k in totals):
            raise LayoutError('data', f'na listu „{tab}“ chybí řádky „Total“')
    return totals, channels, factors


# ---------- finplan ----------

def line_of(project: str, description: str, tag: str) -> str:
    if tag == 'Ostatní':
        return OTHER_LINES.get(project, 'Ostatní režie')
    p = description.lower()
    for rx, name in LINE_RULES:
        if re.search(rx, p):
            return name
    return 'Ostatní ' + tag.lower()


def cost_market(domain: str, country: str) -> str:
    if domain == 'PR':
        return 'Prodejny'
    if domain not in DOMAIN:
        return ''
    return f'{DOMAIN[domain]} {country}' if country and country != 'X' else DOMAIN[domain]


def cost_tabs(book) -> dict[int, str]:
    """One cost tab per year: the one that has the expected header. Working copies in another layout are skipped."""
    found = collections.defaultdict(list)
    for name in book.sheetnames:
        m = re.match(r'^Náklady_MKT_(\d{4})(?:_(.+))?$', name)
        if m:
            found[int(m.group(1))].append((0 if m.group(2) == 'TERKA' else 1 if m.group(2) is None else 2, name))
    out = {}
    for year, names in found.items():
        for _, name in sorted(names):
            head = next(iter(book[name].iter_rows(min_row=2, max_row=2, max_col=12, values_only=True)), ())
            cells = [text(c) for c in head]
            if len(cells) >= 12 and cells[0] == 'Projekt' and cells[7] == 'Kategorie' and cells[8:12] == [f'YOY {year - 1}', f'FP plán {year}', f'MKT plán {year}', f'Skutečnost {year}']:
                out[year] = name
                break
    return out


def read_costs(book):
    """Cost rows per month, market, label and line; for the year before a tab's own year only what no other tab covers."""
    tabs = cost_tabs(book)
    if not tabs:
        raise LayoutError('finplan', 'chybí list „Náklady_MKT_<rok>“ s očekávaným záhlavím (Projekt … Kategorie, YOY, FP plán, MKT plán, Skutečnost)')
    out = []
    for year in sorted(tabs):
        tab = tabs[year]
        rows = grid(book, 'finplan', tab, max_row=400, max_col=56)
        total_at = next((i for i, r in enumerate(rows) if text(r[0]).startswith('MKT TOTAL')), None)
        if total_at is None:
            raise LayoutError('finplan', f'na listu „{tab}“ chybí řádek „MKT TOTAL“')
        block = lambda r, k: [num(r[8 + mo * 4 + k]) or 0 for mo in range(12)]   # noqa: E731
        sums = collections.defaultdict(lambda: [[0.0] * 12 for _ in range(4)])
        by_tag = {tag: [0.0] * 4 for tag in TAGS}
        for r in rows[3:total_at]:
            tag = text(r[7])
            if tag not in TAGS:
                continue
            key = (cost_market(text(r[1]), text(r[2])), tag, line_of(text(r[0]), text(r[5]), tag))
            for k in range(4):
                values = block(r, k)
                by_tag[tag][k] += sum(values)
                for mo in range(12):
                    sums[key][k][mo] += values[mo]
        if not sums:
            raise LayoutError('finplan', f'na listu „{tab}“ nejsou řádky se štítkem Brand, Performance nebo Ostatní')
        # the sheet's own totals must agree, otherwise a column moved
        own = [sum(block(rows[total_at], k)) for k in range(4)]
        mine = [sum(by_tag[tag][k] for tag in TAGS) for k in range(4)]
        if any(abs(mine[k] - own[k]) > max(2, TOLERANCE * abs(own[k])) for k in range(4)):
            raise LayoutError('finplan', f'na listu „{tab}“ nesedí součet řádků se štítky na řádek „MKT TOTAL“')
        for r in rows[total_at + 1:]:
            if text(r[0]) in TAGS and not text(r[7]):
                theirs = [sum(block(r, k)) for k in range(4)]
                if any(abs(by_tag[text(r[0])][k] - theirs[k]) > max(2, 2 * TOLERANCE * abs(theirs[k])) for k in range(4)):
                    raise LayoutError('finplan', f'na listu „{tab}“ nesedí řádky se štítkem {text(r[0])} na jeho vlastní součet')
        for (market, tag, line), kinds in sorted(sums.items()):
            for mo in range(12):
                before, plan, forecast, actual = (kinds[k][mo] for k in range(4))
                if before and year - 1 not in tabs and ym(year - 1, mo + 1) >= START:
                    out.append({'m': ym(year - 1, mo + 1), 'market': market, 'tag': tag, 'line': line, 'actual': r0(before), 'plan': None, 'forecast': None})
                if plan or forecast or actual:
                    out.append({'m': ym(year, mo + 1), 'market': market, 'tag': tag, 'line': line, 'actual': r0(actual), 'plan': r0(plan), 'forecast': r0(forecast)})
    out.sort(key=lambda c: (c['m'], c['market'], c['tag'], c['line']))
    return out, sorted(tabs)


# ---------- the dataset ----------

INVOICE_TAB = 'Schválené FA'     # the tab's name starts like this; the rest says whose invoices they are
INVOICE_COLUMNS = ('BGT popis', 'Číslo dokladu', 'Firma', 'Popis', 'Plnění', 'BezDPH', 'Měsíc', 'Rok')


def read_invoices(book) -> dict[str, list[list]]:
    """Approved invoices by the year they are booked in, for assigning costs to campaigns in the plan.

    One row: [id, document number, day of supply or '', booked month, budget line, supplier, description, CZK without VAT].
    A document split into several rows keeps one row per part; the id is the document, the booked month and,
    when that is not enough, the order within them. Credit notes and rows without an amount are left out.
    """
    tab = next((n for n in book.sheetnames if n.startswith(INVOICE_TAB)), None)
    if tab is None:
        raise LayoutError('finplan', 'chybí list se schválenými fakturami („Schválené FA…“)')
    rows = grid(book, 'finplan', tab, max_col=16)
    if not rows:
        raise LayoutError('finplan', 'list se schválenými fakturami je prázdný')
    at = columns(rows[0], INVOICE_COLUMNS, 'finplan', f'{INVOICE_TAB}…')
    cell = lambda r, label: r[at[label]] if at[label] < len(r) else None   # noqa: E731
    out, parts = collections.defaultdict(list), collections.Counter()
    for r in rows[1:]:
        year, month, amount = num(cell(r, 'Rok')), num(cell(r, 'Měsíc')), num(cell(r, 'BezDPH'))
        doc = text(cell(r, 'Číslo dokladu'))
        if not doc or year is None or month is None or not 1 <= month <= 12 or amount is None or round(amount) <= 0:
            continue
        m = ym(year, month)
        parts[(doc, m)] += 1
        day = as_date(cell(r, 'Plnění'))
        out[m[:4]].append([f'{doc}~{m[5:]}' + (f'~{parts[(doc, m)]}' if parts[(doc, m)] > 1 else ''), doc, day.isoformat() if day else '', m,
                           text(cell(r, 'BGT popis'))[:80], text(cell(r, 'Firma'))[:80], text(cell(r, 'Popis'))[:140], r0(amount)])
    return dict(out)


def cz_date(d: str) -> str:
    return f'{int(d[8:10])}. {int(d[5:7])}. {d[:4]}'


def cz_month(m: str) -> str:
    return f'{int(m[5:7])}/{m[:4]}'


def build(paths: dict[str, str], names: dict[str, str] | None = None, updated: dict[str, str] | None = None, history_through: str | None = None):
    """Returns (dataset, report, known days). `paths` has one xlsx per source key; `names` and `updated` describe the files for the sources card.

    The known days are everything the daily source says, also outside the months the dashboard shows day by day:
    {(day, market): {'revenue', 'plan', 'sessions', 'orders'}}. Campaign results are counted from them.
    """
    names, updated = names or {}, updated or {}
    notes: list[str] = []

    avengers = load(paths['avengers'])
    closed, closed_through = read_closed(avengers)
    settled = read_log(avengers)
    last_year = read_last_year(avengers)
    as_of = max(d for (d, _), (revenue, _) in settled.items() if revenue is not None)
    complete = lambda m: as_of >= month_end(m).isoformat()   # noqa: E731

    history, history_end = read_history(load(paths['drivers']), history_through)
    history = {k: v for k, v in history.items() if complete(k[0])}
    totals, channel_rows, factors = read_power_bi(load(paths['data']))
    with_factor = collections.defaultdict(list)
    for (m, market) in sorted(factors):
        with_factor[market].append(m)

    def consent(m: str, market: str) -> float:
        """Estimated visits per measured session: of that month, else of the nearest month Power BI has; 1 for a market it does not cover."""
        known = with_factor.get(market)
        if not known:
            return 1
        if (m, market) in factors:
            return factors[(m, market)]
        before = [k for k in known if k < m]
        return factors[(before[-1] if before else known[0], market)]

    # daily tabs: the months shown day by day, and every month after the history (their visits and orders come from here)
    first_daily = shift_month(as_of[:7], -DAILY_MONTHS_BACK)
    overview_tabs, curve_tabs = month_tabs(avengers, 'Přehled trhů'), month_tabs(avengers, 'Křivky targetu')
    plans, visits, orders = {}, {}, {}
    for m, tab in curve_tabs.items():
        if m < first_daily and m <= history_end:
            continue
        p, v, o = read_curves(avengers, tab, m, need_actuals=m > history_end and m >= first_daily)   # older tabs may predate those blocks
        plans.update(p)
        visits.update(v)
        orders.update(o)
    # the daily sheet has measured sessions; they go to Power BI's scale (a running month by the factor of the last month it has)
    visits = {(d, market): None if v is None else v * consent(d[:7], market) for (d, market), v in visits.items()}

    # invoiced revenue and targets by month: closed months, then the months after them from their overview tab
    invoiced = {k: v['revenue'] for k, v in closed.items() if v['revenue'] is not None}
    targets = {k: v['target'] for k, v in closed.items() if v['target'] is not None}
    for m, tab in overview_tabs.items():
        if m <= closed_through:
            continue
        for market, x in read_overview(avengers, tab).items():
            if x['target'] is not None:
                targets[(m, market)] = x['target']
            if complete(m) and x['revenue'] is not None and (m, market) not in invoiced:
                invoiced[(m, market)] = x['revenue']
    # a complete month without its tab: the settled days add up to it
    by_day = collections.defaultdict(dict)
    for (d, market), (revenue, _) in settled.items():
        if revenue is not None:
            by_day[(d[:7], market)][d] = revenue
    for (m, market), days in by_day.items():
        if m > closed_through and complete(m) and (m, market) not in invoiced and len(days) == month_end(m).day:
            invoiced[(m, market)] = sum(days.values())

    months: dict[tuple[str, str], dict] = {}

    def month(m: str, market: str) -> dict:
        return months.setdefault((m, market), {'m': m, 'market': market, 'revenue': None, 'orders': None, 'sessions': None, 'target': None, 'goods': False})

    # 1) the budget model: every business; its revenue is goods only, so anything better replaces it below
    for (m, market), x in history.items():
        row = month(m, market)
        sessions = None if x['sessions'] is None else x['sessions'] * consent(m, market)   # measured there too
        row['revenue'], row['orders'], row['sessions'], row['goods'] = r0(x['revenue']), r0(x['orders']), r0(sessions), True

    # 2) Power BI totals of the markets with channels; a month that is still running or not loaded in full is left out
    channels, power_bi_months, dropped = [], set(), set()
    for (m, market), x in sorted(totals.items()):
        if not complete(m):
            continue
        if x['revenue'] is None or ((m, market) in invoiced and x['revenue'] < PARTIAL * invoiced[(m, market)]):
            dropped.add(m)
            continue
        row = month(m, market)
        row['revenue'], row['orders'], row['sessions'], row['goods'] = r0(x['revenue']), r0(x['orders']), r0(x['sessions']), False
        channels.extend(channel_rows.get((m, market), []))
        power_bi_months.add(m)
    if dropped:
        notes.append(f'Power BI export: {len(dropped)} month(s) left out as not loaded in full ({", ".join(sorted(dropped))})')

    # 2b) channels of the months after Power BI's last one, so far: the daily sheet has them for every market
    known_channels = {c['channel']: (c['group'], c['brand']) for c in channels}
    calc_tabs, input_tabs = month_tabs(avengers, 'Kanály výpočet'), month_tabs(avengers, 'Kanály vstupy')
    running_through, spend = '', collections.defaultdict(float)
    for m in sorted(calc_tabs):
        if m <= max(power_bi_months, default='') or m > as_of[:7] or m not in input_tabs:
            continue
        through, so_far = read_channels_so_far(avengers, calc_tabs[m], input_tabs[m], m)
        if through is None:
            continue
        merged = {}
        for (market, name), x in so_far.items():
            channel = CHANNEL_NAME.get(name, name)
            group, brand = known_channels.get(channel) or CHANNEL_KIND.get(x['kind'], ('Other', False))
            row = merged.setdefault((market, channel), {'m': m, 'market': market, 'channel': channel, 'group': group, 'brand': brand,
                                                        'sessions': 0, 'orders': 0, 'revenue': 0, 'cost': 0})
            row['sessions'] += x['sessions'] * consent(m, market)   # measured there
            for field in ('orders', 'revenue', 'cost'):
                row[field] += x[field]
            if x['cost'] > 0:
                line = next((label for rx, label in SPEND_LINE if re.search(rx, name.lower())), 'Ostatní performance')
                spend[(m, market, line)] += x['cost']
        for row in merged.values():
            row.update({field: r0(row[field]) for field in ('sessions', 'orders', 'revenue', 'cost')})
            if any(row[field] for field in ('sessions', 'orders', 'revenue', 'cost')):
                channels.append(row)
        running_through = max(running_through, through)

    # 3) invoiced revenue fills what is missing and replaces goods-only numbers
    mismatches = 0
    for (m, market), revenue in invoiced.items():
        if m < START:
            continue
        row = month(m, market)
        if row['revenue'] is None or row['goods']:
            row['revenue'], row['goods'] = r0(revenue), False
        elif not close(row['revenue'], revenue):
            mismatches += 1
    for (m, market), target in targets.items():
        if m >= START:
            month(m, market)['target'] = r0(target)

    # 4) visits and orders of complete months that no monthly source has: the daily numbers add up to them
    for key, row in months.items():
        m, market = key
        if row['revenue'] is None or not complete(m):
            continue
        for field, daily in (('sessions', visits), ('orders', orders)):
            if row[field] is None:
                values = [v for (d, mk), v in daily.items() if mk == market and d[:7] == m]
                if len(values) == month_end(m).day:
                    row[field] = r0(sum(values)) or None

    # 5) last year's days add up to months too; they replace goods-only revenue and fill gaps
    year_ago = collections.defaultdict(dict)
    for (d, market), value in last_year.items():
        year_ago[(d[:7], market)][d] = value
    for (m, market), days in year_ago.items():
        if m < START or not complete(m) or len(days) != month_end(m).day:
            continue
        row = month(m, market)
        if row['goods'] or row['revenue'] is None:
            row['revenue'], row['goods'] = r0(sum(days.values())), False
        elif not close(row['revenue'], sum(days.values())):
            mismatches += 1

    month_rows = sorted(months.values(), key=lambda r: (r['m'], r['market']))
    with_main = sorted(r['m'] for r in month_rows if r['market'] == MAIN and r['revenue'] is not None)
    if not with_main:
        raise LayoutError('avengers', 'chybí tržby hlavního trhu')
    last_month = with_main[-1]

    def earlier(d: str, market: str):
        """Revenue of a day of the year before: as it was invoiced, else from the log."""
        value = last_year.get((d, market))
        return value if value is not None else settled.get((d, market), (None, None))[0]

    # daily rows: months the log covers from their first day
    covered = {m for (m, _), days in by_day.items() if f'{m}-01' in days}
    daily_months = {m for m in covered if m >= first_daily} | {as_of[:7]}
    days = []
    for key in sorted(set(plans) | set(settled)):
        d, market = key
        if d[:7] not in daily_months:
            continue
        revenue, logged_plan = settled.get(key, (None, None))
        plan = plans.get(key, logged_plan)
        s, o = (visits.get(key), orders.get(key)) if revenue is not None else (None, None)   # like the revenue: settled days only
        days.append({'d': d, 'market': market, 'revenue': r0(revenue), 'plan': r0(plan), 'lastYear': r0(earlier(same_weekday(d), market)),
                     'lastYearDate': r0(earlier(same_date(d), market)), 'sessions': r0(s), 'orders': r0(o)})

    # every day the daily source knows: invoiced revenue from the sheet of last year's days, after it from the log
    known = {}
    for key in set(settled) | set(last_year) | set(plans):
        revenue, logged_plan = settled.get(key, (None, None))
        counted = revenue is not None                                                              # visits and orders: settled days only
        known[key] = {'revenue': last_year.get(key, revenue), 'plan': plans.get(key, logged_plan),
                      'sessions': visits.get(key) if counted else None, 'orders': orders.get(key) if counted else None}

    finplan = load(paths['finplan'])
    costs, cost_years = read_costs(finplan)
    try:                                                       # the dashboard does not depend on the invoices
        invoices = read_invoices(finplan)
    except LayoutError as e:
        invoices = None
        notes.append(f'the invoices were not read ({e.message})')
    # ad spend so far of the months read from the daily sheet, next to what the finance plan has booked for them
    booked = {}
    for c in costs:
        if c['tag'] != 'Ostatní' and (c['tag'] == 'Performance' or (c['m'], c['market'], c['line']) not in booked):
            booked[(c['m'], c['market'], c['line'])] = c
    for (m, market, line), value in sorted(spend.items()):
        row = booked.get((m, market, line))
        if row is None:
            row = {'m': m, 'market': market, 'tag': 'Performance', 'line': line, 'actual': 0, 'plan': 0, 'forecast': 0}
            costs.append(row)
        row['spend'] = r0(value)
    costs.sort(key=lambda c: (c['m'], c['market'], c['tag'], c['line']))

    def source(key: str, what: str, rng: str) -> dict:
        out = {'name': names.get(key) or SOURCE_LABEL[key], 'what': what, 'range': rng}
        if updated.get(key):
            out['updated'] = updated[key]
        return out

    pbi = sorted(power_bi_months)
    daily_from = min(d['d'] for d in days)
    dataset = {
        'asOf': as_of, 'closedThrough': closed_through, 'lastMonth': last_month, 'runningThrough': running_through,
        'months': month_rows, 'channels': channels, 'costs': costs, 'days': days, 'invoices': invoices,
        'sources': [
            source('data', 'Power BI: tržby bez DPH, fakturované objednávky a návštěvy (odhad všech návštěv) po měsících pro Růžový Slon CZ a SK, rozpad na kanály',
                   f'{cz_month(pbi[0])}–{cz_month(pbi[-1])}' if pbi else 'bez dat'),
            source('drivers', 'Měsíční historie tržeb, objednávek a návštěv všech trhů včetně Flagranti, prodejen a B2B',
                   f'{cz_month(START)}–{cz_month(history_end)}'),
            source('finplan', 'Marketingové náklady se štítkem Brand / Performance / Ostatní: skutečnost (schválené faktury), plán a rok předtím',
                   f'{cz_month(max(START, ym(cost_years[0] - 1, 1)))}–{cz_month(ym(cost_years[-1], 12))}'),
            source('avengers', 'Denní tržby, plán dne, návštěvy a objednávky; měsíční plán tržeb a měsíce uzavřené v účetnictví; kanály a útrata v reklamních systémech za měsíc, který ještě běží',
                   f'{cz_date(daily_from)}–{cz_date(as_of)}'),
        ],
    }
    report = {
        'notes': notes,
        'asOf': as_of, 'closedThrough': closed_through, 'lastMonth': last_month, 'historyThrough': history_end,
        'rows': {k: len(dataset[k]) for k in ('months', 'channels', 'costs', 'days')},
        'dailyMonths': sorted(daily_months), 'costYears': cost_years, 'powerBiThrough': pbi[-1] if pbi else '',
        'sourceMismatches': mismatches, 'runningThrough': running_through,
    }
    return dataset, report, known
