"""What the daily numbers say about the campaigns of the plan.

Pure. A campaign gets the invoiced revenue, orders and visits of its markets over its days, the revenue plan
of those days and the revenue of the same weekdays a year earlier. That is the whole e-shop while the campaign
ran, not what the campaign alone brought. The app shows these numbers where nobody typed a result of their own;
nothing here ever touches what people wrote into the plan.

A record (see AutoResults in src/lib/finance.ts):
  from, to   the dates the campaign had when it was counted; the app ignores the record once they differ
  through    last day counted: the campaign's last day, or the newest settled day while it still runs
  markets    markets counted: the campaign's domains that have every one of those days
  missing    the campaign's domains left out, because the daily source does not cover them
  revenue    never missing; orders, sessions, plan, lastYear are None unless every day of every market has them
"""
from __future__ import annotations

import datetime as dt
import re

SIGNIFICANT_DAY = 'Významný den'      # the one type of plan item that is not a campaign (SIGNIFICANT_DAY in the app)
MAX_DAYS = 366                        # anything longer is a mistake in the plan, not a campaign
OPTIONAL = ('orders', 'sessions', 'plan', 'lastYear')
_DAY = re.compile(r'^\d{4}-\d{2}-\d{2}$')


def _date(v) -> dt.date | None:
    try:
        return dt.date.fromisoformat(v) if isinstance(v, str) and _DAY.match(v) else None
    except ValueError:
        return None


def usable(c: dict) -> bool:
    """A campaign with dates that can be counted. `c`: {'id', 'type', 'from', 'to', 'domains'}."""
    first, last = _date(c.get('from')), _date(c.get('to'))
    return (bool(c.get('id')) and c.get('type') != SIGNIFICANT_DAY and first is not None and last is not None
            and 0 <= (last - first).days < MAX_DAYS and isinstance(c.get('domains'), list))


def count(c: dict, known: dict, markets: list[str], as_of: str) -> dict | None:
    """The record of one usable campaign, or None when no market of it has all its days."""
    through = min(c['to'], as_of)
    if c['from'] > through:
        return None
    first, last = dt.date.fromisoformat(c['from']), dt.date.fromisoformat(through)
    days = [first + dt.timedelta(days=i) for i in range((last - first).days + 1)]
    wanted = [m for m in dict.fromkeys(c['domains']) if isinstance(m, str)] or markets      # no domains in the plan = everywhere

    def value(day: dt.date, market: str, field: str):
        return (known.get((day.isoformat(), market)) or {}).get(field)

    covered = [m for m in wanted if all(value(d, m, 'revenue') is not None for d in days)]
    if not covered:
        return None

    def total(field: str, back: int = 0):
        values = [value(d - dt.timedelta(days=back), m, field) for d in days for m in covered]
        return None if any(v is None for v in values) else round(sum(values))

    return {
        'from': c['from'], 'to': c['to'], 'through': through,
        'markets': covered, 'missing': [m for m in wanted if m not in covered] if c['domains'] else [],
        'revenue': total('revenue'), 'orders': total('orders'), 'sessions': total('sessions'),
        'plan': total('plan'), 'lastYear': total('revenue', back=364),
    }


def results(plan: list[dict], known: dict, as_of: str) -> dict[str, dict]:
    """Records by campaign id for every campaign the known days cover."""
    markets = sorted({market for _, market in known})
    out = {}
    for c in plan:
        if usable(c):
            record = count(c, known, markets, as_of)
            if record:
                out[c['id']] = record
    return out


def _number(v) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def _valid(record) -> bool:
    """A stored record in the shape this module writes; anybody with access could have put something else there."""
    if not isinstance(record, dict) or not all(_date(record.get(k)) for k in ('from', 'to', 'through')):
        return False
    markets, missing = record.get('markets'), record.get('missing', [])
    if not isinstance(markets, list) or not markets or not isinstance(missing, list) or not all(isinstance(m, str) for m in markets + missing):
        return False
    return _number(record.get('revenue')) and all(record.get(k) is None or _number(record[k]) for k in OPTIONAL)


def _belongs(record: dict, c: dict) -> bool:
    """The campaign still has the dates and domains the record was counted for."""
    if record['from'] != c['from'] or record['to'] != c['to']:
        return False
    return not c['domains'] or sorted(record['markets'] + record.get('missing', [])) == sorted(dict.fromkeys(c['domains']))


def merge(fresh: dict[str, dict], stored, plan: list[dict]) -> dict[str, dict]:
    """What to store: fresh records, and the stored ones of campaigns whose days the daily source no longer reaches.

    Records of campaigns that are gone from the plan, or that changed their dates or domains since, are dropped.
    """
    stored = stored if isinstance(stored, dict) else {}
    out = {}
    for c in plan:
        if not usable(c):
            continue
        new, old = fresh.get(c['id']), stored.get(c['id'])
        if not _valid(old) or not _belongs(old, c):
            old = None
        if old is None or new is None:
            record = new or old
        elif old['through'] >= new['through'] and set(new['markets']) < set(old['markets']):
            record = old                                                # the source lost days of a market; what was counted in full stays
        elif (old['through'], old['markets']) == (new['through'], new['markets']):
            record = {**new, **{k: old[k] for k in OPTIONAL if new[k] is None and old.get(k) is not None}}
        else:
            record = new
        if record:
            out[c['id']] = record
    return dict(sorted(out.items()))
