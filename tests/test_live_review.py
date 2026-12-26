"""Bot games are reviewed while they are played, and archives are analyzed several games at a time."""
import json
import tempfile
import threading
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import chess
import chess.engine

from torre.ai import keys
from torre.analysis import analyze, engine_service, engines, review_cache
from torre.server import api_board, appdata, live_review

MOVES = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6', 'b5a4', 'g8f6']


def lines(board):
    move = next(iter(board.legal_moves))
    return {'lines': [{'cp': 20, 'mate': None, 'moves': [board.san(move)], 'uci': [move.uci()], 'depth': 12}], 'best': move.uci()}


class LiveReview(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)
        engine_service.forget_evals()
        self.addCleanup(engine_service.forget_evals)
        self.addCleanup(live_review.wait)
        self.payload = {'gameId': 'g1', 'moves': MOVES, 'playerColor': 'white', 'result': '0-1', 'resigned': True}
        for patcher in (patch.object(appdata, 'DATA_DIR', self.folder), patch.object(engine_service, 'ENGINE_PATH', Path(__file__))):
            patcher.start()
            self.addCleanup(patcher.stop)
        patcher = patch.object(engine_service, 'review_lines', side_effect=lines)
        self.search = patcher.start()
        self.addCleanup(patcher.stop)

    def play(self, moves):
        """The bot's reply to every position the player leaves it, as /api/engine sends it."""
        for ply in range(1, len(moves), 2):
            board = chess.Board()
            for move in moves[:ply]:
                board.push_uci(move)
            api_board._reply(board, chess.Move.from_uci(moves[ply]), {})
            live_review.wait()

    def test_the_review_is_ready_when_the_game_ends(self):
        self.play(MOVES)
        self.assertEqual(self.search.call_count, len(MOVES) + 1)  # each position once
        self.assertEqual(list(self.folder.iterdir()), [])  # an unfinished game leaves nothing behind
        report = api_board.played_report(SimpleNamespace(payload=self.payload))
        self.assertIsNotNone(report['overall']['you'])
        with patch.object(appdata, 'award_counts', return_value={}):
            self.assertTrue(api_board.played(SimpleNamespace(payload=self.payload, lang='en'))['recorded'])
        live_review.wait()
        saved = appdata.analysis_record('g1')
        self.assertEqual((saved['engine_profile'], len(saved['move_grades'])), (review_cache.REVIEW, len(MOVES)))
        engine_service.forget_evals()  # as after a restart
        self.assertEqual(len(api_board.reviewed({'moves': MOVES, 'to': len(MOVES), 'cachedOnly': True})), len(MOVES) + 1)
        self.assertEqual(self.search.call_count, len(MOVES) + 1)

    def test_a_hosted_report_covers_a_whole_game(self):
        # A hosted studio refuses to search more than six positions per review request. The report is one request.
        with patch.object(keys, 'hosted', return_value=True):
            report = api_board.played_report(SimpleNamespace(payload=self.payload))
        self.assertEqual(report['overall']['you']['moves'], 4)

    def test_off_with_automatic_analysis(self):
        appdata.update_settings(lambda s: s.__setitem__('auto_analyze', False))
        self.play(MOVES)
        self.search.assert_not_called()

    def test_a_failed_search_does_not_end_the_reviews(self):
        self.search.side_effect = chess.engine.EngineError('gone')
        with self.assertLogs('torre.server.live_review', 'WARNING'):
            self.play(MOVES[:2])
        self.search.side_effect = lines
        self.search.reset_mock()
        self.play(MOVES[:2])
        self.assertEqual(self.search.call_count, 3)


class Across(unittest.TestCase):
    def run_across(self, items, work, workers=4, **kwargs):
        seen = []
        with patch.object(engines, 'start') as start:
            engines.across(items, 'ignored', workers, 32, work, lambda *args: seen.append(args), **kwargs)
        return seen, start

    def test_games_run_side_by_side_and_are_counted_in_order(self):
        together = threading.Barrier(4, timeout=30)  # passes only when four games run at once

        def work(engine, item):
            engine()
            together.wait()
            return item * 2

        seen, start = self.run_across(list(range(8)), work)
        self.assertEqual([n for n, *_ in seen], list(range(1, 9)))
        self.assertEqual(sorted(result for _, _, result, _ in seen), [i * 2 for i in range(8)])
        self.assertEqual(start.call_count, 4)
        self.assertEqual(start.return_value.quit.call_count, 4)
        self.assertEqual(start.return_value.configure.call_args.args[0]['Threads'], 1)

    def test_one_bad_game_does_not_stop_the_rest(self):
        seen, start = self.run_across([1, 0, 2], lambda engine, item: 1 / item)
        self.assertEqual({item: type(error) for _, item, _, error in seen}, {1: type(None), 0: ZeroDivisionError, 2: type(None)})
        start.assert_not_called()  # nothing asked for an engine

    def test_stops_between_games(self):
        seen = []
        engines.across([1, 2, 3], 'ignored', 1, 32, lambda engine, item: item, lambda *args: seen.append(args), lambda: len(seen) == 2)
        self.assertEqual(len(seen), 2)

    def test_a_result_that_cannot_be_saved_ends_the_run(self):
        def full(*_):
            raise OSError('disk full')
        with self.assertRaises(OSError):
            engines.across(list(range(20)), 'ignored', 4, 32, lambda engine, item: item, full)


class ReviewLimit(unittest.TestCase):
    def test_fixed_nodes_unless_a_depth_is_asked_for(self):
        engine = lambda name: SimpleNamespace(id={'name': name})
        self.assertEqual(analyze.review_limit(engine('Stockfish 19')).nodes, analyze.REVIEW_NODES)
        self.assertEqual(analyze.review_limit(engine('Stockfish dev-20260905-abcdef')).nodes, analyze.REVIEW_NODES)
        self.assertEqual(analyze.review_limit(engine('Stockfish 17.1')).nodes, analyze.OLDER_REVIEW_NODES)
        self.assertEqual(analyze.review_limit(engine('Stockfish 19'), 14).depth, 14)

    def test_older_stored_reviews_are_still_read(self):
        with tempfile.TemporaryDirectory() as folder:
            self.assertEqual(review_cache.stored(folder, 'game', 1), (None, None))
            review_cache.save(folder, 'game', 'review-150ms', [{'best': 'e2e4'}])
            self.assertEqual(review_cache.stored(folder, 'game', 1), ([{'best': 'e2e4'}], 'review-150ms'))
            review_cache.save(folder, 'game', review_cache.ARCHIVE, [{'best': 'd2d4'}])
            self.assertEqual(review_cache.stored(folder, 'game', 1)[1], review_cache.ARCHIVE)


if __name__ == '__main__':
    unittest.main()
