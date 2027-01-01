"""Points for going over your own game: .venv/Scripts/python -m unittest test_game_reviews -v"""
import json
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

from torre.learning import game_reviews, lessons, story
from torre.server import api_board, studio
from torre.server.routes import BadRequest, NotFound, Request

NOW = datetime(2026, 12, 30, 12, tzinfo=timezone.utc)
MOVES = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'd2d3', 'd7d6']


class RecordTests(unittest.TestCase):
    def setUp(self):
        self.state = {'paid': [], 'day': {}}

    def finish(self, game_id, now=NOW, moves=MOVES):
        return game_reviews.finish(self.state, {'id': game_id, 'moves': moves}, now)

    def test_a_game_pays_once(self):
        self.assertEqual(self.finish('a'), ({'points': 10, 'paid': True, 'earned': 10}, 10))
        self.assertEqual(self.finish('a'), ({'points': 10, 'paid': True, 'earned': 0}, 0))
        self.assertEqual(self.finish('a', NOW + timedelta(days=9))[1], 0)

    def test_three_games_a_day_pay(self):
        self.assertEqual([self.finish(name)[1] for name in 'abcd'], [10, 10, 10, 0])
        self.assertEqual(game_reviews.view(self.state, {'id': 'd', 'moves': MOVES}, NOW), {'points': 0, 'paid': False})
        self.assertEqual(self.finish('d', NOW + timedelta(days=1))[1], 10)

    def test_a_game_given_up_at_once_pays_nothing(self):
        self.assertEqual(self.finish('a', moves=MOVES[:7]), ({'points': 0, 'paid': False, 'earned': 0}, 0))


class RouteTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.data = Path(self.tmp.name)
        studio.use_data_dir(self.data)
        real = lessons.now_utc
        self.addCleanup(setattr, lessons, 'now_utc', real)
        lessons.now_utc = lambda: NOW
        (self.data / 'played.jsonl').write_text(json.dumps({'id': 'g1', 'moves': MOVES, 'user_color': 'white'}) + '\n', encoding='utf-8')

    def reviewed(self, payload):
        return api_board.played_reviewed(Request('POST', '/api/played/reviewed', payload=payload))

    def test_the_points_reach_the_profile_once(self):
        self.assertEqual(self.reviewed({'gameId': 'g1'}), {'points': 10, 'paid': True, 'earned': 10})
        self.assertEqual(self.reviewed({'gameId': 'g1'})['earned'], 0)
        self.assertEqual(story.load_profile(self.data / 'profile.json')['xp'], 10)

    def test_only_a_game_in_the_record_counts(self):
        self.assertRaises(NotFound, self.reviewed, {'gameId': 'nobody'})
        self.assertRaises(BadRequest, self.reviewed, {})


if __name__ == '__main__':
    unittest.main()
