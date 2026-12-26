"""Versioned reviews must save work without accepting user-supplied grades."""
import json
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import chess
import chess.engine

from torre.analysis import analyze, engine_service, review_cache
from torre.server import api_board, api_games, appdata


class ReviewCache(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)
        self.game = {'id': 'test', 'pgn': '1. e4 e5 *', 'user_color': 'white'}
        self.games = self.folder / 'games.jsonl'
        self.games.write_text(json.dumps(self.game) + '\n', encoding='utf8')
        self.path = self.folder / 'analysis.jsonl'
        self.payload = {'gameId': 'test', 'moves': ['e2e4', 'e7e5'], 'to': 2, 'cachedOnly': True}

    def test_archive_reuse_and_invalidation(self):
        def fake(board, *args, **kwargs):
            return [{'score': chess.engine.PovScore(chess.engine.Cp(25), board.turn),
                     'pv': [next(iter(board.legal_moves))]}]

        with patch.object(chess.engine.SimpleEngine, 'popen_uci') as start:
            start.return_value.analyse.side_effect = fake
            analyze.run([self.game], 'ignored', self.path)
            original = analyze.latest(self.path)['test']
            self.assertEqual(len(original['game_sha256']), 64)
            self.assertEqual(start.return_value.analyse.call_count, 3)
            self.assertEqual(analyze.pending(self.games, self.path), ([], 1, 0))
            with patch.object(appdata, 'DATA_DIR', self.folder), patch.object(engine_service, 'analysis') as engine:
                self.assertEqual(len(api_board.reviewed(self.payload)), 3)
                engine.assert_not_called()
            start.reset_mock()
            edited = {**self.game, 'timings': [{'ply': 1, 'elapsed_ms': 123}]}
            self.assertFalse(analyze.current(original, edited))
            analyze.run([edited], 'ignored', self.path)
            new = analyze.latest(self.path)['test']
            self.assertEqual(new['game_sha256'], original['game_sha256'])
            self.assertNotEqual(new['analysis_sha256'], original['analysis_sha256'])
            with patch.object(analyze, 'SCORING_VERSION', analyze.SCORING_VERSION + 1):
                self.assertFalse(analyze.current(new, edited))
                analyze.run([edited], 'ignored', self.path)
                self.assertNotEqual(analyze.latest(self.path)['test']['analysis_sha256'], new['analysis_sha256'])
            start.assert_not_called()
            self.assertEqual(len(self.path.read_text().splitlines()), 1)
            with patch.object(review_cache, 'VERSION', review_cache.VERSION + 1):
                self.assertFalse(analyze.current(new, edited))
                analyze.run([edited], 'ignored', self.path)
                start.assert_called_once()
            start.reset_mock()
            analyze.run([{**self.game, 'pgn': '1. d4 d5 *'}], 'ignored', self.path)
            start.assert_called_once()

    def test_interactive_review_counted_once_and_only_when_complete(self):
        board = chess.Board()
        known = {}
        with patch.object(appdata, 'DATA_DIR', self.folder), patch.object(engine_service, 'saved_evals', return_value=known):
            for move in ['e2e4', 'e7e5', 'g1f3']:
                self.assertFalse(api_board._save_review(self.payload))
                known['stockfish:' + engine_service.eval_key(board)] = {
                    'lines': [{'cp': 30, 'moves': [board.san(chess.Move.from_uci(move))], 'uci': [move]}], 'best': move}
                board.push_uci(move)
            self.assertFalse(api_board._save_review({**self.payload, 'moves': ['d2d4']}))
            req = SimpleNamespace(payload=self.payload)
            self.assertTrue(api_board.review(req)['saved'])
            known.clear()
            self.assertFalse(api_board.review(req)['saved'])
            saved = appdata.analysis_record('test')
            self.assertEqual(sum(saved['grades'].values()), 1)
            self.assertEqual(saved['engine_profile'], review_cache.REVIEW)
            self.assertEqual(analyze.pending(self.games, self.path), ([], 1, 0))
            with patch.object(chess.engine.SimpleEngine, 'popen_uci') as start:
                analyze.run([{**self.game, 'time_control': '300'}], 'ignored', self.path)
                start.assert_not_called()
            self.assertEqual(len(self.path.read_text().splitlines()), 1)

    def test_finished_bot_game_opens_and_saves_the_matching_review(self):
        payload = {**self.payload, 'gameId': 'played', 'botId': 'granny-rose',
                   'playerColor': 'black', 'resigned': True, 'result': '1-0'}
        path = SimpleNamespace(path='/api/games/played')
        with patch.object(appdata, 'DATA_DIR', self.folder):
            self.assertIsNone(appdata.game_record('played'))
            self.assertTrue(api_board.record_played(payload))
            detail = api_games.game_detail(path)
            self.assertEqual(detail['headers']['White'], 'granny-rose')
            self.assertEqual(detail['headers']['Termination'], 'Resignation')
            self.assertEqual(detail['record']['user_color'], 'black')
            self.assertEqual(detail['record']['user_result'], 0)
            self.assertEqual([m['san'] for m in detail['moves']], ['e4', 'e5'])
            self.assertIsNone(detail['analysis'])
            board = chess.Board()
            positions = []
            for uci in [*payload['moves'], 'g1f3']:
                positions.append({'lines': [{'cp': 30, 'moves': [board.san(chess.Move.from_uci(uci))],
                                             'uci': [uci]}], 'best': uci})
                board.push_uci(uci)
            key = review_cache.game_key(board.root(), board.move_stack[:2])
            review_cache.save(self.folder, key, 'review-150ms', positions)
            self.assertFalse(api_board._save_review({**payload, 'moves': ['d2d4']}))
            self.assertTrue(api_board.review(SimpleNamespace(payload=payload))['saved'])
            reviewed = api_games.game_detail(path)
            self.assertEqual(reviewed['analysis']['moves'][0]['san'], 'e5')
            self.assertEqual(len(reviewed['analysis']['move_grades']), 2)
            self.assertIsNotNone(reviewed['analysis']['accuracy'])
            self.assertIsNotNone(reviewed['phases']['opening']['you'])
            self.assertEqual(self.games.read_text().strip(), json.dumps(self.game))

    def test_cache_rejects_changed_or_incomplete_data(self):
        review_cache.save(self.folder, 'game', 'profile', [{'best': 'e2e4'}])
        self.assertIsNone(review_cache.load(self.folder, 'game', 'other', 1))
        self.assertIsNone(review_cache.load(self.folder, 'game', 'profile', 2))
        path = next((self.folder / 'review-lines').glob('*.json'))
        path.write_text(path.read_text().replace('e2e4', 'd2d4'))
        self.assertIsNone(review_cache.load(self.folder, 'game', 'profile', 1))

    def test_hosted_search_limit_does_not_block_reading_a_whole_cached_game(self):
        payload = {'moves': ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6'], 'to': 6}
        with patch.object(api_games.keys, 'hosted', return_value=True), patch.object(appdata, 'DATA_DIR', self.folder):
            with self.assertRaises(api_board.BadRequest):
                api_board.reviewed(payload)
            self.assertEqual(api_board.reviewed({**payload, 'cachedOnly': True}), [])

    def test_hosted_batch_limit_is_enforced_by_the_job(self):
        job = api_games.AnalysisJob()
        with patch.object(api_games.keys, 'hosted', return_value=True), patch.object(engine_service, 'ENGINE_PATH', self.games), \
                patch.object(analyze, 'pending', return_value=([self.game] * 537, 0, 0)), \
                patch.object(job, 'launch') as launch, patch.object(analyze, 'analyze_archive') as run:
            job.start()
            batch = launch.call_args.args[1]
            self.assertEqual(len(batch), api_games.HOSTED_BATCH)
            job.work(batch)
            self.assertEqual(run.call_args.kwargs['threads'], 1)
            self.assertEqual(run.call_args.kwargs['mine_limit'], api_games.HOSTED_BATCH)
            self.assertEqual(job.status()['batchLimit'], api_games.HOSTED_BATCH)
