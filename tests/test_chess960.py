"""Chess960 rules, HTTP contracts, private persistence and Stockfish integration."""
import json
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import patch

import chess
import chess.engine

from torre.analysis import engine_service, engines
from torre.games import chess960
from torre.server import appdata, studio
from torre.server.routes import BadRequest, Conflict, NotFound, Request, Unavailable


def call(action, **payload):
    path = '/api/chess960/' + action
    method = 'GET' if action == 'games' else 'POST'
    handler, params = studio.ROUTES.match(method, path)
    return handler(Request(method, path, payload=payload, params=params))


CLASSIC_CASTLE = 'e2e4 e7e5 g1f3 b8c6 f1c4 g8f6'.split()
MATE = 'f2f3 e7e5 g2g4 d8h4'.split()


class RulesTest(unittest.TestCase):
    def test_every_start_round_trips_shredder_fen_and_pgn(self):
        seen = set()
        for seed in range(960):
            with self.subTest(seed=seed):
                state = call('position', seed=seed)
                fen = state['initialFen']
                self.assertEqual(state['variant'], 'chess960')
                self.assertEqual(fen, state['fen'])
                self.assertRegex(fen.split()[2], '^[A-H]{2}[a-h]{2}$')
                self.assertEqual(chess.Board(fen, chess960=True).chess960_pos(), seed)
                seen.add(fen)
                pgn = call('export', seed=seed, local=True)['pgn']
                self.assertIn('[Variant "Chess960"]', pgn)
                self.assertIn(f'[FEN "{fen}"]', pgn)
                self.assertIn('[SetUp "1"]', pgn)
                line, result = chess960.read_pgn(pgn)
                self.assertEqual((line.seed, line.board.shredder_fen(), result), (seed, fen, '*'))
        self.assertEqual(len(seen), 960)

    def test_castling_when_the_king_or_rook_stays_put_or_they_exchange(self):
        examples = (
            (3, [], 'f1g1', 'g1', 'f1'),  # adjacent pieces swap
            (74, [], 'd1c1', 'c1', 'd1'),
            (96, ['f1g3', 'a7a6'], 'g1h1', 'g1', 'f1'),  # stationary king
            (266, ['d1e3', 'a7a6'], 'c1b1', 'c1', 'd1'),
            (291, ['g1h3', 'a7a6'], 'e1f1', 'g1', 'f1'),  # stationary rook
            (14, ['c1d3', 'a7a6'], 'e1d1', 'c1', 'd1'),
            (3, ['f1g1'], 'f8g8', 'g8', 'f8'),  # Black
            (518, CLASSIC_CASTLE, 'e1h1', 'g1', 'f1'),
        )
        for seed, moves, uci, king, rook in examples:
            with self.subTest(seed=seed, uci=uci):
                before = call('position', seed=seed, moves=moves)
                self.assertIn(uci, before['legal'])
                self.assertIn({'uci': uci, 'kingTo': king, 'rookTo': rook}, before['castles'])
                after = call('move', seed=seed, moves=moves, move=uci, local=True)
                self.assertTrue(after['local'])
                self.assertEqual(after['uci'], uci)
                self.assertEqual(after['san'], 'O-O' if king[0] == 'g' else 'O-O-O')
                self.assertEqual(after['pieces'][king], 'K' if king[1] == '1' else 'k')
                self.assertEqual(after['pieces'][rook], 'R' if rook[1] == '1' else 'r')
                pgn = call('export', seed=seed, moves=moves + [uci])['pgn']
                restored = call('import', pgn=pgn)
                self.assertEqual(restored['fen'], after['fen'])
                self.assertEqual(restored['moves'], after['moves'])
                # A takeback reconstructs the old castling rights, including the rook file.
                undo = call('position', seed=seed, moves=[m['uci'] for m in after['moves'][:-1]])
                self.assertEqual(undo, before)

    def test_king_destination_is_distinct_from_castling(self):
        moves = ['g1h3', 'a7a6']
        step = call('move', seed=192, moves=moves, move='f1g1')
        castle = call('move', seed=192, moves=moves, move='f1h1')
        self.assertEqual((step['san'], castle['san']), ('Kg1', 'O-O'))
        self.assertEqual((step['pieces']['h1'], castle['pieces']['f1']), ('R', 'R'))
        with self.assertRaises(ValueError):
            call('move', seed=518, moves=CLASSIC_CASTLE, move='e1g1')

    def test_en_passant_and_underpromotion(self):
        ep = call('move', seed=518, moves='e2e4 a7a6 e4e5 d7d5'.split(), move='e5d6')
        self.assertNotIn('d5', ep['pieces'])
        self.assertEqual(ep['san'], 'exd6')
        promoted = call('move', seed=518, moves='a2a4 h7h5 a4a5 h5h4 a5a6 h4h3 a6b7 h3g2'.split(), move='b7a8n')
        self.assertEqual(promoted['pieces']['a8'], 'N')

    def test_invalid_seeds_histories_and_options(self):
        for seed in (-1, 960, False, 3.2, None, '518'):
            with self.subTest(seed=seed), self.assertRaises((ValueError, BadRequest)):
                call('position', seed=seed)
        for moves in ('a2a4', [True], ['0000'], ['e2e5'], ['e2e4', 'g1f3']):
            with self.subTest(moves=moves), self.assertRaises((ValueError, BadRequest)):
                call('position', seed=518, moves=moves)
        for options in ({'level': -1}, {'level': 21}, {'level': True}, {'color': 'blue'}, {'local': 'yes'}):
            with self.assertRaises(BadRequest):
                call('export', seed=518, **options)

    def test_terminal_position_cannot_be_played_past_or_relabelled(self):
        end = call('position', seed=518, moves=MATE)
        self.assertEqual((end['result'], end['termination'], end['san']), ('0-1', 'checkmate', 'Qh4#'))
        self.assertEqual(call('review', seed=518, moves=MATE), {'best': None, 'lines': []})
        with self.assertRaises(BadRequest):
            call('bot', seed=518, moves=MATE)
        with self.assertRaises(ValueError):
            call('export', seed=518, moves=MATE, result='1-0')

    def test_import_annotations_variations_and_recorded_result(self):
        pgn = ('[Variant "Fischer Random"]\n[Result "1-0"]\n\n'
               '1.e4! {clock} (1. d4 d5) e5 $1 2.Nf3 Nc6 3.Bc4 Nf6 4.O-O 1-0')
        state = call('import', pgn=pgn)
        self.assertEqual((state['seed'], state['result'], state['local']), (518, '1-0', True))
        self.assertEqual([m['uci'] for m in state['moves']], CLASSIC_CASTLE + ['e1h1'])
        out = call('export', seed=518, moves=CLASSIC_CASTLE + ['e1h1'], result='1-0', local=True)['pgn']
        self.assertIn('[White "White"]', out)
        self.assertIn('[Black "Black"]', out)
        self.assertTrue(out.endswith('O-O 1-0'))
        self.assertIn('[White "Stockfish (level 12)"]', call('export', seed=3, color='black', level=12)['pgn'])

    def test_import_rejects_bad_positions_and_incomplete_or_malformed_games(self):
        header = '[Variant "Chess960"]\n'
        for pgn in ('', '1. e4 e5 *', header + '[SetUp "1"]\n1. e4 *', header + '[FEN "bad"]\n*',
                    header + '[FEN "4k3/8/8/8/8/8/8/4K3 w - - 0 1"]\n*', '[Variant "Atomic"]\n*',
                    header + '1. e5 *', header + '1. -- *', header + '1. e4 nonsense *',
                    header + '1. e4 * 1. d4 *', header + '1. e4 {unterminated', header + '1. e4 (1. d4',
                    header + '[Result "0-1"]\n1.e4 1-0', header + '1. f3 e5 2. g4 Qh4# 1-0'):
            with self.subTest(pgn=pgn), self.assertRaises(ValueError):
                call('import', pgn=pgn)


class LibraryTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)
        self.enterContext(patch.object(appdata, 'DATA_DIR', self.folder))
        self.path = self.folder / 'chess960.jsonl'

    def test_save_resume_update_delete_and_undo(self):
        self.assertEqual(call('games'), {'games': []})
        first = call('save', seed=3, moves=['f1g1'], color='black', level=11)
        second = call('save', seed=0, moves=[], local=True, result='1/2-1/2')
        self.assertEqual(call('games')['games'], [second, first])
        self.assertRegex(first['id'], r'^960-[0-9a-f]{32}$')
        self.assertEqual(first['variant'], 'chess960')
        loaded = call('load', id=first['id'])
        self.assertEqual(loaded['game'], first)
        self.assertEqual(loaded['moves'], [{'uci': 'f1g1', 'san': 'O-O'}])
        self.assertEqual(loaded['turn'], 'black')
        self.assertEqual(call('load', id=second['id'])['result'], '1/2-1/2')
        self.assertTrue(call('load', id=second['id'])['local'])
        edited = call('save', **{**first, 'moves': []})
        self.assertEqual(call('games')['games'], [edited, second])
        self.assertEqual([json.loads(s) for s in self.path.read_text().splitlines()], [edited, second])
        self.assertEqual(call('delete', id=edited['id']), {'ok': True})
        self.assertEqual(call('games')['games'], [second])
        with self.assertRaises(NotFound):
            call('load', id=edited['id'])
        self.assertFalse((self.folder / 'played.jsonl').exists())

    def test_unknown_ids_seed_changes_or_a_bad_write_cannot_overwrite_a_game(self):
        first = call('save', seed=3, moves=['f1g1'])
        original = self.path.read_bytes()
        with self.assertRaises(BadRequest):
            call('save', seed=3, moves=[], id='../games')
        with self.assertRaises(NotFound):
            call('save', seed=3, moves=[], id='960-' + 'a' * 32)
        with self.assertRaises(Conflict):
            call('save', seed=4, moves=[], id=first['id'])
        with patch('torre.jsonio.write_atomic', side_effect=OSError('private path')), self.assertRaises(Unavailable):
            call('delete', id=first['id'])
        self.assertEqual(self.path.read_bytes(), original)
        self.path.write_bytes(original + b'{"id":')
        with self.assertRaises(Unavailable):
            call('save', seed=4, moves=[])
        self.assertEqual(self.path.read_bytes(), original + b'{"id":')

    def test_players_are_isolated_and_concurrent_saves_do_not_clobber_each_other(self):
        with ThreadPoolExecutor(max_workers=4) as pool:
            saved = list(pool.map(lambda seed: call('save', seed=seed, moves=[]), range(8)))
        self.assertCountEqual(call('games')['games'], saved)
        with tempfile.TemporaryDirectory() as other, patch.object(appdata, 'DATA_DIR', Path(other)):
            self.assertEqual(call('games')['games'], [])
            with self.assertRaises(NotFound):
                call('load', id=saved[0]['id'])


class EngineTest(unittest.TestCase):
    def test_engine_may_castle_and_receives_chess960_even_for_518(self):
        with patch.object(engine_service, 'player') as player, patch.object(engine_service, 'bot_move') as play:
            play.return_value = chess.Move.from_uci('e1h1')
            state = call('bot', seed=518, moves=CLASSIC_CASTLE, level=7)
            self.assertTrue(play.call_args.args[1].chess960)
            self.assertEqual(player.call_args.kwargs['strength']['Skill Level'], 7)
            self.assertEqual(state['san'], 'O-O')

    def test_engine_failure_does_not_expose_local_paths(self):
        with patch.object(engine_service, 'player', side_effect=chess.engine.EngineError('/private/path')):
            with self.assertRaises(Unavailable) as error:
                call('bot', seed=3)
        self.assertNotIn('private', str(error.exception))

    @unittest.skipUnless(engine_service.ENGINE_PATH.is_file(), 'Requires Stockfish')
    def test_live_stockfish_play_and_review(self):
        self.addCleanup(engines.POOL.close_all)
        for seed, moves in ((3, ['f1g1']), (518, CLASSIC_CASTLE + ['e1h1'])):
            state = call('position', seed=seed, moves=moves)
            response = call('bot', seed=seed, moves=moves, level=2)
            self.assertIn(response['uci'], state['legal'])
            analysis = call('review', seed=seed, moves=moves)
            self.assertIn(analysis['best'], state['legal'])
            for line in analysis['lines']:
                replay = chess960.Line(seed, moves + line['uci'])
                self.assertEqual([m['san'] for m in replay.moves[len(moves):]], line['moves'])
