"""Decides whether a freshly built dataset may replace the one the dashboard shows now.

Pure. Returns problems as short Czech sentences, because they are shown in the dashboard to people who
do not read logs. No business numbers in them, only what went wrong and by roughly how much (a percentage).
An empty list means the new dataset is safe to store.
"""
from __future__ import annotations

import json

from extract import MAIN, START, shift_month

PARTS = ('months', 'channels', 'costs', 'days')
MAX_BYTES = 950_000        # a Firestore document holds 1 MiB; leave room for the envelope
REVENUE_DRIFT = 0.03       # closed months do get corrected, but not by more than this in total
COST_DRIFT = 0.05
SHRINK = 0.9               # history does not lose a tenth of its rows overnight


def encode(value) -> str:
    return json.dumps(value, ensure_ascii=False, separators=(',', ':'))


def documents(dataset: dict) -> dict[str, str]:
    """The dataset as the app stores it: one JSON text per document of plan_metrics."""
    meta = {k: dataset[k] for k in ('asOf', 'closedThrough', 'lastMonth', 'sources')}
    meta['channelsThrough'] = dataset.get('channelsThrough', '')
    return {'meta': encode(meta), **{p: encode(dataset[p]) for p in PARTS}}


def _percent(x: float) -> str:
    return f'{abs(x) * 100:.0f} %'


def self_check(dataset: dict) -> list[str]:
    """Problems visible in the new dataset alone."""
    out = []
    for part in PARTS:
        if not dataset.get(part):
            out.append(f'Nová data nemají žádné řádky v části „{part}“.')
    if out:
        return out
    for name, body in documents(dataset).items():
        if len(body.encode()) > MAX_BYTES:
            out.append(f'Část „{name}“ je moc velká na uložení. Je potřeba zkrátit historii nebo ji rozdělit.')
    have = {r['m'] for r in dataset['months'] if r['market'] == MAIN and r['revenue'] is not None}
    m, gaps = START, []
    while m <= dataset['lastMonth']:
        if m not in have:
            gaps.append(m)
        m = shift_month(m, 1)
    if gaps:
        out.append(f'U trhu {MAIN} chybí tržby za {len(gaps)} měs. (první je {gaps[0]}).')
    if not any(d['d'] == dataset['asOf'] and d['revenue'] is not None for d in dataset['days']):
        out.append('V denních číslech chybí poslední den, ke kterému mají data být.')
    if dataset['closedThrough'] > dataset['lastMonth']:
        out.append('Účetně uzavřený měsíc je novější než poslední měsíc s daty.')
    return out


def against_stored(new: dict, old: dict) -> list[str]:
    """Problems that show only next to what is stored now. `old` is a dataset in the same shape (missing parts as [])."""
    out = []
    for field, label in (('asOf', 'Poslední den dat'), ('lastMonth', 'Poslední celý měsíc'), ('closedThrough', 'Poslední uzavřený měsíc')):
        if old.get(field) and new[field] < old[field]:
            out.append(f'{label} by se vrátil zpět ({old[field]} → {new[field]}).')
    old_months = {(r['m'], r['market']): r for r in old.get('months', [])}
    new_months = {(r['m'], r['market']): r for r in new['months']}
    limit = old.get('lastMonth', '')
    lost = [k for k, r in old_months.items() if k[0] <= limit and r.get('revenue') is not None and (new_months.get(k) or {}).get('revenue') is None]
    if lost:
        out.append(f'Z historie by zmizely tržby u {len(lost)} měsíců a trhů (například {min(lost)[0]}, {min(lost)[1]}).')
    closed = old.get('closedThrough', '')
    before = sum(r['revenue'] for k, r in old_months.items() if k[0] <= closed and r.get('revenue') is not None)
    after = sum(r['revenue'] for k, r in new_months.items() if k[0] <= closed and k in old_months and r.get('revenue') is not None)
    if before > 0 and abs(after / before - 1) > REVENUE_DRIFT:
        out.append(f'Tržby za uzavřené měsíce by se dohromady změnily o {_percent(after / before - 1)}, to je víc, než dělají běžné opravy.')
    year = new['asOf'][:4]
    past = lambda rows: sum(c['actual'] or 0 for c in rows if c['m'] < year)   # noqa: E731
    if past(old.get('costs', [])) > 0 and abs(past(new['costs']) / past(old['costs']) - 1) > COST_DRIFT:
        out.append(f'Náklady za minulé roky by se změnily o {_percent(past(new["costs"]) / past(old["costs"]) - 1)}.')
    for part, label in (('months', 'měsíčních čísel'), ('channels', 'kanálů'), ('costs', 'nákladů')):
        if len(old.get(part, [])) > 0 and len(new[part]) < SHRINK * len(old[part]):
            out.append(f'Řádků {label} by bylo o {_percent(1 - len(new[part]) / len(old[part]))} míň než teď.')
    return out


def problems(new: dict, old: dict | None, force: bool = False) -> list[str]:
    found = self_check(new)
    if not found and old and not force:
        found = against_stored(new, old)
    return found
