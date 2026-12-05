"""The job around the extraction: settings, downloads, what gets stored when, and what the public log says."""
import argparse
import contextlib
import copy
import datetime as dt
import io
import json
import os
import re
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import fixtures as fx  # noqa: E402
import refresh  # noqa: E402

ROBOT = 'robot@demo.iam.gserviceaccount.com'
CZ, SK = 'Růžový Slon CZ', 'Růžový Slon SK'
IDS = {'avengers': 'A' * 44, 'finplan': 'F' * 44, 'drivers': 'D' * 44, 'data': 'P' * 44}
TITLES = {'avengers': 'Tajná denní tabulka', 'finplan': 'Tajný plán', 'drivers': 'Tajný model', 'data': 'Tajný export'}
FOLDER, FOLDER_TITLE = 'S' * 33, 'Tajná složka'


class Response:
    def __init__(self, status=200, body=None, content=b''):
        self.status_code, self._body, self.content = status, body, content
        self.text = json.dumps(body) if body is not None else content.decode('latin-1')
        self.ok = status < 400

    def json(self):
        return self._body


class Google:
    """Google Drive and Firestore in memory, as far as the job uses them."""

    def __init__(self, files=None):
        self.files = files or {}          # file id -> path of an xlsx
        self.docs = {}                    # document id -> {'json', 'updatedAt'}
        self.invoices = {}                # the same for the collection plan_invoices
        self.invoice_status = 200
        self.plan = []                    # items of the plan: (id, type, first day, last day, domains)
        self.plan_status = 200
        self.plan_requests = []           # the query of every request for the plan
        self.written = []                 # full name of every document written
        self.drive_status = {}            # file id -> status to answer with
        self.folders = {}                 # folder id -> its files: {'id', 'name', 'mimeType', 'created'}
        self.listings = []                # the query of every request for the files of a folder
        self.list_status = 200
        self.export_link_works = True
        self.calls = []

    def request(self, method, url, **kw):
        self.calls.append((method, url))
        if '/documents' in url:
            return self.firestore(method, url, kw)
        if url.endswith('/files'):
            return self.listing(kw['params'])
        file_id = re.search(r'/files/([^/?]+)|id=([^&]+)', url)
        file_id = file_id.group(1) or file_id.group(2)
        if file_id in self.drive_status:
            return Response(self.drive_status[file_id], {'error': {'errors': [{'reason': 'notFound'}]}})
        if file_id in self.folders:
            return Response(body={'name': FOLDER_TITLE, 'mimeType': refresh.FOLDER, 'modifiedTime': '2026-12-01T08:00:00.000Z'})
        if url.endswith(f'/files/{file_id}'):
            key = next(k for k, v in IDS.items() if v == file_id)
            return Response(body={'name': TITLES[key], 'mimeType': refresh.SHEET, 'modifiedTime': '2026-12-03T23:30:00.000Z',
                                  'exportLinks': {refresh.XLSX: f'https://docs.example/export?id={file_id}&exportFormat=xlsx'}})
        if 'docs.example' in url and not self.export_link_works:
            return Response(content=b'<html>Sign in</html>')
        return Response(content=Path(self.files[file_id]).read_bytes())

    def listing(self, params):
        """The spreadsheets of a folder in the order asked for, as many as asked for."""
        self.listings.append(params)
        if self.list_status != 200:
            return Response(self.list_status, {'error': {'status': 'UNAVAILABLE'}})
        folder = re.match(r"'([^']+)' in parents and trashed = false", params['q']).group(1)
        files = [f for f in self.folders[folder] if f"mimeType = '{f['mimeType']}'" in params['q']]
        if params.get('orderBy') == 'createdTime desc':
            files = sorted(files, key=lambda f: f['created'], reverse=True)
        return Response(body={'files': [
            {'id': f['id'], 'name': f['name'], 'mimeType': f['mimeType'], 'modifiedTime': f'{f["created"]}T09:00:00.000Z',
             **({'exportLinks': {refresh.XLSX: f'https://docs.example/export?id={f["id"]}&exportFormat=xlsx'}} if f['mimeType'] == refresh.SHEET else {})}
            for f in files[:params.get('pageSize', 100)]]})

    def firestore(self, method, url, kw):
        if url.endswith('/plan_akce'):
            return self.plan_page(kw.get('params', []))
        if method == 'GET':
            collection = url.rsplit('/', 1)[1]
            if collection == 'plan_invoices' and self.invoice_status != 200:
                return Response(self.invoice_status, {'error': {'status': 'UNAVAILABLE'}})
            return Response(body={'documents': [
                {'name': f'projects/demo/databases/(default)/documents/{collection}/{name}', 'fields': {'json': {'stringValue': d['json']}, 'updatedAt': {'integerValue': str(d['updatedAt'])}}}
                for name, d in (self.invoices if collection == 'plan_invoices' else self.docs).items()]})
        for w in kw['json']['writes']:
            self.written.append(w['update']['name'])
            fields = w['update']['fields']
            collection, name = w['update']['name'].rsplit('/', 2)[1:]
            (self.invoices if collection == 'plan_invoices' else self.docs)[name] = {'json': fields['json']['stringValue'], 'updatedAt': int(fields['updatedAt']['integerValue'])}
        return Response(body={})

    def plan_page(self, params, size=2):
        """The plan two items at a time, each with a name the job has no business reading."""
        self.plan_requests.append(params)
        if self.plan_status != 200:
            return Response(self.plan_status, {'error': {'status': 'UNAVAILABLE'}})
        start = int(dict(params).get('pageToken', 0))
        text = lambda v: {'stringValue': v}   # noqa: E731
        docs = [{'name': f'projects/demo/databases/(default)/documents/plan_akce/{key}',
                 'fields': {'name': text(f'Tajná kampaň {key}'), 'type': text(kind), 'dateFrom': text(first), 'dateTo': text(last),
                            'domains': {'arrayValue': {'values': [text(d) for d in domains]} if domains else {}}}}
                for key, kind, first, last, domains in self.plan[start:start + size]]
        more = {'nextPageToken': str(start + size)} if start + size < len(self.plan) else {}
        return Response(body={'documents': docs, **more} if docs else {})

    def status(self):
        return json.loads(self.docs['status']['json'])

    def campaigns(self):
        return json.loads(self.docs['campaigns']['json'])


def arguments(**over):
    return argparse.Namespace(**{'files': None, 'out': None, 'no_store': False, 'dry_run': False, 'force': False, 'emulator': None, 'project': None, **over})


class Settings(unittest.TestCase):
    def test_json_with_links(self):
        raw = json.dumps({k: f'https://docs.google.com/spreadsheets/d/{v}/edit?gid=0#gid=0' for k, v in IDS.items()} | {'historyThrough': '2026-10'})
        self.assertEqual(refresh.parse_sources(raw), {**IDS, 'historyThrough': '2026-10'})

    def test_plain_lines(self):
        raw = '\n'.join(f'{k} = {v}' for k, v in IDS.items()) + f'\navengers: https://docs.google.com/spreadsheets/d/{IDS["avengers"]}/edit'
        self.assertEqual(refresh.parse_sources(raw), IDS)

    def test_links_to_files_and_folders_on_drive(self):
        raw = '\n'.join([f'avengers={IDS["avengers"]}', f'finplan=https://docs.google.com/spreadsheets/d/{IDS["finplan"]}',
                         f'drivers=https://drive.google.com/file/d/{IDS["drivers"]}/view?usp=drivesdk',
                         f'data=https://drive.google.com/drive/folders/{FOLDER}?usp=sharing'])
        self.assertEqual(refresh.parse_sources(raw), {**IDS, 'data': FOLDER})

    def test_missing_source(self):
        with self.assertRaises(refresh.Problem) as caught:
            refresh.parse_sources(json.dumps({'avengers': IDS['avengers']}))
        self.assertIn('finplan', caught.exception.message)
        with self.assertRaises(refresh.Problem):
            refresh.parse_sources('')

    def test_wrong_month(self):
        with self.assertRaises(refresh.Problem):
            refresh.parse_sources(json.dumps({**IDS, 'historyThrough': 'říjen'}))


class Job(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(cls.tmp.cleanup)
        good, broken = Path(cls.tmp.name, 'good'), Path(cls.tmp.name, 'broken')
        good.mkdir()
        broken.mkdir()
        cls.good = fx.make(str(good))
        cls.broken = fx.make(str(broken), rename={'Tržba': 'Obrat'})
        refresh.RETRY_SECONDS = 0

    def setUp(self):
        self.google = Google({IDS[k]: p for k, p in self.good.items()})
        self.clock = 1_800_000_000.0
        for patch in (mock.patch.object(refresh, 'sessions', lambda args: (self.google, 'demo', ROBOT)),
                      mock.patch.object(refresh.time, 'time', lambda: self.clock),
                      mock.patch.dict(os.environ, {'DASHBOARD_SOURCES': json.dumps(IDS)})):
            patch.start()
            self.addCleanup(patch.stop)

    def run_job(self, **over):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = refresh.run(arguments(**over))
        return code, out.getvalue()

    def local(self, paths):
        return [f'{k}={p}' for k, p in paths.items()]

    def test_download_builds_and_stores(self):
        code, log = self.run_job()
        self.assertEqual(code, 0, log)
        self.assertEqual(sorted(self.google.docs), ['channels', 'costs', 'days', 'meta', 'months', 'status'])
        self.assertEqual(self.google.status(), {'checkedAt': 1_800_000_000_000, 'ok': True, 'problems': []})
        meta = json.loads(self.google.docs['meta']['json'])
        self.assertEqual((meta['asOf'], meta['lastMonth']), ('2026-12-01', '2026-11'))
        self.assertEqual([s['name'] for s in meta['sources']], [TITLES[k] for k in ('data', 'drivers', 'finplan', 'avengers')])
        self.assertEqual(meta['sources'][0]['updated'], '2026-12-04')                          # half past eleven at night in UTC is the next day in Prague
        self.assertTrue(any('docs.example/export' in url for _, url in self.google.calls))

    def test_log_is_fit_for_the_public(self):
        _, log = self.run_job()
        self.google.drive_status[IDS['finplan']] = 404
        _, failed = self.run_job()
        for text in (log, failed):
            for secret in (*TITLES.values(), *IDS.values(), ROBOT):
                self.assertNotIn(secret, text)
        self.assertIn('data as of 2026-12-01', log)

    def test_unchanged_data_only_move_the_check(self):
        self.run_job()
        first = copy.deepcopy(self.google.docs)
        self.clock += 3600
        code, log = self.run_job()
        self.assertEqual(code, 0, log)
        self.assertEqual({k: v for k, v in self.google.docs.items() if k != 'status'}, {k: v for k, v in first.items() if k != 'status'})
        self.assertEqual(self.google.status()['checkedAt'], first['status']['updatedAt'] + 3_600_000)
        self.assertIn('nothing new', log)

    def test_changed_layout_keeps_the_stored_data(self):
        self.run_job()
        first = copy.deepcopy(self.google.docs)
        self.clock += 3600
        code, log = self.run_job(files=self.local(self.broken))
        self.assertEqual(code, 1)
        self.assertEqual({k: v for k, v in self.google.docs.items() if k != 'status'}, {k: v for k, v in first.items() if k != 'status'})
        status = self.google.status()
        self.assertFalse(status['ok'])
        self.assertIn('vypadá jinak', status['problems'][0])
        self.assertIn('::error::layout: avengers', log)

    def test_file_not_shared_names_the_robot(self):
        self.google.drive_status[IDS['drivers']] = 404
        code, _ = self.run_job()
        self.assertEqual(code, 1)
        self.assertIn(ROBOT, self.google.status()['problems'][0])
        self.assertEqual(sorted(self.google.docs), ['status'])

    def folder_for_drivers(self, *files):
        """The budget model is read from a folder holding these files: (id, title, type, day it was added, path)."""
        self.google.folders[FOLDER] = [{'id': i, 'name': name, 'mimeType': kind, 'created': created} for i, name, kind, created, _ in files]
        self.google.files.update({i: path for i, _, _, _, path in files})
        sources = mock.patch.dict(os.environ, {'DASHBOARD_SOURCES': json.dumps({**IDS, 'drivers': f'https://drive.google.com/drive/folders/{FOLDER}'})})
        sources.start()
        self.addCleanup(sources.stop)

    def test_folder_stands_for_its_newest_spreadsheet(self):
        self.folder_for_drivers(('old' * 11, 'Tajná stará kopie', refresh.XLSX, '2026-11-02', self.broken['drivers']),
                                ('new' * 11, 'Tajná nová kopie', refresh.XLSX, '2026-12-02', self.good['drivers']),
                                ('txt' * 11, 'Tajné poznámky', 'text/plain', '2026-12-03', self.broken['drivers']))
        code, log = self.run_job()
        self.assertEqual(code, 0, log)
        meta = json.loads(self.google.docs['meta']['json'])
        self.assertEqual({s['name']: s['updated'] for s in meta['sources'] if s['name'].startswith('Tajná n')}, {'Tajná nová kopie': '2026-12-02'})
        self.assertEqual((self.google.listings[0]['orderBy'], self.google.listings[0]['pageSize']), ('createdTime desc', 1))
        self.assertTrue(any(f'/files/{"new" * 11}?alt=media' in url for _, url in self.google.calls))
        for secret in ('Tajná', FOLDER, 'new' * 11):
            self.assertNotIn(secret, log)

    def test_google_sheet_in_a_folder_is_exported(self):
        self.folder_for_drivers(('doc' * 11, 'Tajná tabulka ve složce', refresh.SHEET, '2026-12-02', self.good['drivers']))
        code, log = self.run_job()
        self.assertEqual(code, 0, log)
        self.assertTrue(any(f'docs.example/export?id={"doc" * 11}' in url for _, url in self.google.calls))

    def test_folder_without_a_spreadsheet_names_the_robot(self):
        self.folder_for_drivers(('txt' * 11, 'Tajné poznámky', 'text/plain', '2026-12-03', self.good['drivers']))
        code, log = self.run_job()
        self.assertEqual(code, 1)
        self.assertIn(ROBOT, self.google.status()['problems'][0])
        self.assertEqual(sorted(self.google.docs), ['status'])
        for secret in ('Tajn', FOLDER, ROBOT):
            self.assertNotIn(secret, log)

    def test_folder_that_cannot_be_listed_keeps_the_stored_data(self):
        self.run_job()
        first = copy.deepcopy(self.google.docs)
        self.folder_for_drivers(('new' * 11, 'Tajná nová kopie', refresh.XLSX, '2026-12-02', self.good['drivers']))
        self.google.list_status = 503
        code, _ = self.run_job()
        self.assertEqual(code, 1)
        self.assertEqual({k: v for k, v in self.google.docs.items() if k != 'status'}, {k: v for k, v in first.items() if k != 'status'})
        self.assertIn('Složku', self.google.status()['problems'][0])

    def test_drive_api_switched_off(self):
        with mock.patch.object(Google, 'request', lambda s, method, url, **kw: s.firestore(method, url, kw) if '/documents' in url else Response(
                403, {'error': {'message': 'Google Drive API has not been used in project 1 before or it is disabled. Enable it by visiting https://console.developers.google.com/apis/api/drive.googleapis.com/overview', 'errors': [{'reason': 'accessNotConfigured'}]}})):
            code, _ = self.run_job()
        self.assertEqual(code, 1)
        self.assertIn('Google Drive API', self.google.status()['problems'][0])

    def test_export_link_that_asks_to_sign_in_falls_back_to_the_api(self):
        self.google.export_link_works = False
        code, log = self.run_job()
        self.assertEqual(code, 0, log)
        self.assertTrue(any('/export?mimeType=' in url for _, url in self.google.calls))

    def test_data_that_would_go_back_are_refused_unless_forced(self):
        self.run_job()
        meta = json.loads(self.google.docs['meta']['json'])
        self.google.docs['meta']['json'] = json.dumps({**meta, 'asOf': '2026-12-09'})
        code, _ = self.run_job()
        self.assertEqual(code, 1)
        self.assertIn('Poslední den dat', self.google.status()['problems'][0])
        self.assertEqual(json.loads(self.google.docs['meta']['json'])['asOf'], '2026-12-09')
        code, _ = self.run_job(force=True)
        self.assertEqual(code, 0)
        self.assertEqual(json.loads(self.google.docs['meta']['json'])['asOf'], '2026-12-01')

    def test_dry_run_writes_nothing(self):
        code, _ = self.run_job(dry_run=True)
        self.assertEqual((code, self.google.docs), (0, {}))

    def test_unexpected_error_is_reported_without_its_message(self):
        with mock.patch.object(refresh.extract, 'build', side_effect=ValueError('cell says 123456 Kč')):
            code, log = self.run_job()
        self.assertEqual(code, 2)
        self.assertNotIn('123456', log)
        self.assertIn('unexpected ValueError', log)
        self.assertFalse(self.google.status()['ok'])

    # ---------- campaigns of the plan ----------

    PLAN = [
        ('bf', 'Hlavní kampaň', '2026-11-16', '2026-11-30', [CZ, SK]),
        ('advent', 'Hlavní kampaň', '2026-11-25', '2026-12-24', [CZ, SK]),
        ('den', 'Významný den', '2026-11-17', '2026-11-17', []),
        ('jaro', 'Sekundární kampaň', '2026-03-01', '2026-03-10', [CZ]),
        ('loni', 'Hlavní kampaň', '2025-11-17', '2025-11-30', [CZ, SK]),
    ]

    def test_campaigns_are_counted_and_stored_next_to_the_data(self):
        self.google.plan = list(self.PLAN)
        code, log = self.run_job()
        self.assertEqual(code, 0, log)
        stored = self.google.campaigns()
        self.assertEqual(sorted(stored), ['advent', 'bf', 'loni'])                              # no significant day, nothing before the daily data
        days = [dt.date(2026, 11, d) for d in range(16, 31)]
        self.assertEqual(stored['bf']['revenue'], sum(fx.day_revenue(code, d) for code in ('RS CZ', 'RS SK') for d in days))
        self.assertEqual((stored['advent']['through'], stored['advent']['to']), ('2026-12-01', '2026-12-24'))   # still running: up to the newest settled day
        self.assertIn('campaigns: 4 in the plan, 3 counted from the daily numbers, 0 kept from earlier runs', log)
        self.assertEqual(len(self.google.plan_requests), 3)                                     # five items, two at a time
        asked = [value for key, value in self.google.plan_requests[0] if key == 'mask.fieldPaths']
        self.assertEqual(sorted(asked), ['dateFrom', 'dateTo', 'domains', 'type'])              # never the names or notes
        self.assertFalse(any(method != 'GET' and 'plan_akce' in url for method, url in self.google.calls))
        self.assertFalse(any('plan_akce' in w or 'plan_finance' in w for w in self.google.written))

    def test_campaign_numbers_stay_out_of_the_public_log(self):
        self.google.plan = list(self.PLAN)
        _, log = self.run_job()
        for secret in ('Tajná kampaň', 'advent', 'loni', str(self.google.campaigns()['bf']['revenue'])):
            self.assertNotIn(secret, log)

    def test_a_new_campaign_is_stored_without_touching_the_data(self):
        self.google.plan = list(self.PLAN)
        self.run_job()
        first = copy.deepcopy(self.google.docs)
        self.clock += 3600
        code, log = self.run_job()
        self.assertEqual((code, self.google.docs['campaigns']), (0, first['campaigns']), log)
        self.assertIn('nothing new', log)
        self.google.plan.append(('mikulas', 'Sekundární kampaň', '2026-11-28', '2026-12-01', [SK]))
        self.clock += 3600
        code, log = self.run_job()
        self.assertEqual(code, 0, log)
        self.assertIn('changed parts: campaigns', log)
        self.assertIn('mikulas', self.google.campaigns())
        self.assertEqual(self.google.docs['days'], first['days'])                               # the data keep the time they last changed
        self.assertEqual(self.google.docs['campaigns']['updatedAt'], first['status']['updatedAt'] + 7_200_000)

    def test_campaigns_out_of_reach_keep_their_numbers(self):
        self.google.plan = list(self.PLAN)
        kept = {'from': '2026-03-01', 'to': '2026-03-10', 'through': '2026-03-10', 'markets': [CZ], 'missing': [], 'revenue': 5, 'orders': 1, 'sessions': 9, 'plan': 4, 'lastYear': 3}
        stale = {**kept, 'from': '2026-03-02'}
        self.google.docs['campaigns'] = {'json': json.dumps({'jaro': kept, 'bf': stale, 'smazana': kept}), 'updatedAt': 1}
        code, log = self.run_job()
        self.assertEqual(code, 0, log)
        stored = self.google.campaigns()
        self.assertEqual(stored['jaro'], kept)                                                  # the daily data no longer reach March
        self.assertEqual(stored['bf']['from'], '2026-11-16')                                    # counted again for the dates it has now
        self.assertNotIn('smazana', stored)                                                     # gone from the plan
        self.assertIn('1 kept from earlier runs', log)

    def test_plan_that_cannot_be_read_does_not_stop_the_data(self):
        self.google.plan, self.google.plan_status = list(self.PLAN), 503
        self.google.docs['campaigns'] = {'json': '{"x":1}', 'updatedAt': 1}
        code, log = self.run_job()
        self.assertEqual(code, 0, log)
        self.assertTrue(self.google.status()['ok'])
        self.assertIn('meta', self.google.docs)
        self.assertEqual(self.google.docs['campaigns'], {'json': '{"x":1}', 'updatedAt': 1})
        self.assertIn('::warning::Firestore: reading plan_akce failed (503)', log)

    def test_failed_run_leaves_the_campaigns_alone(self):
        self.google.plan = list(self.PLAN)
        self.run_job()
        first = copy.deepcopy(self.google.docs['campaigns'])
        self.google.plan.append(('mikulas', 'Sekundární kampaň', '2026-11-28', '2026-12-01', [SK]))
        code, _ = self.run_job(files=self.local(self.broken))
        self.assertEqual((code, self.google.docs['campaigns']), (1, first))

    def test_invoices_are_stored_per_year_next_to_the_data(self):
        code, log = self.run_job()
        self.assertEqual(code, 0, log)
        self.assertEqual(sorted(self.google.invoices), ['2025', '2026'])
        rows = json.loads(self.google.invoices['2026']['json'])
        self.assertEqual(rows[0], ['FP-1001/2026~11', 'FP-1001/2026', '2026-11-30', '2026-11', 'TV', 'Televize Vzor', 'Spoty listopad', 400000])
        self.assertEqual([r[0] for r in rows], ['FP-1001/2026~11', 'FP-1002/2026~11', 'FP-1002/2026~11~2', 'FP-0900/2026~11', 'FP-0900/2026~12'])
        self.assertNotIn('invoices', self.google.docs)                                         # the dashboard's own documents stay as they were
        self.assertIn('invoices: 2026 5 rows (changed), 2025 1 rows (changed)', log)
        for secret in ('Televize Vzor', 'FP-1001', '400000'):
            self.assertNotIn(secret, log)
        before = len(self.google.written)
        _, again = self.run_job()
        self.assertEqual([n for n in self.google.written[before:] if 'plan_invoices' in n], [])  # nothing changed, nothing written
        self.assertIn('invoices: 2026 5 rows, 2025 1 rows', again)

    def test_invoices_never_stop_the_data(self):
        self.google.invoice_status = 503
        code, log = self.run_job()
        self.assertEqual(code, 0, log)
        self.assertEqual(self.google.status()['ok'], True)
        self.assertEqual(self.google.invoices, {})
        self.assertIn('the invoices stay as they were', log)

    def test_invoice_tab_in_another_layout_is_skipped(self):
        other = Path(self.tmp.name, 'other-invoices')
        other.mkdir()
        paths = fx.make(str(other), invoice_head=['Doklad', 'Dodavatel', 'Částka'])
        self.google.files = {IDS[k]: p for k, p in paths.items()}
        code, log = self.run_job()
        self.assertEqual(code, 0, log)
        self.assertEqual(self.google.invoices, {})
        self.assertIn('the invoices were not read', log)
        self.assertEqual(sorted(self.google.docs), ['channels', 'costs', 'days', 'meta', 'months', 'status'])

    def test_dry_run_leaves_the_invoices_alone(self):
        self.run_job(dry_run=True)
        self.assertEqual(self.google.invoices, {})

    def test_local_files_without_store(self):
        target = Path(self.tmp.name, 'out.json')
        code, _ = self.run_job(files=self.local(self.good), no_store=True, out=str(target))
        self.assertEqual((code, self.google.docs), (0, {}))
        self.assertEqual(json.loads(target.read_text(encoding='utf-8'))['asOf'], '2026-12-01')


if __name__ == '__main__':
    unittest.main()
