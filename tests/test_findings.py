"""What finished games say: the diary, the deciding move and the Insights page.
.venv/Scripts/python -m unittest tests.test_findings -v"""
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import chess

from torre.analysis import analyze, findings, move_examples, turning_point
from torre.server import appdata, studio
from torre.server.routes import Request

SCHOLARS_MATE = ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6', 'h5f7']
MATE_EVALS = [[30, None], [30, None], [25, None], [20, None], [40, None], [30, None], [None, 1], [100_000, None]]
BEST = ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g7g6', 'h5f7', None]


def bot_game(number, color='black', **changes):
    return {'id': f'game-{number}', 'date': f'2026.09.{number:02d}', 'user_color': color, 'result': '1-0', 'bot_id': '01-2',
            'bot_name': 'Alon Luz', 'moves': SCHOLARS_MATE, **changes}


def analysis(game, **changes):
    white = game['user_color'] == 'white'
    return {'id': game['id'], 'date': game['date'], 'opponent': game['bot_name'], 'user_color': game['user_color'],
            'scoring_version': analyze.SCORING_VERSION, 'accuracy': 60 + int(game['id'].split('-')[1]), 'evals': MATE_EVALS,
            'best_moves': BEST, 'worst_moves': [] if white else [{'ply': 6, 'move_number': 3, 'san': 'Nf6', 'class': 'blunder'}],
            'moves': [] if white else [{'ply': 6, 'san': 'Nf6', 'class': 'blunder'}], **changes}


class Saved(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.data = Path(folder.name)
        self.enterContext(patch.object(appdata, 'DATA_DIR', self.data))

    def save(self, *games, analyses=None):
        rows = [analysis(game) for game in games] if analyses is None else analyses
        for name, found in (('played.jsonl', games), ('analysis.jsonl', rows)):
            (self.data / name).write_text(''.join(json.dumps(row) + '\n' for row in found), encoding='utf-8')

    def ask(self, method, path, **params):
        handler, _ = studio.ROUTES.match(method, path)
        return handler(Request(method, path, {}, params if method == 'POST' else None))


class TurningPointTests(unittest.TestCase):
    def of(self, evals, moves=SCHOLARS_MATE, color='black', result=0, best=()):
        record = {'id': '1', 'moves': moves, 'user_color': color, 'user_result': result}
        return turning_point.find(record, {'evals': evals, 'best_moves': list(best)})

    def test_a_lost_game_names_your_move_and_a_won_one_theirs(self):
        lost = self.of(MATE_EVALS, best=BEST)
        self.assertEqual((lost['ply'], lost['number'], lost['move'], lost['by'], lost['cost']), (6, 3, 'Nf6', 'you', 'mate'))
        self.assertGreater(lost['before'], lost['after'])
        won = self.of(MATE_EVALS, color='white', result=1, best=BEST)
        self.assertEqual((won['ply'], won['by'], won['cost']), (6, 'them', 'mate'))

    def test_the_last_slip_before_the_winner_stayed_ahead_counts_not_an_earlier_one_that_was_answered(self):
        moves = ['e2e4', 'e7e5', 'g1f3', 'f7f6', 'f3e5', 'f6e5', 'd1h5', 'g7g6']
        # 2...f6 was a slip, 3.Nxe5 fxe5 threw the chance back, and 4...g6 lost a rook.
        evals = [[30, None], [30, None], [25, None], [20, None], [150, None], [140, None], [-20, None], [0, None], [700, None]]
        found = self.of(evals, moves, best=[None] * 8 + ['h5e5'])
        self.assertEqual((found['ply'], found['move'], found['by'], found['cost']), (8, 'g6', 'you', 'p'))

    def test_a_game_given_up_while_it_was_open_has_none(self):
        self.assertIsNone(self.of([[20, None]] * 8))
        self.assertIsNone(self.of([]))

    def test_a_draw_names_the_win_that_got_away(self):
        moves = ['e2e4', 'e7e5', 'g1f3', 'b8c6']
        found = self.of([[0, None], [0, None], [600, None], [0, None], [0, None]], moves, color='white', result=.5)
        self.assertEqual((found['ply'], found['by']), (3, 'you'))
        self.assertIsNone(self.of([[0, None]] * 5, moves, color='white', result=.5))

    def test_the_ending_says_how_the_game_stopped(self):
        over = turning_point.ending({'moves': SCHOLARS_MATE})
        self.assertEqual((over['end'], over['last'], over['moves']), ('checkmate', 'h5f7', 4))
        self.assertTrue(chess.Board(over['final']).is_checkmate())
        self.assertEqual(turning_point.ending({'moves': ['e2e4'], 'resigned': True})['end'], 'resigned')
        self.assertIsNone(turning_point.ending({'moves': ['e2e4']})['end'])


class DiaryTests(Saved):
    def test_the_games_page_asks_for_the_ending_and_the_deciding_move(self):
        game, open_game = bot_game(8), bot_game(9, moves=['e2e4', 'e7e5'], resigned=True)
        self.save(game, open_game, analyses=[analysis(game)])
        listed = self.ask('POST', '/api/games', diary=True)['games']
        self.assertEqual([g['id'] for g in listed], ['game-9', 'game-8'])
        self.assertEqual((listed[0]['diary']['end'], listed[0]['diary']['turn'], listed[0]['diary']['accuracy']), ('resigned', None, None))
        self.assertEqual((listed[1]['diary']['turn']['move'], listed[1]['diary']['accuracy']), ('Nf6', 68))
        self.assertNotIn('diary', self.ask('POST', '/api/games')['games'][0])


class FindingsTests(Saved):
    def test_no_games_say_nothing(self):
        found = findings.build(self.data)
        self.assertEqual((found['games'], found['analyzed'], found['slips'], found['accuracy'], found['starts'], found['kinds']), (0, 0, [], [], [], []))

    def test_bot_games_count(self):
        self.save(*[bot_game(day) for day in (3, 5, 4)], bot_game(6, 'white'))
        found = findings.build(self.data)
        self.assertEqual((found['games'], found['analyzed']), (4, 4))
        self.assertEqual([slip['game'] for slip in found['slips']], ['game-5', 'game-4', 'game-3'])  # newest first
        self.assertEqual({(slip['ply'], slip['number'], slip['phase'], slip['class'], slip['bot']) for slip in found['slips']},
                         {(6, 3, 'opening', 'blunder', '01-2')})
        self.assertEqual((found['phases']['opening']['share'], found['phases']['endgame']['share']), (100, 0))
        self.assertEqual([(row['game'], row['accuracy'], row['result']) for row in found['accuracy']],
                         [('game-3', 63, 0), ('game-4', 64, 0), ('game-5', 65, 0), ('game-6', 66, 1)])  # oldest first
        self.assertEqual([(kind['skill'], kind['slips'], kind['games']) for kind in found['kinds']], [('mate-in-one', 3, 3)])

    def test_results_are_grouped_by_colour_and_first_move(self):
        other = bot_game(7, moves=['d2d4', 'd7d5'], result='1/2-1/2')
        self.save(*[bot_game(day) for day in (3, 4)], other, bot_game(6, 'white'))
        starts = findings.build(self.data)['starts']
        self.assertEqual([(row['color'], row['move'], row['games'], row['won'], row['drawn'], row['lost']) for row in starts],
                         [('white', 'e4', 1, 1, 0, 0), ('black', 'e4', 2, 0, 0, 2), ('black', 'd4', 1, 0, 1, 0)])
        self.assertEqual((starts[1]['openings'][0]['games'], starts[1]['openings'][0]['last']['game']), (2, 'game-4'))

    def test_only_recent_games_are_read_for_slips(self):
        with patch.object(findings, 'RECENT', 2):
            self.save(*[bot_game(day) for day in range(1, 6)])
            found = findings.build(self.data)
        self.assertEqual((found['games'], found['analyzed'], [slip['game'] for slip in found['slips']]), (5, 2, ['game-5', 'game-4']))

    def test_the_route_follows_new_games_and_the_players_language(self):
        self.save(bot_game(3))
        self.assertEqual(self.ask('GET', '/api/findings')['games'], 1)
        self.save(bot_game(3), bot_game(4))
        self.assertEqual(self.ask('GET', '/api/findings')['games'], 2)
        en, de = (findings.build(self.data, lang) for lang in ('en', 'de'))
        self.assertNotEqual(en['kinds'][0]['title'], de['kinds'][0]['title'])
        # An opening's English name is its key everywhere; the page puts it into the player's language.
        self.assertEqual(en['starts'][0]['openings'][0]['name'], de['starts'][0]['openings'][0]['name'])

    def test_a_grade_shows_examples_from_bot_games(self):
        self.addCleanup(move_examples._index.cache_clear)
        self.save(bot_game(3))
        page = move_examples.page(self.data, 'blunder', 0, True, 0)
        self.assertEqual((page['total'], page['examples'][0]['id'], page['examples'][0]['opponent']), (1, 'game-3', 'Alon Luz'))


if __name__ == '__main__':
    unittest.main()
