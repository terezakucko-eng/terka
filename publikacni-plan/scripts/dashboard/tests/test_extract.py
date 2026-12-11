"""The extraction on synthetic workbooks: what wins where, how it follows the calendar, and that a changed layout stops it."""
import datetime as dt
import re
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import extract  # noqa: E402
import fixtures as fx  # noqa: E402

CZ, SK, HU = 'Růžový Slon CZ', 'Růžový Slon SK', 'Růžový Slon HU'


def built(today=dt.date(2026, 12, 3), history_through=None, **options):
    with tempfile.TemporaryDirectory() as tmp:
        return extract.build(fx.make(tmp, today, **options), history_through=history_through)[:2]


def by(rows, *key):
    return {tuple(r[k] for k in key): r for r in rows}


class Default(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data, cls.report = built()
        cls.months = by(cls.data['months'], 'm', 'market')
        cls.days = by(cls.data['days'], 'd', 'market')
        cls.costs = by(cls.data['costs'], 'm', 'market', 'tag', 'line')

    def test_dates_follow_the_data(self):
        self.assertEqual(self.data['asOf'], '2026-12-01')            # the snapshot of 3 Dec holds 2 Dec only half invoiced
        self.assertEqual(self.data['closedThrough'], '2026-10')
        self.assertEqual(self.data['lastMonth'], '2026-11')
        self.assertEqual(self.report['historyThrough'], '2026-10')

    def test_no_month_before_the_start(self):
        self.assertEqual(min(m for m, _ in self.months), extract.START)
        self.assertEqual(min(c['m'] for c in self.data['channels']), extract.START)

    def test_power_bi_wins_for_its_markets(self):
        row = self.months[('2026-11', CZ)]
        self.assertEqual((row['revenue'], row['goods']), (fx.month_revenue('RS CZ', '2026-11'), False))
        self.assertEqual((row['sessions'], row['orders']), (fx.estimated('RS CZ', fx.month_visits('RS CZ', '2026-11')), fx.month_orders('RS CZ', '2026-11')))   # Power BI's estimate of all visits
        self.assertEqual(row['target'], fx.month_target('RS CZ', '2026-11'))

    def test_closed_month_replaces_goods_only_revenue(self):
        row = self.months[('2026-05', HU)]
        self.assertEqual((row['revenue'], row['goods']), (fx.month_revenue('SE HU', '2026-05'), False))
        self.assertEqual((row['sessions'], row['orders']), (fx.month_visits('SE HU', '2026-05'), fx.month_orders('SE HU', '2026-05')))   # still from the history
        self.assertEqual(row['target'], fx.month_target('SE HU', '2026-05'))

    def test_month_after_the_closed_ones_comes_from_its_tabs(self):
        row = self.months[('2026-11', HU)]
        self.assertEqual((row['revenue'], row['goods']), (fx.month_revenue('SE HU', '2026-11'), False))
        self.assertEqual((row['sessions'], row['orders']), (fx.month_visits('SE HU', '2026-11'), fx.month_orders('SE HU', '2026-11')))   # daily numbers added up

    def test_running_month_has_a_target_only(self):
        row = self.months[('2026-12', CZ)]
        self.assertIsNone(row['revenue'])
        self.assertEqual(row['target'], fx.month_target('RS CZ', '2026-12'))                  # not the 1 of the backup tab

    def test_history_is_goods_only_until_something_better_exists(self):
        early = self.months[('2025-03', HU)]
        self.assertEqual((early['revenue'], early['goods']), (round(0.9 * fx.month_revenue('SE HU', '2025-03')), True))
        summer = self.months[('2025-08', HU)]                                                  # last year's days add up to it
        self.assertEqual((summer['revenue'], summer['goods']), (sum(fx.last_year_revenue('SE HU', d) for d in fx.month_days('2025-08')), False))

    def test_businesses_without_an_eshop(self):
        self.assertEqual(self.months[('2026-10', 'Flagranti CZ')]['revenue'], 60000)
        self.assertTrue(self.months[('2026-10', 'Flagranti CZ')]['goods'])
        self.assertNotIn(('2026-11', 'Flagranti CZ'), self.months)                             # the model's later rows are a plan
        self.assertIsNone(self.months[('2026-10', 'B2B')]['sessions'])
        self.assertIsNone(self.months[('2026-10', 'Prodejny')]['sessions'])

    def test_channels(self):
        rows = [c for c in self.data['channels'] if c['m'] == '2026-11' and c['market'] == SK]
        self.assertEqual(sorted(c['channel'] for c in rows), ['Brand search', 'Direct', 'Google Ads'])
        brand = next(c for c in rows if c['channel'] == 'Brand search')
        self.assertEqual((brand['brand'], brand['group']), (True, 'Paid'))
        self.assertEqual(brand['revenue'], round(0.3 * fx.month_revenue('RS SK', '2026-11')))
        self.assertEqual(brand['cost'], round(0.02 * fx.month_revenue('RS SK', '2026-11')))
        self.assertEqual(len([c for c in self.data['channels'] if c['m'] <= '2026-11']), 23 * 3 * 2)

    def test_running_month_has_channels_from_the_daily_sheet(self):
        self.assertEqual(self.data['runningThrough'], '2026-12-01')
        rows = by([c for c in self.data['channels'] if c['m'] == '2026-12'], 'market', 'channel')
        self.assertEqual({market for market, _ in rows}, set(extract.MARKET.values()))           # every market, not only Power BI's two
        self.assertEqual(sorted(ch for market, ch in rows if market == CZ), ['Brand organic', 'Direct', 'Google ads sea', 'Ostatní performance'])   # nothing for a channel with zeros
        day = dt.date(2026, 12, 1)
        revenue, visits, orders = fx.day_revenue('RS CZ', day), fx.day_visits('RS CZ', day), fx.day_orders('RS CZ', day)
        brand = rows[(CZ, 'Brand organic')]                                                     # two rows of the sheet under the name Power BI uses
        self.assertEqual((brand['group'], brand['brand']), ('Brand & Direct', True))
        self.assertEqual((brand['revenue'], brand['orders'], brand['cost']), (round(0.3 * revenue), round(0.3 * orders), 0))
        self.assertEqual(brand['sessions'], round(fx.estimated('RS CZ', 0.3 * visits)))            # measured in the sheet, here on Power BI's scale
        self.assertEqual(rows[(CZ, 'Direct')]['group'], 'Direct')                               # a channel Power BI knows keeps its group
        ads = rows[(HU, 'Google ads sea')]
        self.assertEqual((ads['group'], ads['brand']), ('Paid', False))
        self.assertEqual((ads['sessions'], ads['cost']), (round(0.4 * fx.day_visits('SE HU', day)), round(0.1 * fx.day_revenue('SE HU', day))))
        self.assertEqual(rows[(CZ, 'Ostatní performance')]['cost'], round(0.01 * revenue))
        self.assertAlmostEqual(sum(c['revenue'] for (market, _), c in rows.items() if market == CZ), revenue, delta=2)   # adds up to the day's revenue

    def test_days(self):
        self.assertEqual(self.report['dailyMonths'], ['2026-11', '2026-12'])                   # October is in the log from its 22nd only
        self.assertEqual(len(self.data['days']), (30 + 31) * 9)
        settled = self.days[('2026-12-01', CZ)]
        self.assertEqual(settled, {'d': '2026-12-01', 'market': CZ, 'revenue': 1001, 'plan': 1100, 'lastYear': 902, 'lastYearDate': 901, 'sessions': 402, 'orders': 20})   # 201 measured, by the consent factor of the last month Power BI has
        fresh = self.days[('2026-12-02', CZ)]                                                  # a day old: invoices still coming in
        self.assertEqual((fresh['revenue'], fresh['sessions'], fresh['orders'], fresh['plan'], fresh['lastYear']), (None, None, None, 1100, 903))
        ahead = self.days[('2026-12-31', HU)]
        self.assertEqual((ahead['revenue'], ahead['plan'], ahead['lastYear']), (None, 1300, 900 + 200 + 1))

    def test_days_carry_last_year_by_weekday_and_by_date(self):
        day = self.days[('2026-11-01', SK)]                                                    # a Sunday
        self.assertEqual(day['lastYear'], fx.last_year_revenue('RS SK', dt.date(2025, 11, 2)))      # the Sunday a year before
        self.assertEqual(day['lastYearDate'], fx.last_year_revenue('RS SK', dt.date(2025, 11, 1)))  # 1 November, a Saturday
        self.assertEqual(extract.same_date('2028-02-29'), '2027-02-28')
        self.assertEqual(extract.same_weekday('2028-02-29'), '2027-03-02')

    def test_costs(self):
        ads = self.costs[('2026-01', CZ, 'Performance', 'Google Ads')]
        self.assertEqual((ads['actual'], ads['plan'], ads['forecast']), (fx.cost(0, 1, 3), fx.cost(0, 1, 1), fx.cost(0, 1, 2)))
        before = self.costs[('2025-01', CZ, 'Performance', 'Google Ads')]
        self.assertEqual((before['actual'], before['plan'], before['forecast']), (fx.cost(0, 1, 0), None, None))
        self.assertEqual(self.costs[('2026-12', CZ, 'Performance', 'Google Ads')]['actual'], 0)   # not booked yet
        self.assertIn(('2026-03', 'Růžový Slon', 'Brand', 'TV'), self.costs)
        self.assertIn(('2026-03', '', 'Ostatní', 'IT a licence'), self.costs)                  # shared by the brands
        self.assertIn(('2026-03', 'Kondomshop CZ', 'Performance', 'Srovnávače'), self.costs)

    def test_running_month_costs_carry_ad_spend_so_far(self):
        revenue = fx.day_revenue('RS CZ', dt.date(2026, 12, 1))
        ads = self.costs[('2026-12', CZ, 'Performance', 'Google Ads')]                          # next to what the finance plan has for the line
        self.assertEqual((ads['actual'], ads['plan'], ads['spend']), (0, fx.cost(0, 12, 1), round(0.1 * revenue)))
        other = self.costs[('2026-12', CZ, 'Performance', 'Ostatní performance')]               # a line the finance plan does not have
        self.assertEqual((other['actual'], other['plan'], other['forecast'], other['spend']), (0, 0, 0, round(0.01 * revenue)))
        self.assertIn(('2026-12', HU, 'Performance', 'Google Ads'), self.costs)                 # every market of the daily sheet
        self.assertNotIn('spend', self.costs[('2026-11', CZ, 'Performance', 'Google Ads')])     # a whole month: the books say what it cost
        self.assertNotIn('spend', self.costs[('2026-12', 'Růžový Slon', 'Brand', 'TV')])        # no ad system behind it

    def test_costs_take_each_year_from_its_own_tab(self):
        self.assertEqual(self.report['costYears'], [2026, 2027])
        self.assertEqual(self.costs[('2026-01', CZ, 'Performance', 'Google Ads')]['actual'], fx.cost(0, 1, 3))   # not the copy in the 2027 tab
        ahead = self.costs[('2027-02', 'Prodejny', 'Brand', 'Billboardy')]
        self.assertEqual((ahead['actual'], ahead['plan']), (0, fx.cost(5, 2, 1)))
        self.assertFalse([c for c in self.data['costs'] if c['line'] == 'Ostatní režie'])       # projects below the total stay out
        self.assertEqual(len(self.data['costs']), len(self.costs))

    def test_cost_lines_come_from_the_description(self):
        project = 'MKT_TV, rádio, Outdoor'
        self.assertEqual(extract.line_of(project, 'Kino', 'Brand'), 'Kino')
        self.assertEqual(extract.line_of(project, 'Reklama v kině - multiplexy', 'Brand'), 'Kino')
        self.assertEqual(extract.line_of(project, 'Kino (dřív v billboardech)', 'Brand'), 'Kino')   # its own line, whatever it was booked under
        self.assertEqual(extract.line_of(project, 'Billboardy', 'Brand'), 'Billboardy')
        self.assertEqual(extract.line_of(project, 'Rádio - náklady na výrobu spotů', 'Brand'), 'Rádio')
        self.assertEqual(extract.line_of(project, 'Kinetický stojan, bikiny', 'Brand'), 'Ostatní brand')   # "kin" as a part of a word is not a cinema
        self.assertEqual(extract.line_of(project, 'Náklady na výrobu TV spotů', 'Ostatní'), 'Výroba spotů')

    def test_sources_describe_the_files(self):
        self.assertEqual([s['range'] for s in self.data['sources']], ['1/2025–11/2026', '1/2025–10/2026', '1/2025–12/2027', '1. 11. 2026–1. 12. 2026'])
        self.assertTrue(all(s['name'] and s['what'] for s in self.data['sources']))
        self.assertNotIn('updated', self.data['sources'][0])
        with tempfile.TemporaryDirectory() as tmp:
            data, _, _ = extract.build(fx.make(tmp), names={'avengers': 'Moje tabulka'}, updated={'avengers': '2026-12-03'})
        self.assertEqual((data['sources'][3]['name'], data['sources'][3]['updated']), ('Moje tabulka', '2026-12-03'))


    def test_invoices_keep_what_assigning_costs_needs(self):
        invoices = self.data['invoices']
        self.assertEqual(sorted(invoices), ['2024', '2025', '2026'])
        self.assertEqual(invoices['2026'][1], ['FP-1002/2026~11', 'FP-1002/2026', '2026-11-20', '2026-11', 'Billboardy', 'Plochy Vzor', 'Billboardy Vánoce', 60000])
        ids = [r[0] for r in invoices['2026']]
        self.assertEqual(len(ids), len(set(ids)))                                    # a document split into rows or months keeps one id per part
        self.assertIn('FP-1002/2026~11~2', ids)
        self.assertEqual([r[2:4] for r in invoices['2026'] if r[1] == 'FP-0900/2026'], [['', '2026-11'], ['', '2026-12']])   # no day of supply: the booked month stands
        self.assertEqual(invoices['2026'][0][7], 400000)                              # whole crowns
        self.assertFalse(any(r[1] in ('FP-1003/2026', 'FP-1004/2026') for r in invoices['2026']))   # credit notes and empty amounts are left out

    def test_missing_invoice_tab_does_not_stop_the_dashboard(self):
        data, report = built(invoice_head=None)
        self.assertIsNone(data['invoices'])
        self.assertTrue(any('invoices' in n for n in report['notes']))
        self.assertTrue(data['costs'])


class Calendar(unittest.TestCase):
    def test_a_month_counts_once_its_last_day_settled(self):
        data, _ = built(dt.date(2027, 1, 1))                                                   # 30 Dec is the newest settled day
        self.assertEqual((data['asOf'], data['lastMonth']), ('2026-12-30', '2026-11'))
        self.assertIsNone(by(data['months'], 'm', 'market')[('2026-12', CZ)]['revenue'])
        self.assertEqual(sorted({d['d'][:7] for d in data['days']}), ['2026-11', '2026-12'])

    def test_new_year_without_fresh_power_bi(self):
        data, report = built(dt.date(2027, 1, 3))
        months = by(data['months'], 'm', 'market')
        self.assertEqual((data['asOf'], data['lastMonth'], data['closedThrough']), ('2027-01-01', '2026-12', '2026-10'))
        december = months[('2026-12', CZ)]                                                     # Power BI ends in November: the daily sheet carries on
        self.assertEqual(december['revenue'], fx.month_revenue('RS CZ', '2026-12'))
        self.assertEqual((december['sessions'], december['orders']), (fx.estimated('RS CZ', fx.month_visits('RS CZ', '2026-12')), fx.month_orders('RS CZ', '2026-12')))
        channels = by(data['channels'], 'm', 'market', 'channel')                               # and so do its channels: December whole, January so far
        self.assertEqual(data['runningThrough'], '2027-01-01')
        self.assertEqual(channels[('2026-12', CZ, 'Direct')]['revenue'], round(0.3 * fx.month_revenue('RS CZ', '2026-12')))
        self.assertEqual(channels[('2027-01', CZ, 'Direct')]['revenue'], round(0.3 * fx.day_revenue('RS CZ', dt.date(2027, 1, 1))))
        self.assertEqual(months[('2027-01', CZ)]['target'], fx.month_target('RS CZ', '2027-01'))
        self.assertEqual(report['dailyMonths'], ['2026-11', '2026-12', '2027-01'])
        day = by(data['days'], 'd', 'market')[('2027-01-01', CZ)]
        self.assertEqual((day['revenue'], day['lastYear']), (1001, 902))                       # 364 days back: the same weekday

    def test_power_bi_month_still_running_is_ignored(self):
        data, _ = built(through='2026-12')
        self.assertIsNone(by(data['months'], 'm', 'market')[('2026-12', CZ)]['revenue'])
        december = {c['channel'] for c in data['channels'] if c['m'] == '2026-12'}                # its channels are the daily sheet's, counted through a known day
        self.assertIn('Google ads sea', december)
        self.assertNotIn('Brand search', december)

    def test_power_bi_month_loaded_halfway_is_left_out(self):
        data, report = built(partial='2026-11')
        row = by(data['months'], 'm', 'market')[('2026-11', CZ)]
        self.assertEqual(row['revenue'], fx.month_revenue('RS CZ', '2026-11'))                 # from the daily sheet instead
        self.assertEqual(row['sessions'], fx.estimated('RS CZ', fx.month_visits('RS CZ', '2026-11')))   # the factor holds even for a month left out
        self.assertEqual({c['channel'] for c in data['channels'] if c['m'] == '2026-11' and c['market'] == CZ},
                         {'Brand organic', 'Direct', 'Google ads sea', 'Ostatní performance'})  # channels from the daily sheet instead, too
        self.assertEqual(report['powerBiThrough'], '2026-10')
        self.assertTrue(report['notes'])


    def test_channels_wait_for_the_first_settled_day_of_a_month(self):
        data, _ = built(dt.date(2026, 12, 2))                                                  # 30 Nov is the newest settled day
        self.assertEqual(data['runningThrough'], '')
        self.assertFalse([c for c in data['channels'] if c['m'] == '2026-12'])

    def test_month_without_channel_tabs_has_no_channels(self):
        data, _ = built(drop_tabs=('2026_12 Kanály výpočet',))
        self.assertEqual(data['runningThrough'], '')
        self.assertFalse([c for c in data['channels'] if c['m'] == '2026-12'])


class Layout(unittest.TestCase):
    def fails(self, source, word, **options):
        with self.assertRaises(extract.LayoutError) as caught:
            built(**options)
        self.assertEqual(caught.exception.source, source)
        self.assertIn(word, caught.exception.message)

    def test_renamed_column(self):
        self.fails('avengers', 'Tržba', rename={'Tržba': 'Obrat'})

    def test_missing_tab(self):
        self.fails('avengers', 'Loni po dnech', drop_tabs=('Loni po dnech',))

    def test_daily_tab_without_visits(self):
        self.fails('avengers', 'SKUTEČNOST NÁVŠTĚV', plain_curves=('2026-10', '2026-11'))      # fine for October, the history covers it

    def test_channels_that_do_not_add_up(self):
        self.fails('avengers', 'TOTAL', channel_total_off=5000)

    def test_channel_inputs_without_sessions(self):
        self.fails('avengers', 'Sessions MTD', rename={'Sessions MTD (měřené = GA Sessions est × poměr)': 'Návštěvy'})

    def test_costs_that_do_not_add_up(self):
        self.fails('finplan', 'MKT TOTAL', total_off=5000)

    def test_history_without_its_end(self):
        self.fails('drivers', 'Legend', legend=False)
        data, report = built(legend=False, history_through='2026-10')                          # the setting can say it instead
        self.assertEqual(report['historyThrough'], '2026-10')
        self.assertIn(('2026-10', 'Flagranti CZ'), by(data['months'], 'm', 'market'))

    def test_messages_carry_no_numbers(self):
        for options in ({'rename': {'Tržba': 'Obrat'}}, {'total_off': 5000}, {'legend': False}, {'channel_total_off': 5000}):
            with self.assertRaises(extract.LayoutError) as caught:
                built(**options)
            self.assertNotRegex(re.sub(r'„[^“]*“', '', str(caught.exception)), r'\d')              # the log is public: tab names and labels only


if __name__ == '__main__':
    unittest.main()
