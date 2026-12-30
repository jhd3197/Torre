"""The mini-games' record: .venv/Scripts/python -m unittest test_minigames -v"""
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

from torre.learning import lessons, minigames, story
from torre.server import api_training, studio
from torre.server.routes import Request

NOW = datetime(2026, 12, 30, 12, tzinfo=timezone.utc)
LONG = timedelta(minutes=10)


class RecordTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.path = Path(self.tmp.name) / minigames.FILE
        self.state = minigames.load_state(self.path)

    def play(self, now=NOW, after=LONG, **result):
        run = minigames.start(self.state, now - after)['id']
        return minigames.finish(self.state, {'id': run, 'kind': 'mix', 'solved': 0, **result}, now)

    def test_a_new_player_has_an_empty_record(self):
        self.assertEqual(minigames.view(self.state, NOW), {
            'day': '2026-12-30', 'best': 0, 'today': 0, 'games': {}, 'rounds': {'paid': 0, 'limit': 3, 'xp': 10}})

    def test_a_mix_pays_from_five_boards_on_and_keeps_the_best(self):
        result, xp = self.play(solved=4)
        self.assertEqual((xp, result['earned'], result['best'], result['newBest']), (0, 0, 4, True))
        result, xp = self.play(solved=9)
        self.assertEqual((xp, result['best'], result['rounds']['paid']), (10, 9, 1))
        result, xp = self.play(solved=6)
        self.assertEqual((xp, result['best'], result['newBest']), (10, 9, False))

    def test_only_three_rounds_a_day_pay_and_the_next_day_starts_anew(self):
        self.assertEqual([self.play(solved=8)[1] for _ in range(5)], [10, 10, 10, 0, 0])
        self.assertEqual(self.play(now=NOW + timedelta(days=1), solved=8)[1], 10)
        self.assertEqual(minigames.view(self.state, NOW + timedelta(days=1))['rounds']['paid'], 1)

    def test_a_round_counts_once(self):
        run = minigames.start(self.state, NOW - LONG)['id']
        payload = {'id': run, 'kind': 'mix', 'solved': 7}
        first, xp = minigames.finish(self.state, payload, NOW)
        again, nothing = minigames.finish(self.state, payload, NOW)
        self.assertEqual((xp, nothing), (10, 0))
        self.assertEqual(first, again)
        self.assertEqual(again['rounds']['paid'], 1)

    def test_a_round_that_was_not_started_or_is_too_fast_is_refused(self):
        with self.assertRaises(ValueError):
            minigames.finish(self.state, {'id': 'made-up', 'kind': 'mix', 'solved': 7}, NOW)
        with self.assertRaises(ValueError):
            self.play(after=timedelta(seconds=10), solved=40)
        for wrong in ({'solved': -1}, {'solved': True}, {'solved': '9'}, {'kind': 'other'}, {'kind': 'game', 'game': '../x', 'level': 1, 'stars': 3},
                      {'kind': 'game', 'game': 'rook-race', 'level': 11, 'stars': 3}, {'kind': 'game', 'game': 'rook-race', 'level': 1, 'stars': 4}):
            with self.subTest(wrong), self.assertRaises(ValueError):
                self.play(**wrong)
        self.assertEqual(minigames.view(self.state, NOW)['rounds']['paid'], 0)

    def test_the_mix_of_the_day_has_its_own_best(self):
        result, _ = self.play(kind='today', day='2026-12-30', solved=12)
        self.assertEqual((result['today'], result['best'], result['newBest']), (12, 0, True))
        late, _ = self.play(kind='today', day='2026-12-29', solved=20)
        self.assertEqual((late['today'], late['newBest']), (12, False))
        self.assertEqual(minigames.view(self.state, NOW + timedelta(days=1))['today'], 0)

    def test_a_level_keeps_its_most_stars(self):
        result, xp = self.play(kind='game', game='rook-race', level=3, stars=2, solved=5)
        self.assertEqual((result['games'], xp, result['newBest']), ({'rook-race': [0, 0, 2]}, 10, True))
        result, xp = self.play(kind='game', game='rook-race', level=3, stars=1, solved=5)
        self.assertEqual((result['games'], xp, result['newBest']), ({'rook-race': [0, 0, 2]}, 10, False))
        result, xp = self.play(kind='game', game='rook-race', level=1, stars=0, solved=2)
        self.assertEqual((result['games'], xp), ({'rook-race': [0, 0, 2]}, 0))

    def test_the_day_remembers_which_rounds_went_well(self):
        self.play(solved=4)
        self.play(solved=5)
        self.play(kind='today', day='2026-12-30', solved=9)
        self.play(kind='today', day='2026-12-29', solved=9)
        self.play(kind='game', game='rook-race', level=1, stars=1, solved=5)
        self.play(kind='game', game='way-out', level=1, stars=0, solved=2)
        self.assertEqual(list(self.state['day']['done'].values()), ['mix', 'today', 'mix', 'rook-race'])
        for _ in range(minigames.DONE_KEPT):
            self.play(solved=6)
        self.assertEqual(len(self.state['day']['done']), minigames.DONE_KEPT)
        self.play(now=NOW + timedelta(days=1), solved=6)
        self.assertEqual(len(self.state['day']['done']), 1)

    def test_rounds_that_were_left_do_not_pile_up(self):
        for i in range(60):
            minigames.start(self.state, NOW + timedelta(seconds=i))
        self.assertLessEqual(len(self.state['open']), minigames.OPEN_RUNS)
        minigames.start(self.state, NOW + timedelta(days=2))
        self.assertEqual(len(self.state['open']), 1)

    def test_a_broken_file_starts_over(self):
        self.path.write_text('{"games": 3, "best": "x"', encoding='utf-8')
        self.assertEqual(minigames.view(minigames.load_state(self.path), NOW)['best'], 0)


class RouteTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.data = Path(self.tmp.name)
        studio.use_data_dir(self.data)
        self.now = NOW
        real = lessons.now_utc
        self.addCleanup(setattr, lessons, 'now_utc', real)
        lessons.now_utc = lambda: self.now

    def test_a_round_reaches_the_profile(self):
        run = api_training.minigames_start(Request('POST', '/api/minigames/start'))['id']
        self.now += timedelta(minutes=2)
        body = {'id': run, 'kind': 'mix', 'solved': 11}
        result = api_training.minigames_finish(Request('POST', '/api/minigames/finish', payload=body))
        self.assertEqual((result['earned'], result['best']), (10, 11))
        api_training.minigames_finish(Request('POST', '/api/minigames/finish', payload=body))
        self.assertEqual(story.load_profile(self.data / 'profile.json')['xp'], 10)
        self.assertEqual(api_training.minigames_record(Request('GET', '/api/minigames'))['rounds']['paid'], 1)


if __name__ == '__main__':
    unittest.main()
