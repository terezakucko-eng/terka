#!/usr/bin/env python3
"""Refreshes the dashboard data: downloads the source spreadsheets, builds the dataset, checks it and stores it.

Runs every morning from .github/workflows/dashboard-publikacni-plan.yml. Needs two secrets in the environment:

  FIREBASE_SERVICE_ACCOUNT  JSON key of a service account of the Firebase project. The source spreadsheets are
                            shared with its e-mail for reading; it writes the collections plan_metrics
                            and plan_invoices.
  DASHBOARD_SOURCES         where the four spreadsheets are, as JSON or as lines "key=value" with the keys
                            avengers, finplan, drivers, data (a link or a file ID each) and optionally
                            historyThrough=YYYY-MM (overrides what the budget model says about its history).
                            A source may be a Google Sheet, an Excel file on Drive, or a Drive folder: the
                            newest spreadsheet in the folder (by its creation time) is then the one that is read.

What is stored (collection plan_metrics, each document { json, updatedAt }):
  meta, months, channels, costs, days   the dataset, replaced together and only when something changed
  campaigns                             what the daily numbers say about the campaigns of the plan (campaigns.py)
  status                                { checkedAt, ok, problems } of the last run, shown in the dashboard

Next to it the collection plan_invoices keeps the approved invoices of this year and the year before, one
document per year ({ json, updatedAt }). The app offers them when somebody assigns costs to a campaign; only
finance admins can read them. A problem with the invoices never stops the dashboard data.

The plan itself is only read, and of it only the type, dates and domains of its items (collection plan_akce).
Nothing people wrote is ever changed: the campaign numbers live here, next to the dashboard data.

A run that finds a problem leaves the stored data alone, writes the problem into status and exits with 1.
The log of this job is public: it carries dates and row counts, never names of files, links or numbers.

Local use (no Drive): refresh.py --files avengers=a.xlsx finplan=f.xlsx drivers=d.xlsx data=p.xlsx --no-store --out metrics.json
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import re
import sys
import tempfile
import time
import traceback
import zoneinfo

import requests

import campaigns
import checks
import extract

KEYS = ('avengers', 'finplan', 'drivers', 'data')
DRIVE = 'https://www.googleapis.com/drive/v3'
FIRESTORE = 'https://firestore.googleapis.com'
SCOPES = ['https://www.googleapis.com/auth/drive.readonly', 'https://www.googleapis.com/auth/datastore']
SHEET = 'application/vnd.google-apps.spreadsheet'
XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
FOLDER = 'application/vnd.google-apps.folder'
COLLECTION = 'plan_metrics'
INVOICES = 'plan_invoices'
PLAN = 'plan_akce'
PRAGUE = zoneinfo.ZoneInfo('Europe/Prague')
RETRY_SECONDS = 3


class Problem(Exception):
    """Something a person has to fix. `public` goes to the log, `message` (Czech) into the dashboard."""

    def __init__(self, public: str, message: str):
        super().__init__(public)
        self.public = public
        self.message = message


def log(line: str) -> None:
    print(line, flush=True)


# ---------- settings ----------

def parse_sources(raw: str) -> dict[str, str]:
    """File or folder IDs by source key. Accepts JSON or "key=value" lines; a value may be a whole link."""
    try:
        pairs = json.loads(raw)
        if not isinstance(pairs, dict):
            raise ValueError
    except ValueError:
        pairs = dict(re.split(r'\s*[=:]\s*', line.strip(), maxsplit=1) for line in raw.splitlines() if re.search(r'[=:]', line))
    out = {}
    for key, value in pairs.items():
        key, value = str(key).strip().strip('"'), str(value).strip().strip('",')
        if key == 'historyThrough':
            if not re.match(r'^\d{4}-\d{2}$', value):
                raise Problem('DASHBOARD_SOURCES: historyThrough is not YYYY-MM', 'V nastavení zdrojů má historyThrough špatný tvar (má být například 2026-10).')
            out[key] = value
            continue
        m = re.search(r'/(?:d|folders)/([A-Za-z0-9_-]{20,})', value) or re.match(r'^([A-Za-z0-9_-]{20,})$', value)
        if key in KEYS and m:
            out[key] = m.group(1)
    missing = [k for k in KEYS if k not in out]
    if missing:
        raise Problem(f'DASHBOARD_SOURCES: no file for {", ".join(missing)}', f'V nastavení zdrojů chybí odkaz na tabulku: {", ".join(missing)}.')
    return out


# ---------- Google Drive ----------

def call(session, method: str, url: str, **kw):
    """One request with a few patient retries; network trouble and 5xx are not worth failing a morning for."""
    timeout = kw.pop('timeout', 120)
    res = None
    for attempt in range(4):
        try:
            res = session.request(method, url, timeout=timeout, **kw)
            if res.status_code < 500 and res.status_code != 429:
                return res
        except requests.RequestException:
            res = None
        except Exception as e:
            if not type(e).__module__.startswith('google.auth'):
                raise
            if type(e).__name__ != 'TransportError':   # the token endpoint said no; a network hiccup on the way to it is retried
                raise Problem('Google did not accept the service account key', 'Google nepřijal klíč robota. Možná byl smazaný nebo je poškozený, je potřeba vytvořit nový.') from None
            res = None
        if attempt < 3:
            time.sleep(RETRY_SECONDS * (attempt + 1))
    return res


def download(session, key: str, file_id: str, target: str, robot: str) -> dict[str, str]:
    """Saves one spreadsheet as xlsx. Returns its title and the day it last changed."""
    label = extract.SOURCE_LABEL[key]
    res = call(session, 'GET', f'{DRIVE}/files/{file_id}', params={'fields': 'name,mimeType,modifiedTime,exportLinks', 'supportsAllDrives': 'true'})
    if res is None:
        raise Problem(f'{key}: Google Drive did not answer', f'Google Disk neodpovídal, tabulku „{label}“ se nepodařilo stáhnout. Zkusí se to při dalším běhu.')
    if res.status_code == 404:
        raise Problem(f'{key}: the file is not shared with the service account', f'K tabulce „{label}“ se robot nedostane. Je potřeba ji nasdílet pro čtení na {robot}.')
    if res.status_code == 403 and 'drive.googleapis.com' in res.text and ('accessNotConfigured' in res.text or 'SERVICE_DISABLED' in res.text):
        raise Problem('Google Drive API is not enabled in the project', 'V Google projektu není zapnuté Google Drive API, bez něj robot tabulky nestáhne.')
    if not res.ok:
        raise Problem(f'{key}: Google Drive answered {res.status_code}', f'Tabulku „{label}“ se nepodařilo stáhnout (Google Disk vrátil chybu {res.status_code}).')
    meta = res.json()
    if meta.get('mimeType') == FOLDER:      # a folder stands for the newest spreadsheet in it
        listed = call(session, 'GET', f'{DRIVE}/files', params={
            'q': f"'{file_id}' in parents and trashed = false and (mimeType = '{SHEET}' or mimeType = '{XLSX}')",
            'orderBy': 'createdTime desc', 'pageSize': 1, 'fields': 'files(id,name,mimeType,modifiedTime,exportLinks)',
            'supportsAllDrives': 'true', 'includeItemsFromAllDrives': 'true'})
        if listed is None or not listed.ok:
            raise Problem(f'{key}: listing the folder failed ({getattr(listed, "status_code", "no answer")})',
                          f'Složku s tabulkou „{label}“ se nepodařilo přečíst. Zkusí se to při dalším běhu.')
        newest = listed.json().get('files') or []
        if not newest:
            raise Problem(f'{key}: the folder holds no spreadsheet the service account can read',
                          f'Ve složce pro „{label}“ robot nevidí žádnou tabulku. Je potřeba do ní nahrát soubor a složku nasdílet pro čtení na {robot}.')
        meta = newest[0]
        file_id = meta['id']
    title = meta.get('name') or label
    if meta.get('mimeType') == SHEET:
        attempts = [(meta.get('exportLinks') or {}).get(XLSX), f'{DRIVE}/files/{file_id}/export?mimeType={XLSX}']
    elif meta.get('mimeType') == XLSX:
        attempts = [f'{DRIVE}/files/{file_id}?alt=media&supportsAllDrives=true']
    else:
        raise Problem(f'{key}: the file is not a spreadsheet', f'„{title}“ není tabulka Google ani Excel.')
    for url in filter(None, attempts):
        body = call(session, 'GET', url, timeout=300)
        if body is not None and body.ok and body.content[:2] == b'PK':
            with open(target, 'wb') as f:
                f.write(body.content)
            changed = dt.datetime.fromisoformat(meta['modifiedTime'].replace('Z', '+00:00')).astimezone(PRAGUE).date().isoformat() if meta.get('modifiedTime') else ''
            return {'name': title, 'updated': changed}
    raise Problem(f'{key}: the export did not return a workbook', f'Tabulku „{title}“ se nepodařilo vyexportovat. Může být na export moc velká nebo má vypnuté stahování.')


# ---------- Firestore ----------

class Store:
    def __init__(self, session, project: str, host: str = FIRESTORE):
        self.session = session
        self.db = f'projects/{project}/databases/(default)'
        self.base = f'{host}/v1/{self.db}/documents'

    def read(self, collection: str = COLLECTION) -> dict[str, dict]:
        res = call(self.session, 'GET', f'{self.base}/{collection}', params={'pageSize': 50})
        if res is None or not res.ok:
            raise Problem(f'Firestore: reading {collection} failed ({getattr(res, "status_code", "no answer")})', 'Nepodařilo se přečíst data uložená v appce.')
        out = {}
        for d in res.json().get('documents', []):
            fields = d.get('fields', {})
            out[d['name'].rsplit('/', 1)[1]] = {'json': fields.get('json', {}).get('stringValue', ''), 'updatedAt': int(fields.get('updatedAt', {}).get('integerValue', 0))}
        return out

    def plan(self) -> list[dict]:
        """Type, dates and domains of every item of the plan; nothing else of it is asked for."""
        out, page = [], None
        while True:
            params = [('pageSize', 300), *(('mask.fieldPaths', f) for f in ('type', 'dateFrom', 'dateTo', 'domains'))]
            res = call(self.session, 'GET', f'{self.base}/{PLAN}', params=params + ([('pageToken', page)] if page else []))
            if res is None or not res.ok:
                raise Problem(f'Firestore: reading {PLAN} failed ({getattr(res, "status_code", "no answer")})', 'Nepodařilo se přečíst kampaně z plánu.')
            body = res.json()
            for d in body.get('documents', []):
                fields = d.get('fields', {})
                type_, first, last = (fields.get(k, {}).get('stringValue', '') for k in ('type', 'dateFrom', 'dateTo'))
                domains = [v['stringValue'] for v in fields.get('domains', {}).get('arrayValue', {}).get('values', []) if v.get('stringValue')]
                out.append({'id': d['name'].rsplit('/', 1)[1], 'type': type_, 'from': first, 'to': last, 'domains': domains})
            page = body.get('nextPageToken')
            if not page:
                return out

    def write(self, docs: dict[str, str], now: int, collection: str = COLLECTION) -> None:
        """All documents in one commit, so the dashboard never sees half of a load."""
        writes = [{'update': {'name': f'{self.db}/documents/{collection}/{name}', 'fields': {'json': {'stringValue': body}, 'updatedAt': {'integerValue': str(now)}}}} for name, body in docs.items()]
        res = call(self.session, 'POST', f'{self.base}:commit', json={'writes': writes})
        if res is None or not res.ok:
            raise Problem(f'Firestore: the commit failed ({getattr(res, "status_code", "no answer")})', 'Nová data se nepodařilo uložit.')
        stored = self.read(collection)
        if any(stored.get(name, {}).get('json') != body for name, body in docs.items()):
            raise Problem('Firestore: what was stored differs from what was sent', 'Uložená data se po zápisu neshodují s odeslanými.')


def stored_dataset(stored: dict[str, dict]) -> dict | None:
    """What the dashboard shows now, in the shape of a dataset. A damaged part reads as empty."""
    def parse(name, fallback):
        try:
            value = json.loads(stored[name]['json'])
            return value if isinstance(value, type(fallback)) else fallback
        except (KeyError, ValueError):
            return fallback
    meta = parse('meta', {})
    if not meta:
        return None
    return {**{k: meta.get(k, '') for k in ('asOf', 'closedThrough', 'lastMonth')}, **{p: parse(p, []) for p in checks.PARTS}}


def campaign_document(store: Store, stored: dict[str, dict], known: dict, as_of: str) -> str | None:
    """The stored form of what the daily numbers say about the plan's campaigns; None = leave what is stored alone."""
    try:
        plan = [c for c in store.plan() if campaigns.usable(c)]
    except Problem as e:                      # the dashboard data are fine; campaigns catch up with the next run
        log(f'::warning::{e.public}; the campaign numbers stay as they were')
        return None
    if not plan:
        log('campaigns: none in the plan')
        return None
    try:
        before = json.loads(stored['campaigns']['json'])
    except (KeyError, ValueError):
        before = {}
    fresh = campaigns.results(plan, known, as_of)
    merged = campaigns.merge(fresh, before, plan)
    log(f'campaigns: {len(plan)} in the plan, {len(fresh)} counted from the daily numbers, {len(merged) - len(fresh)} kept from earlier runs')
    return checks.encode(merged)


def store_invoices(store: Store, invoices: dict | None, as_of: str, now: int, dry_run: bool) -> None:
    """Approved invoices of the year of the data and the year before, one document per year. Never fails the run."""
    if not invoices:
        return
    years = [y for y in (as_of[:4], str(int(as_of[:4]) - 1)) if invoices.get(y)]
    docs = {y: checks.encode(invoices[y]) for y in years}
    for y in [y for y, body in docs.items() if len(body.encode()) > checks.MAX_BYTES]:
        log(f'::warning::the invoices of {y} do not fit into one document and were left out')
        del docs[y]
    try:
        stored = store.read(INVOICES)
        changed = {y: body for y, body in docs.items() if stored.get(y, {}).get('json') != body}
        log('invoices: ' + ', '.join(f'{y} {len(invoices[y])} rows' + (' (changed)' if y in changed else '') for y in docs))
        if changed and not dry_run:
            store.write(changed, now, INVOICES)
    except Problem as e:
        log(f'::warning::{e.public}; the invoices stay as they were')


# ---------- the run ----------

def sessions(args):
    """(session for Google, project id, e-mail of the service account). The emulator needs no key."""
    if args.emulator:
        s = requests.Session()
        s.headers['Authorization'] = 'Bearer owner'
        return s, args.project or 'demo-publikacni-plan', ''
    raw = os.environ.get('FIREBASE_SERVICE_ACCOUNT', '')
    if not raw:
        raise Problem('FIREBASE_SERVICE_ACCOUNT is not set', 'Robot nemá klíč k projektu.')
    from google.auth.transport.requests import AuthorizedSession
    from google.oauth2 import service_account
    try:
        info = json.loads(raw)
        creds = service_account.Credentials.from_service_account_info(info, scopes=SCOPES)
    except Exception:
        raise Problem('FIREBASE_SERVICE_ACCOUNT is not a service account key', 'Klíč robota není platný soubor JSON servisního účtu.') from None
    return AuthorizedSession(creds), args.project or info.get('project_id', ''), info.get('client_email', '')


def run(args) -> int:
    now = int(time.time() * 1000)
    session = store = None
    stored: dict[str, dict] = {}
    try:
        if not args.no_store or not args.files:
            session, project, robot = sessions(args)
        if not args.no_store:
            store = Store(session, project, f'http://{args.emulator}' if args.emulator else FIRESTORE)
            stored = store.read()
            log(f'stored now: {", ".join(sorted(stored)) or "nothing"}')

        with tempfile.TemporaryDirectory() as tmp:
            names, updated, history_through = {}, {}, None
            if args.files:
                paths = dict(pair.split('=', 1) for pair in args.files)
                if sorted(paths) != sorted(KEYS):
                    raise Problem('--files needs avengers, finplan, drivers and data', 'Chybí některý ze čtyř souborů.')
            else:
                sources = parse_sources(os.environ.get('DASHBOARD_SOURCES', ''))
                history_through = sources.get('historyThrough')
                paths = {}
                for key in KEYS:
                    paths[key] = os.path.join(tmp, f'{key}.xlsx')
                    info = download(session, key, sources[key], paths[key], robot)
                    names[key], updated[key] = info['name'], info['updated']
                    log(f'downloaded {key}: {os.path.getsize(paths[key]) // 1024} kB, last changed {info["updated"] or "?"}')
            try:
                dataset, report, known = extract.build(paths, names, updated, history_through)
            except extract.LayoutError as e:
                label = names.get(e.source) or extract.SOURCE_LABEL.get(e.source, e.source)
                raise Problem(f'layout: {e}', f'Tabulka „{label}“ vypadá jinak, než robot čeká, a neumí ji bezpečně přečíst: {e.message}.') from None

        log(f'built: data as of {report["asOf"]}, last month {report["lastMonth"]}, closed through {report["closedThrough"]}, history through {report["historyThrough"]}')
        log(f'rows: {report["rows"]}, daily months {report["dailyMonths"]}, cost years {report["costYears"]}, Power BI through {report["powerBiThrough"] or "-"}')
        for note in report['notes']:
            log(f'::warning::{note}')
        if args.out:
            with open(args.out, 'w', encoding='utf-8') as f:
                f.write(checks.encode(dataset))

        found = checks.problems(dataset, stored_dataset(stored), force=args.force)
        if found:
            raise Problem('the new dataset did not pass the checks: ' + ' | '.join(found), ' '.join(found))

        docs = checks.documents(dataset)
        changed = [name for name, body in docs.items() if stored.get(name, {}).get('json') != body]
        writes = {name: docs[name] for name in (docs if changed else [])}
        counted = campaign_document(store, stored, known, dataset['asOf']) if store else None
        if counted is not None and stored.get('campaigns', {}).get('json') != counted:
            writes['campaigns'] = counted
            changed.append('campaigns')
        log(f'changed parts: {", ".join(changed) or "none"}')
        if store and not args.dry_run:
            status = checks.encode({'checkedAt': now, 'ok': True, 'problems': []})
            store.write({**writes, 'status': status}, now)
            log('stored' if changed else 'nothing new, only the time of the check was stored')
        if store:
            store_invoices(store, dataset.get('invoices'), dataset['asOf'], now, args.dry_run)
        return 0
    except Exception as e:
        if isinstance(e, Problem):
            public, message, code = e.public, e.message, 1
        else:   # the message may quote a cell or a link and the log is public: say only where it happened
            where = ' < '.join(f'{os.path.basename(f.filename)}:{f.lineno} {f.name}' for f in reversed(traceback.extract_tb(e.__traceback__)[-4:]))
            public, message, code = f'unexpected {type(e).__name__} at {where}', 'Robot narazil na chybu, se kterou nepočítal. Podrobnosti jsou v záznamu běhu na GitHubu.', 2
        log(f'::error::{public}')
        if store and not args.dry_run:
            try:
                store.write({'status': checks.encode({'checkedAt': now, 'ok': False, 'problems': [message]})}, now)
                log('the problem was stored for the dashboard; the data stayed as they were')
            except Exception as again:
                log(f'::error::the problem could not be stored either ({again.public if isinstance(again, Problem) else type(again).__name__})')
        return code


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--files', nargs='+', metavar='KEY=PATH', help='use local xlsx files instead of Google Drive')
    ap.add_argument('--out', help='also write the dataset to this file')
    ap.add_argument('--no-store', action='store_true', help='do not touch Firestore at all')
    ap.add_argument('--dry-run', action='store_true', help='read what is stored and check against it, write nothing')
    ap.add_argument('--force', action='store_true', help='skip the comparison with the stored data (after a known big correction)')
    ap.add_argument('--emulator', metavar='HOST:PORT', help='Firestore emulator instead of the live project')
    ap.add_argument('--project', help='Firebase project id (default: the one in the key)')
    args = ap.parse_args()
    args.force = args.force or os.environ.get('DASHBOARD_FORCE', '').lower() in ('1', 'true', 'yes')
    return run(args)


if __name__ == '__main__':
    sys.exit(main())
