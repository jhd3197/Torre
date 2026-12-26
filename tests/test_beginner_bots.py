"""Beginner character choices, their scope in Play, and a comparison with real Stockfish."""
import random
import unittest
from contextlib import nullcontext
from types import SimpleNamespace
from unittest.mock import patch

import chess
import chess.engine

from torre.analysis import bot_style, engine_service, engines
from torre.server import api_board


class BeginnerBots(unittest.TestCase):
    def test_forced_moves_and_position_history(self):
        forced = chess.Board('7k/8/6K1/8/8/8/8/7R b - - 0 1')
        self.assertEqual(bot_style.beginner_choice(forced, 350, 1), (chess.Move.from_uci('h8g8'), False, False))
        board, rng = chess.Board(), random.Random(42)
        for _ in range(100):
            if board.is_game_over(claim_draw=True):
                break
            before = board.fen(), list(board.move_stack)
            move, _, _ = bot_style.beginner_choice(board, 450, 0.44, rng=rng)
            self.assertIn(move, board.legal_moves)
            self.assertEqual((board.fen(), board.move_stack), before)
            board.push(move)

    def test_habits_and_slips_do_not_need_a_second_engine_search(self):
        board, rng = chess.Board(), random.Random(19)
        style = bot_style.parse({'quirk': 'knights', 'chance': 1})
        move, slipped, styled = bot_style.beginner_choice(board, 380, 0, style, rng)
        self.assertEqual((board.piece_type_at(move.from_square), slipped, styled), (chess.KNIGHT, False, True))
        self.assertEqual(bot_style.beginner_choice(board, 380, 1, style, rng)[1:], (True, False))
        opening = bot_style.parse({'opening': {'white': ['e4']}})
        self.assertEqual(bot_style.beginner_choice(board, 450, 0, opening, rng)[0].uci(), 'e2e4')
        # A default chance is valid too, including quirks with no fitting moves.
        self.assertFalse(bot_style.beginner_choice(board, 500, 0, bot_style.parse({'quirk': 'castle'}), rng)[2])

    def test_visible_captures_get_attention_but_beginner_can_miss_them(self):
        board = chess.Board()
        for uci in ('e2e4', 'e7e5', 'd1h5', 'b8c6', 'h5e5'):
            board.push_uci(uci)

        def takes(elo):
            rng = random.Random(17)
            slip = engines.strength_options({'id': 'stockfish'}, elo)[1]
            return sum(bot_style.beginner_choice(board, elo, slip, rng=rng)[0].uci() == 'c6e5' for _ in range(100))

        # The obvious recapture is a favorite at both levels, never automatic.
        self.assertLess(20, takes(350))
        self.assertLess(takes(350), takes(500))
        self.assertLess(takes(500), 95)

    def test_taper_is_fixed_by_the_selected_rating(self):
        def simple(elo):
            rng = random.Random(7)
            return sum(bot_style.beginner_choice(chess.Board(), elo, 0.4, rng=rng) is not None for _ in range(100))

        self.assertEqual(simple(500), 100)
        self.assertTrue(30 < simple(750) < 70)
        self.assertTrue(0 < simple(1100) < 20)
        self.assertEqual(simple(1320), 0)

    def test_play_distinguishes_characters_from_engine_settings(self):
        request = {'play': True, 'moves': ['e2e4'], 'level': 1, 'includeState': True}
        entry = {'id': 'stockfish', 'capabilities': {'skill_level': True}}
        with patch.object(api_board, '_installed_entry', return_value=entry), \
                patch.object(engine_service, 'player', return_value=nullcontext(object())), \
                patch.object(engine_service, 'bot_choice', return_value=(chess.Move.from_uci('e7e5'), False)) as normal, \
                patch.object(engine_service, 'move_reading', return_value={'before': 34, 'after': 22}) as reading:
            for settings in ({'elo': 450}, {'elo': 1150, 'phaseElo': {'opening': 350, 'middlegame': 900, 'endgame': 900}}):
                answer = api_board.engine(SimpleNamespace(payload={**request, **settings, 'read': True}))
                self.assertEqual(answer['played']['uci'], answer['best'])
                self.assertEqual(answer['before'], 34)
                self.assertIn(answer['elo'], (350, 450))
            self.assertEqual(reading.call_count, 2)
            normal.assert_not_called()
            for settings in ({}, {'elo': 450, 'engineId': 'stockfish'}, {'elo': 450, 'nodes': 40},
                             {'elo': 450, 'depth': 3}, {'elo': 1320}, {'elo': 1500}, {'elo': 2200}):
                with self.subTest(settings=settings):
                    normal.reset_mock()
                    api_board.engine(SimpleNamespace(payload={**request, **settings}))
                    normal.assert_called_once()

    def test_a_rated_bot_is_held_back_on_a_newer_stockfish(self):
        entry = {'id': 'stockfish', 'capabilities': {'skill_level': True}}
        request = {'play': True, 'moves': ['e2e4'], 'includeState': True}
        for version, settings, depth in (('19', {'elo': 2000}, 3), ('17.1', {'elo': 2000}, None), ('19', {'elo': 2000, 'depth': 7}, 7),
                                         ('19', {'level': 10}, None), ('19', {'elo': 2000, 'masterId': None}, 3)):
            with self.subTest(version=version, settings=settings), \
                    patch.object(api_board, '_installed_entry', return_value=entry), \
                    patch.object(engine_service, 'player', return_value=nullcontext(SimpleNamespace(id={'name': f'Stockfish {version}'}))), \
                    patch.object(engine_service, 'bot_choice', return_value=(chess.Move.from_uci('e7e5'), False)) as choice:
                api_board.engine(SimpleNamespace(payload={**request, **settings}))
                self.assertEqual(choice.call_args.kwargs['limit'].depth, depth)

    @unittest.skipUnless(engines.installed('stockfish'), 'Stockfish is not installed')
    def test_real_stockfish_candidates_do_not_confine_the_beginner(self):
        # A slip used to choose from only the first eight lines. Compare with the
        # actual old shortlist in two openings and two tactical positions.
        options, slip = engines.strength_options({'id': 'stockfish'}, 450)
        rng = random.Random(315)
        outside = 0
        with chess.engine.SimpleEngine.popen_uci(str(engines.resolve_engine('stockfish'))) as engine:
            engine.configure(options)
            for line in ('e2e4', 'd2d4 d7d5 c2c4', 'f2f3 e7e5 g2g4', 'e2e4 e7e5 d1h5 b8c6 f1c4 g8f6'):
                board = chess.Board()
                for uci in line.split():
                    board.push_uci(uci)
                infos = engine.analyse(board, chess.engine.Limit(depth=engine_service.SLIP_DEPTH),
                                       multipv=engine_service.SLIP_LINES, game=object())
                shortlist = {info['pv'][0] for info in infos}
                self.assertEqual(len(shortlist), 8)
                outside += sum(bot_style.beginner_choice(board, 450, slip, rng=rng)[0] not in shortlist for _ in range(32))
        self.assertGreater(outside, 32)
