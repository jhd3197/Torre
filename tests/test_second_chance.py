import unittest

import chess

from torre import translations
from torre.learning import lessons, puzzles
from torre.learning.second_chance import second_chance
from torre.voice import narrate


class SecondChanceTests(unittest.TestCase):
    def test_every_safe_move_counts_and_every_miss_has_a_legal_mate(self):
        board = chess.Board()
        for san in ('f3', 'e5', 'g4', 'Qh4#'):
            board.push_san(san)
        original = board.fen()
        moment = second_chance(board, chess.WHITE)
        self.assertEqual(board.fen(), original)
        self.assertEqual(len(board.move_stack), 4)
        self.assertEqual(moment['goal'], 'defend')
        self.assertEqual(moment['replies']['g2g4']['san'], 'Qh4#')
        self.assertGreater(len(moment['answers']), 1)
        start = chess.Board(moment['fen'])
        self.assertEqual(set(moment['choices']), {m.uci() for m in start.legal_moves})
        for move in start.legal_moves:
            start.push(move)
            mates = {m.uci() for m in start.legal_moves if start.san(m).endswith('#')}
            self.assertEqual(move.uci() in moment['answers'], not mates)
            if mates:
                self.assertIn(moment['replies'][move.uci()]['uci'], mates)
            start.pop()
        self.assertIsNone(second_chance(board, chess.BLACK))

    def test_missed_win_all_mating_moves_and_either_color(self):
        for board in (chess.Board('7k/8/6K1/8/8/Q7/8/8 w - - 0 1'),
                      chess.Board('7k/8/6K1/8/8/Q7/8/8 w - - 0 1').mirror()):
            answers = {m.uci() for m in board.legal_moves if board.san(m).endswith('#')}
            self.assertGreater(len(answers), 1)
            color = board.turn
            board.push(next(m for m in board.legal_moves if m.uci() not in answers))
            moment = second_chance(board, color)
            self.assertEqual(moment['goal'], 'finish')
            self.assertEqual(set(moment['answers']), answers)

    def test_spacing_is_optional_distinct_and_available(self):
        history = [{'id': key, 'result': 'missed' if key == 'a' else 'solved'} for key in 'abc']
        packs = {'by_id': {'a': {}}}
        self.assertIsNone(puzzles.spaced_retry(packs, history[:2]))
        self.assertIsNone(puzzles.spaced_retry(packs, history[:2] + history[1:2]))
        self.assertIsNone(puzzles.spaced_retry({'by_id': {}}, history))
        self.assertEqual(puzzles.spaced_retry(packs, history), 'a')
        self.assertIsNone(puzzles.spaced_retry(packs, history + [history[0]]))

    def test_quiz_and_recorded_branch_prompts(self):
        loaded, errors = lessons.load_all()
        self.assertFalse(errors)
        quiz = loaded['check-and-checkmate']['steps'][-1]
        board = chess.Board(quiz['fen'])
        self.assertTrue(board.is_check())
        for answer, move in zip(quiz['options'], ('b5a6', 'e1d1', 'b5e2', 'b5e8'), strict=True):
            m = chess.Move.from_uci(move)
            self.assertTrue(board.is_pseudo_legal(m))
            self.assertEqual(not board.is_legal(m), answer['correct'])
        for lang in translations.LANGS:
            lines = set(narrate.all_lines(lang))
            for slug in ('legals-mate', 'fried-liver'):
                localized = lessons.localize(loaded[slug], lang)
                step = next(s for s in localized['steps'] if s['id'] == 'if-they-dont-fall')
                for branch in [step, *step['branches']]:
                    self.assertIn(branch['afterReply'], lines)
                    self.assertIn(branch['success'], lines)
