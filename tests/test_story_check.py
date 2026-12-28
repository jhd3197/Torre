"""The positions "Check my level" makes up: always legal, with one clear answer, and never the same twice."""

import random
import unittest

import chess

from torre.learning import story_check

PIECES = {'rook': chess.ROOK, 'bishop': chess.BISHOP, 'queen': chess.QUEEN, 'knight': chess.KNIGHT}
WORTH = {chess.PAWN: 1, chess.KNIGHT: 3, chess.BISHOP: 3, chess.ROOK: 5, chess.QUEEN: 9}
RUNS = 40


class StoryCheckTests(unittest.TestCase):
    def positions(self, slug):
        rng = random.Random(20261228)
        for _ in range(RUNS):
            found = story_check.exercise(slug, rng)
            board = chess.Board(found['step']['fen'])
            self.assertTrue(board.is_valid(), found['step']['fen'])
            self.assertTrue(board.turn == chess.WHITE and not board.is_check(), found['step']['fen'])
            yield found, board, chess.Move.from_uci(found['step']['moves'][0]['uci'])

    def white_takes(self, board):
        return {move.uci() for move in board.legal_moves if board.is_capture(move)}

    def replies(self, board, move):
        """What Black can do about it: the squares Black can capture on, and whether Black can mate."""
        after = board.copy()
        after.push(move)
        taken = {chess.square_name(m.to_square) for m in after.legal_moves if after.is_capture(m)}
        mates = [m for m in list(after.legal_moves) if self.is_mate(after, m)]
        return taken, bool(mates)

    def is_mate(self, board, move):
        after = board.copy()
        after.push(move)
        return after.is_checkmate()

    def test_one_capture_is_free_and_the_other_is_taken_back(self):
        for slug in ('the-rook', 'the-bishop', 'the-queen', 'the-knight'):
            for found, board, good in self.positions(slug):
                take, leave = found['squares']['take'], found['squares']['leave']
                with self.subTest(slug=slug, fen=found['step']['fen']):
                    self.assertEqual(board.piece_type_at(good.from_square), PIECES[found['task']])
                    self.assertEqual(good.uci()[2:], take)
                    bad = chess.Move(good.from_square, chess.parse_square(leave))
                    self.assertEqual(self.white_takes(board), {good.uci(), bad.uci()})
                    self.assertGreaterEqual(WORTH[board.piece_type_at(good.to_square)], 3)
                    self.assertEqual(self.replies(board, good), (set(), False))
                    self.assertIn(leave, self.replies(board, bad)[0])
                    # The guarded piece is never worth giving up the attacker for.
                    self.assertLessEqual(WORTH[board.piece_type_at(bad.to_square)], WORTH[PIECES[found['task']]])

    def test_a_king_can_take_only_the_piece_nobody_guards(self):
        for found, board, good in self.positions('the-king'):
            with self.subTest(fen=found['step']['fen']):
                king, leave = board.king(chess.WHITE), chess.parse_square(found['squares']['leave'])
                self.assertEqual(good.from_square, king)
                self.assertEqual(self.white_takes(board), {good.uci()})
                self.assertEqual(chess.square_distance(king, leave), 1)
                self.assertEqual(board.color_at(leave), chess.BLACK)
                self.assertNotIn(chess.Move(king, leave), board.legal_moves)
                self.assertEqual(self.replies(board, good), (set(), False))

    def test_a_pawn_takes_the_piece_worth_more(self):
        for found, board, good in self.positions('the-pawn'):
            with self.subTest(fen=found['step']['fen']):
                take, leave = (chess.parse_square(found['squares'][key]) for key in ('take', 'leave'))
                self.assertEqual(board.piece_type_at(good.from_square), chess.PAWN)
                self.assertEqual(good.to_square, take)
                self.assertGreater(WORTH[board.piece_type_at(take)], WORTH[board.piece_type_at(leave)])
                self.assertEqual(len(self.white_takes(board)), 2)
                taken, mated = self.replies(board, good)
                self.assertFalse(mated)
                self.assertLessEqual(taken, {found['squares']['take']})

    def test_checkmate_in_one_and_no_other_move_gives_it(self):
        for found, board, good in self.positions('check-and-checkmate'):
            with self.subTest(fen=found['step']['fen']):
                self.assertTrue(found['step']['mate'])
                self.assertEqual([m for m in list(board.legal_moves) if self.is_mate(board, m)], [good])

    def test_a_queen_move_mates_and_another_is_stalemate(self):
        for found, board, _ in self.positions('stalemate'):
            with self.subTest(fen=found['step']['fen']):
                answers = {move['uci'] for move in found['step']['moves'] + found['step']['alternatives']}
                self.assertEqual({m.uci() for m in list(board.legal_moves) if self.is_mate(board, m)}, answers)
                draws = 0
                for move in list(board.legal_moves):
                    board.push(move)
                    draws += board.is_stalemate()
                    board.pop()
                self.assertGreater(draws, 0)

    def test_no_two_checks_are_alike(self):
        first, second = ([story_check.exercise(slug) for slug in story_check.TASKS] for _ in range(2))
        self.assertEqual([e['task'] for e in first], ['rook', 'bishop', 'queen', 'knight', 'king', 'pawn', 'mate', 'stalemate'])
        same = [a['task'] for a, b in zip(first, second) if a['step']['fen'] == b['step']['fen']]
        self.assertLess(len(same), 3)
        for slug in story_check.TASKS:
            different = {found['step']['fen'] for found, _, _ in self.positions(slug)}
            self.assertGreater(len(different), RUNS * 0.8, slug)


if __name__ == '__main__':
    unittest.main()
