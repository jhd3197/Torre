import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from torre import jsonio
from torre.analysis import move_examples
from torre.server import api_games, appdata
from torre.server.routes import BadRequest, Request


class MoveExamplesTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.addCleanup(move_examples._index.cache_clear)
        self.folder = Path(temp.name)
        self.games, self.rows = [], []
        for i in range(7):
            self.games.append({'id': str(i), 'date': f'2026.0{i + 1}.10', 'opponent': f'Player {i}',
                               'user_color': 'white', 'pgn': '1. e4 d5 2. exd5 Nf6 *'})
            self.rows.append({'id': str(i), 'moves': [{'ply': 1, 'san': 'e4'}, {'ply': 3, 'san': 'exd5'}],
                              'move_grades': [{'best': True}, {}, {'badge': 'greedy', 'class': 'mistake'}],
                              'best_moves': ['e2e4', 'd7d5', 'd2d4', 'd8d5']})
        self.save()

    def save(self):
        for name, rows in [('games', self.games), ('analysis', self.rows)]:
            jsonio.write_atomic(self.folder / (name + '.jsonl'), ''.join(json.dumps(r) + '\n' for r in rows))

    def test_latest_user_moves_and_different_reply(self):
        page = move_examples.page(self.folder, 'greedy', 0, True, 0)
        self.assertEqual(page['counts'], {'best': 7, 'greedy': 7})
        self.assertEqual(len(page['examples']), 5)
        item = page['examples'][0]
        self.assertEqual((item['id'], item['opponent'], item['number'], item['ply']), ('6', 'Player 6', 2, 3))
        self.assertEqual([item[k]['san'] for k in ('played', 'actual', 'reply', 'best')],
                         ['exd5', 'Nf6', 'Qxd5', 'd4'])
        self.assertNotEqual(item['actual']['fen'], item['reply']['fen'])
        self.assertEqual(item['piece'], 'pawn')
        self.assertFalse(item['taken'])
        self.assertEqual([x['id'] for x in move_examples.page(self.folder, 'greedy', 0, True, 5)['examples']], ['1', '0'])

    def test_timeline_uses_white_pov_and_keeps_variations_separate(self):
        self.rows[-1]['evals'] = [[12, None], [0, None], [80, None], [-215, None], [None, 3]]
        self.save()
        item = move_examples.page(self.folder, 'greedy', 0, True, 0)['examples'][0]
        self.assertEqual(item['before']['cp'], 80)
        self.assertEqual(item['played']['cp'], -215)
        self.assertEqual(item['actual']['mate'], 3)
        self.assertEqual(item['best']['cp'], 80)
        self.assertEqual(item['reply']['cp'], -215)
        self.assertTrue(item['reply']['projected'])
        self.assertEqual(item['timeline'][4], item['actual'])
        self.assertEqual(item['timeline'][1]['cp'], 0)
        self.assertNotIn('cp', move_examples.page(self.folder, 'greedy', 0, True, 0)['examples'][1]['played'])

    def test_saved_grades_and_choices_follow_both_sides(self):
        self.rows[-1]['move_grades'].append({'great': True})
        self.rows[-1]['move_grades'][1] = {'class': 'blunder'}
        self.rows[-1]['alternatives'] = [None, None, None, [40, None]]
        self.save()
        item = move_examples.page(self.folder, 'greedy', 0, True, 0)['examples'][0]
        self.assertEqual([p.get('grade') for p in item['timeline']], [None, 'best', 'blunder', 'greedy', 'great'])
        self.assertEqual(item['played']['alternative'], {'cp': 40})
        self.assertEqual(item['played']['best'], {'uci': 'd8d5', 'san': 'Qxd5'})
        self.assertNotIn('grade', item['reply'])
        standard = move_examples.page(self.folder, 'mistake', 0, False, 0)['examples'][0]
        self.assertEqual(standard['played']['grade'], 'mistake')

    def test_sacrifice_includes_only_the_landing_square_control(self):
        self.rows[-1]['move_grades'][2] = {'brilliant': True}
        self.rows[-1]['move_grades'].append({'best': True})
        self.save()
        item = move_examples.page(self.folder, 'brilliant', 0, True, 0)['examples'][0]
        self.assertEqual(item['played']['control'], {'d5': {'white': [], 'black': ['d8']}})
        self.assertNotIn('control', item['actual'])

    def test_partial_analysis_does_not_invent_grades(self):
        self.rows[-1]['moves'][0]['san'] = 'e3'
        self.save()
        item = move_examples.page(self.folder, 'greedy', 0, True, 0)['examples'][0]
        self.assertEqual([p.get('grade') for p in item['timeline']], [None, None, None, 'greedy', None])

    def test_checkmate_and_stale_records(self):
        game = dict(self.games[0], pgn='1. f3 e5 2. g4 Qh4# 0-1', user_color='black')
        record = {'evals': [[0, None]] * 3 + [[None, -1], [-100000, None]]}
        item = move_examples._example(game, record, 4, 'Qh4#', 'clinical')
        self.assertEqual(item['played']['result'], '0-1')
        self.assertEqual(item['before']['mate'], -1)
        record['game_sha256'] = 'stale'
        self.assertNotIn('timeline', move_examples._example(game, record, 4, 'Qh4#', 'clinical'))

    def test_filters_and_refresh(self):
        self.assertEqual(move_examples.page(self.folder, 'mistake', 30, False, 0)['counts'], {'best': 2, 'mistake': 2})
        self.rows[-1]['move_grades'][2]['class'] = 'blunder'
        self.save()
        self.assertEqual(move_examples.page(self.folder, 'blunder', 30, False, 0)['total'], 1)
        self.assertEqual(move_examples.page(self.folder, 'greedy', 0, True, 0)['total'], 6)

    def test_black_custom_start_and_no_continuation(self):
        self.games[0].update(pgn='', user_color='black', moves=['e7e5'],
                             initialFen='rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 27')
        self.rows[0].update(moves=[{'ply': 1, 'san': 'e5'}], move_grades=[{'badge': 'clinical'}],
                            best_moves=['e7e5'])
        self.save()
        item = move_examples.page(self.folder, 'clinical', 0, True, 0)['examples'][0]
        self.assertEqual((item['number'], item['color'], item['played']['san']), (27, 'black', 'e5'))
        for key in ('actual', 'reply', 'best'):
            self.assertIsNone(item[key])

    def test_accepted_offer_identifies_piece_and_reply(self):
        self.games[0].update(pgn='', moves=['e2e8', 'f6e8'],
                             initialFen='6k1/p1p2rpp/5n2/8/p5q1/b1P3P1/4QP1P/4R1K1 w - - 0 25')
        self.rows[0].update(moves=[{'ply': 1, 'san': 'Qe8+'}], move_grades=[{'badge': 'speculative'}],
                            best_moves=['e2a2', 'f6e8'])
        self.save()
        item = move_examples.page(self.folder, 'speculative', 0, True, 0)['examples'][0]
        self.assertEqual((item['piece'], item['taken'], item['reason']), ('queen', True, 'offer'))
        self.assertEqual(item['actual']['san'], 'Nxe8')
        self.assertEqual(item['best']['san'], 'Qa2')

    def test_route_rejects_invalid_filters(self):
        with patch.object(appdata, 'DATA_DIR', self.folder):
            for key, value in [('grade', 'invalid'), ('days', '-5'), ('offset', 'abc')]:
                with self.assertRaises(BadRequest):
                    api_games.move_examples(Request('GET', '', {key: [value]}))
            data = api_games.move_examples(Request('GET', '', {'grade': ['greedy']}))
            self.assertEqual(data['total'], 7)
