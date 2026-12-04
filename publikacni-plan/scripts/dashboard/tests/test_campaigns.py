"""Campaign numbers counted from the daily data: which days and markets count, and what survives a later run."""
import datetime as dt
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import campaigns  # noqa: E402
import extract  # noqa: E402
import fixtures as fx  # noqa: E402

CZ, SK, HU = 'Růžový Slon CZ', 'Růžový Slon SK', 'Růžový Slon HU'
CODE = {CZ: 'RS CZ', SK: 'RS SK', HU: 'SE HU'}
AS_OF = '2026-12-01'


def campaign(key, first, last, domains=(CZ, SK), kind='Hlavní kampaň'):
    return {'id': key, 'type': kind, 'from': first, 'to': last, 'domains': list(domains)}


def days(first: str, last: str):
    return list(fx.dates(dt.date.fromisoformat(first), dt.date.fromisoformat(last)))


def total(value, markets, first, last, back=0):
    return sum(value(CODE[m], d - dt.timedelta(days=back)) for m in markets for d in days(first, last))


class Counting(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with tempfile.TemporaryDirectory() as tmp:
            data, _, cls.known = extract.build(fx.make(tmp))        # the morning of 3 December 2026
        assert data['asOf'] == AS_OF

    def one(self, c):
        return campaigns.results([c], self.known, AS_OF).get(c['id'])

    def test_finished_campaign_has_everything(self):
        r = self.one(campaign('bf', '2026-11-16', '2026-11-30'))
        span = ([CZ, SK], '2026-11-16', '2026-11-30')
        self.assertEqual(r, {
            'from': '2026-11-16', 'to': '2026-11-30', 'through': '2026-11-30', 'markets': [CZ, SK], 'missing': [],
            'revenue': total(fx.day_revenue, *span), 'orders': total(fx.day_orders, *span), 'sessions': total(fx.day_visits_estimated, *span),
            'plan': total(fx.day_plan, *span), 'lastYear': total(fx.last_year_revenue, *span, back=364),
        })

    def test_running_campaign_counts_settled_days_only(self):
        r = self.one(campaign('advent', '2026-11-25', '2026-12-24', [CZ]))
        self.assertEqual((r['through'], r['to']), (AS_OF, '2026-12-24'))
        self.assertEqual(r['revenue'], total(fx.day_revenue, [CZ], '2026-11-25', AS_OF))     # 2 December is a day old and still half invoiced
        self.assertEqual(r['orders'], total(fx.day_orders, [CZ], '2026-11-25', AS_OF))

    def test_campaign_that_has_not_started_has_nothing(self):
        self.assertIsNone(self.one(campaign('silvestr', '2026-12-02', '2026-12-31')))
        self.assertIsNone(self.one(campaign('valentyn', '2027-02-01', '2027-02-14')))

    def test_last_years_campaign_has_its_revenue_only(self):
        r = self.one(campaign('loni', '2025-11-17', '2025-11-30'))
        self.assertEqual(r['revenue'], total(fx.last_year_revenue, [CZ, SK], '2025-11-17', '2025-11-30'))
        self.assertEqual([r[k] for k in campaigns.OPTIONAL], [None, None, None, None])

    def test_days_before_the_daily_tabs_have_no_visits(self):
        r = self.one(campaign('podzim', '2026-10-22', '2026-10-28'))                         # in the log, but October has the older tab
        self.assertEqual(r['revenue'], total(fx.day_revenue, [CZ, SK], '2026-10-22', '2026-10-28'))
        self.assertEqual(r['plan'], total(fx.day_plan, [CZ, SK], '2026-10-22', '2026-10-28'))
        self.assertEqual((r['orders'], r['sessions']), (None, None))

    def test_a_single_missing_day_means_no_numbers(self):
        self.assertIsNone(self.one(campaign('rijen', '2026-10-21', '2026-10-28')))           # the log begins a day later
        self.assertIsNone(self.one(campaign('jaro', '2026-03-01', '2026-03-10')))

    def test_market_without_daily_data_is_named(self):
        r = self.one(campaign('vse', '2026-11-16', '2026-11-30', [CZ, 'Flagranti CZ', HU]))
        self.assertEqual((r['markets'], r['missing']), ([CZ, HU], ['Flagranti CZ']))
        self.assertEqual(r['revenue'], total(fx.day_revenue, [CZ, HU], '2026-11-16', '2026-11-30'))
        self.assertIsNone(self.one(campaign('flagranti', '2026-11-16', '2026-11-30', ['Flagranti CZ'])))

    def test_no_domains_means_every_market(self):
        r = self.one(campaign('vsude', '2026-11-16', '2026-11-16', []))
        self.assertEqual((len(r['markets']), r['missing']), (len(fx.CODES), []))
        self.assertEqual(r['revenue'], sum(fx.day_revenue(code, dt.date(2026, 11, 16)) for code in fx.CODES))

    def test_only_campaigns_with_sane_dates_count(self):
        for c in (campaign('den', '2026-11-17', '2026-11-17', kind=campaigns.SIGNIFICANT_DAY), campaign('', '2026-11-16', '2026-11-30'),
                  campaign('naopak', '2026-11-30', '2026-11-16'), campaign('rok', '2025-11-01', '2026-11-30'), campaign('bez', '', ''),
                  campaign('datum', '16. 11. 2026', '30. 11. 2026'), {'id': 'holy', 'type': 'Hlavní kampaň', 'from': '2026-11-16', 'to': '2026-11-30'}):
            self.assertFalse(campaigns.usable(c), c)
            self.assertEqual(campaigns.results([c], self.known, AS_OF), {})


class Merging(unittest.TestCase):
    BF = campaign('bf', '2026-11-16', '2026-11-30')

    def record(self, **over):
        return {'from': '2026-11-16', 'to': '2026-11-30', 'through': '2026-11-30', 'markets': [CZ, SK], 'missing': [],
                'revenue': 100, 'orders': 10, 'sessions': 50, 'plan': 90, 'lastYear': 80, **over}

    def merged(self, fresh, stored, plan=None):
        return campaigns.merge(fresh, stored, [self.BF] if plan is None else plan)

    def test_fresh_numbers_replace_the_stored_ones(self):
        self.assertEqual(self.merged({'bf': self.record(revenue=120)}, {'bf': self.record()}), {'bf': self.record(revenue=120)})

    def test_campaign_out_of_reach_keeps_what_was_counted(self):
        self.assertEqual(self.merged({}, {'bf': self.record()}), {'bf': self.record()})

    def test_changed_or_deleted_campaign_loses_its_old_numbers(self):
        stored = {'bf': self.record()}
        self.assertEqual(self.merged({}, stored, [campaign('bf', '2026-11-17', '2026-11-30')]), {})
        self.assertEqual(self.merged({}, stored, [campaign('bf', '2026-11-16', '2026-11-30', [CZ])]), {})
        self.assertEqual(self.merged({}, stored, [campaign('bf', '2026-11-16', '2026-11-30', [CZ, SK, HU])]), {})
        self.assertEqual(self.merged({}, stored, []), {})
        self.assertEqual(self.merged({}, stored, [campaign('bf', '2026-11-16', '2026-11-30', kind=campaigns.SIGNIFICANT_DAY)]), {})

    def test_campaign_for_every_market_keeps_its_numbers(self):
        everywhere = campaign('bf', '2026-11-16', '2026-11-30', [])
        self.assertEqual(self.merged({}, {'bf': self.record()}, [everywhere]), {'bf': self.record()})

    def test_details_the_source_lost_are_kept(self):
        fresh = {'bf': self.record(revenue=120, orders=None, sessions=None)}
        self.assertEqual(self.merged(fresh, {'bf': self.record()}), {'bf': self.record(revenue=120)})
        longer = {'bf': self.record(through='2026-11-30', orders=None)}                      # another day was counted: old details no longer fit
        self.assertEqual(self.merged(longer, {'bf': self.record(through='2026-11-29')}), longer)

    def test_fewer_markets_do_not_replace_more(self):
        fresh = {'bf': self.record(markets=[CZ], missing=[SK], revenue=60)}
        self.assertEqual(self.merged(fresh, {'bf': self.record()}), {'bf': self.record()})
        self.assertEqual(self.merged({'bf': self.record()}, {'bf': fresh['bf']}), {'bf': self.record()})

    def test_damaged_stored_data_are_ignored(self):
        for stored in (None, [], 'x', {'bf': None}, {'bf': {'from': '2026-11-16'}}, {'bf': self.record(revenue='moc')}, {'bf': self.record(markets=[])},
                       {'bf': self.record(markets=[CZ, 7])}, {'bf': self.record(missing=[None])}, {'bf': self.record(orders='10')}, {'bf': self.record(through='včera')}):
            self.assertEqual(self.merged({}, stored), {}, stored)
            self.assertEqual(self.merged({'bf': self.record()}, stored), {'bf': self.record()}, stored)

    def test_result_is_sorted_by_campaign(self):
        plan = [campaign('b', '2026-11-16', '2026-11-30'), campaign('a', '2026-11-16', '2026-11-30')]
        self.assertEqual(list(campaigns.merge({'b': self.record(), 'a': self.record()}, {}, plan)), ['a', 'b'])


if __name__ == '__main__':
    unittest.main()
