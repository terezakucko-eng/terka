"""When a new dataset may replace the stored one."""
import copy
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import checks  # noqa: E402
import extract  # noqa: E402
import fixtures as fx  # noqa: E402

CZ = 'Růžový Slon CZ'


class Checks(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with tempfile.TemporaryDirectory() as tmp:
            cls.data, _, _ = extract.build(fx.make(tmp))

    def changed(self, edit):
        new = copy.deepcopy(self.data)
        edit(new)
        return new

    def test_first_load_and_no_change_pass(self):
        self.assertEqual(checks.problems(self.data, None), [])
        self.assertEqual(checks.problems(self.data, copy.deepcopy(self.data)), [])

    def test_documents(self):
        docs = checks.documents(self.data)
        self.assertEqual(sorted(docs), ['channels', 'costs', 'days', 'meta', 'months'])
        self.assertEqual(sorted(json.loads(docs['meta'])), ['asOf', 'channelsThrough', 'closedThrough', 'lastMonth', 'sources'])
        self.assertEqual(json.loads(docs['days']), self.data['days'])
        self.assertNotIn(': ', docs['months'])                                                 # compact, the documents have a size limit

    def test_dates_never_go_back(self):
        old = self.changed(lambda d: d.update(asOf='2026-12-05'))
        self.assertIn('Poslední den dat', checks.problems(self.data, old)[0])
        old = self.changed(lambda d: d.update(closedThrough='2026-11'))
        self.assertIn('uzavřený měsíc', checks.problems(self.data, old)[0])

    def test_history_must_not_vanish(self):
        new = self.changed(lambda d: d.update(months=[r for r in d['months'] if r['market'] != 'Flagranti CZ']))
        found = checks.problems(new, self.data)
        self.assertTrue(any('zmizely' in p for p in found), found)

    def test_closed_months_do_not_jump(self):
        def inflate(d):
            for r in d['months']:
                if r['m'] <= '2026-10' and r['revenue']:
                    r['revenue'] = round(r['revenue'] * 1.2)
        found = checks.problems(self.changed(inflate), self.data)
        self.assertEqual(len(found), 1)
        self.assertIn('20 %', found[0])
        self.assertEqual(checks.problems(self.changed(inflate), self.data, force=True), [])    # a known correction can be let through

    def test_small_corrections_pass(self):
        def nudge(d):
            for r in d['months']:
                if r['m'] == '2026-10' and r['revenue']:
                    r['revenue'] = round(r['revenue'] * 1.02)
        self.assertEqual(checks.problems(self.changed(nudge), self.data), [])

    def test_costs_of_past_years_do_not_jump(self):
        def double(d):
            for c in d['costs']:
                if c['m'] < '2026':
                    c['actual'] *= 2
        self.assertTrue(any('Náklady' in p for p in checks.problems(self.changed(double), self.data)))

    def test_rows_do_not_shrink(self):
        new = self.changed(lambda d: d.update(channels=d['channels'][: len(d['channels']) // 2]))
        self.assertTrue(any('kanálů' in p for p in checks.problems(new, self.data)))

    def test_gap_in_the_main_market_fails_even_when_forced(self):
        def gap(d):
            next(r for r in d['months'] if r['m'] == '2025-06' and r['market'] == CZ)['revenue'] = None
        found = checks.problems(self.changed(gap), self.data, force=True)
        self.assertEqual(len(found), 1)
        self.assertIn('2025-06', found[0])

    def test_empty_part_fails(self):
        self.assertTrue(checks.problems(self.changed(lambda d: d.update(days=[])), None))

    def test_too_big_for_a_document(self):
        new = self.changed(lambda d: d.update(channels=d['channels'] * 60))
        self.assertTrue(any('moc velká' in p for p in checks.problems(new, None)))


if __name__ == '__main__':
    unittest.main()
