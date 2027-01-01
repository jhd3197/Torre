"""The archive overview is independent of the visible page and its filters."""
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from torre.server import api_board, appdata, studio
from torre.server.routes import BadRequest, Request


def page(method='POST', **params):
    path = '/api/games'
    handler, _ = studio.ROUTES.match(method, path)
    query = {k: [str(v)] for k, v in params.items()} if method == 'GET' else {}
    return handler(Request(method, path, query, params if method == 'POST' else None))


class GameLibraryTests(unittest.TestCase):
    def setUp(self):
        root = tempfile.TemporaryDirectory()
        self.addCleanup(root.cleanup)
        self.enterContext(patch.object(appdata, 'DATA_DIR', Path(root.name)))
        self.path = appdata.DATA_DIR / 'games.jsonl'
        self.games = [{'id': i, 'date': f'2026.10.{i + 1:02}', 'opponent': 'Rook & Pawn' if i < 10 else 'King',
                       'user_result': (1, 0, .5, None)[i % 4], 'pgn': 'private body' * 200}
                      for i in range(28)]
        self.games[16]['user_rating'] = 1450
        self.games[0].update(date='2026.09.17', user_rating=1370)  # Exactly 30 days earlier.
        self.games.append({'id': 28, 'date': '2026.08.30', 'user_rating': 1325, 'user_result': 1})
        self.write()

    def write(self):
        self.path.write_text(''.join(json.dumps(g) + '\n' for g in self.games), encoding='utf-8')

    def test_small_launch_payload_includes_whole_archive_overview(self):
        data = page(limit=6)
        self.assertEqual([g['id'] for g in data['games']], [27, 26, 25, 24, 23, 22])
        self.assertEqual((data['total'], data['matched']), (29, 29))
        overview = data['overview']
        self.assertEqual(overview['counts'], {'win': 8, 'loss': 7, 'draw': 7})
        self.assertEqual(len(overview['form']), 20)
        self.assertEqual([g['id'] for g in overview['form'][:4]], [26, 25, 24, 22])
        self.assertEqual([g['user_rating'] for g in overview['rated']], [1450, 1325])
        self.assertNotIn('private body', json.dumps(data))
        self.assertLess(len(json.dumps(data)), 5000)

    def test_get_compatibility_and_page_boundaries(self):
        full = page('GET')
        self.assertEqual(set(full), {'games', 'engine'})
        self.assertEqual(len(full['games']), 29)
        first = page('GET', limit=6)
        second = page(offset=6, limit=12)
        last = page(offset=18, limit=12)
        self.assertEqual(first['games'] + second['games'] + last['games'], full['games'])
        self.assertNotIn('overview', second)
        self.assertEqual(page(offset=200)['games'], [])

    def test_search_and_result_filters_run_before_the_slice(self):
        data = page(q='ROOK & pawn ', result='loss', offset=1, limit=1)
        self.assertEqual((data['total'], data['matched']), (29, 3))
        self.assertEqual([g['id'] for g in data['games']], [5])
        self.assertEqual(page(result='draw')['matched'], 7)
        self.assertEqual(page(q='absent')['matched'], 0)

    def test_atomic_replacement_with_equal_size_and_time(self):
        before = page()
        timestamp = self.path.stat().st_mtime_ns
        replacement = self.path.with_suffix('.tmp')
        replacement.write_bytes(self.path.read_bytes().replace(b'King', b'Pawn'))
        os.utime(replacement, ns=(timestamp, timestamp))
        replacement.replace(self.path)
        after = page()
        self.assertNotEqual(after['revision'], before['revision'])
        self.assertEqual(after['games'][0]['opponent'], 'Pawn')

    def test_cached_order_is_rebuilt_after_import(self):
        with patch.object(appdata, 'records', wraps=appdata.records) as records:
            old = page()
            page(result='win')
            page(q='rook')
            self.assertEqual(records.call_count, 1)
            self.games.append({'id': 'new', 'date': '2026.11.01', 'user_result': 0})
            self.write()
            fresh = page()
            self.assertEqual(records.call_count, 2)
            self.assertNotEqual(fresh['revision'], old['revision'])
            self.assertEqual(fresh['games'][0]['id'], 'new')
            self.assertEqual(fresh['overview']['counts']['loss'], 8)

    def test_games_against_bots_are_listed_found_and_counted(self):
        game = {'date': '2026.10.28', 'user_color': 'black', 'result': '0-1', 'moves': ['e2e4', 'e7e5', 'g1f3']}
        before = page()
        (appdata.DATA_DIR / 'played.jsonl').write_text('\n'.join(json.dumps(g) for g in (
            {**game, 'id': 'older', 'bot_id': 'granny-rose'},
            {**game, 'id': 'newer', 'bot_id': 'alon', 'bot_name': 'Alon Luz', 'result': '1-0'},
            {'id': 'broken', 'bot_id': 'alon'})), encoding='utf-8')
        data = page()
        self.assertNotEqual(data['revision'], before['revision'])
        # Games finished on the same day as an imported one come first, the latest of them on top.
        self.assertEqual([g['id'] for g in data['games'][:3]], ['newer', 'older', 27])
        self.assertEqual(data['total'], 31)
        self.assertEqual(data['overview']['counts'], {'win': 9, 'loss': 8, 'draw': 7})
        newest = data['games'][0]
        self.assertEqual((newest['opponent'], newest['user_result'], newest['plies'], newest['type']), ('Alon Luz', 0, 3, 'studio'))
        self.assertEqual([g['id'] for g in page(q='granny rose')['games']], ['older'])
        self.assertEqual([g['id'] for g in page(q='alon', result='loss')['games']], ['newer'])
        rose = page(bot='granny-rose')
        self.assertEqual(([g['id'] for g in rose['games']], rose['matched'], rose['total']), (['older'], 1, 31))
        self.assertEqual(rose['counts'], {'win': 1, 'loss': 0, 'draw': 0})
        losses = page(bot='granny-rose', result='loss')
        self.assertEqual((losses['matched'], losses['counts']['win']), (0, 1))
        self.assertEqual(page(bot='granny')['matched'], 0)
        for listed in data['games'][:2]:
            self.assertIn('e4', appdata.game_record(listed['id'])['pgn'])

    def test_bad_limits_and_filters_do_not_fall_back_to_full_archive(self):
        for params in ({'limit': 0}, {'limit': 101}, {'limit': True}, {'offset': -2}, {'offset': 1.7},
                       {'result': 'unknown'}, {'q': []}, {'bot': []}, {'bot': 'x' * 65}):
            with self.subTest(params=params), self.assertRaises(BadRequest):
                page(**params)

    def test_bot_form_uses_only_recent_standard_games_across_the_library(self):
        game = {'date': '2026.08.01', 'user_color': 'black', 'result': '0-1', 'bot_id': 'toby-bright',
                'moves': ['e2e4', 'e7e5', 'g1f3', 'b8c6'], 'elo': 450}
        rows = [
            {}, {'elo': 380}, {'result': '1/2-1/2'}, {'bot_id': 'sf18', 'result': '1-0', 'elo': None},
            {'bot_id': 'coach-rooky'}, {'coached': True}, {'resigned': True}, {'initialFen': 'custom'},
            {'phase_elo': {'opening': 1000}}, {'user_color': None},
        ]
        (appdata.DATA_DIR / 'played.jsonl').write_text(''.join(
            json.dumps({**game, **row, 'id': f'bot-{i}'}) + '\n' for i, row in enumerate(rows)), encoding='utf-8')
        data = page(limit=1)
        self.assertEqual(data['games'][0]['id'], 27)  # The latest import hides all the bot games.
        self.assertEqual(data['overview']['bot_form'], [
            {'result': 'loss', 'elo': None}, {'result': 'draw', 'elo': 450}, {'result': 'win', 'elo': 380},
        ])

    def test_the_opponent_met_most_and_the_best_win_stand_out(self):
        self.assertEqual((page()['overview']['rival']['opponent'], page()['overview']['best_win']), ('King', None))
        self.path.write_text(''.join(json.dumps(game) + '\n' for game in (
            {'id': 'a', 'date': '2026.09.01', 'opponent': 'anna', 'user_result': 1, 'opp_rating': 1510},
            {'id': 'b', 'date': '2026.09.02', 'opponent': 'ben', 'user_result': 0, 'opp_rating': 1900})), encoding='utf-8')
        self.assertIsNone(page()['overview']['rival'])  # Nobody was met twice.
        game = {'date': '2026.10.01', 'user_color': 'black', 'result': '0-1', 'bot_id': 'alon', 'bot_name': 'Alon Luz',
                'moves': ['e2e4', 'e7e5', 'g1f3', 'b8c6'], 'elo': 900}
        rows = [{}, {'result': '1-0'}, {'elo': 1510}, {'elo': 2400, 'coached': True}, {'elo': 2400, 'initialFen': 'custom'},
                {'bot_id': 'coach-rooky', 'elo': 2400}, {'bot_id': 'granny-rose', 'result': '1/2-1/2', 'elo': 2400}]
        (appdata.DATA_DIR / 'played.jsonl').write_text(''.join(
            json.dumps({**game, **row, 'id': f'bot-{i}'}) + '\n' for i, row in enumerate(rows)), encoding='utf-8')
        overview = page()['overview']
        self.assertEqual(overview['rival'], {'opponent': 'Alon Luz', 'bot_id': 'alon', 'counts': {'win': 2, 'draw': 0, 'loss': 1}})
        self.assertEqual((overview['best_win']['id'], overview['best_win']['bot_id'], overview['best_win']['opp_rating']), ('bot-2', 'alon', 1510))
        self.assertEqual(overview['form'][0]['bot_id'], 'granny-rose')

    def test_stockfish_level_and_practice_are_saved_separately_from_elo(self):
        payload = {'gameId': 'practice', 'botId': 'sf18', 'level': 1, 'moves': ['f2f3', 'e7e5', 'g2g4', 'd8h4'],
                   'playerColor': 'white', 'result': '0-1', 'coached': True}
        self.assertTrue(api_board.record_played(payload))
        saved = appdata.game_record('practice')
        self.assertEqual((saved['level'], saved['coached'], saved['elo']), (1, True, None))
        self.assertEqual(page()['overview']['bot_form'], [])
        self.assertTrue(api_board.record_played({**payload, 'gameId': 'normal', 'coached': False}))
        self.assertIs(appdata.game_record('normal')['coached'], False)
        self.assertEqual(page()['overview']['bot_form'], [{'result': 'loss', 'elo': None}])
