"""Why a move that a language model named cannot be played (torre.games.impossible)."""
import unittest

import chess

from torre.games.impossible import explain


def after(line):
    board = chess.Board()
    for uci in line.split():
        board.push_uci(uci)
    return board


ITALIAN = after('e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 d2d3 f8c5 c2c3 d7d6 e1g1 a7a6 f1e1 e8g8')


class ExplainTests(unittest.TestCase):
    def why(self, board, move):
        return (explain(board, move) or {}).get('why')

    def test_a_legal_move_has_nothing_to_explain(self):
        for move in ('Bb3', 'b2b4', 'Nbd2', 'h3', 'Bxf7+', 'Bb3!'):
            self.assertIsNone(explain(ITALIAN, move), move)

    def test_each_reason_a_viewer_can_be_told(self):
        for move, why in {
                'Bxa3': 'blocked', 'Qh5': 'blocked', 'Rxf6': 'reach', 'Bxe5': 'reach', 'O-O': 'castle', 'c5': 'pawn', 'Rd1': 'own',
                'Nf3': 'there', 'e7e5': 'gone', 'e5d4': 'theirs', 'Nd2': 'unclear', 'bishop to e3': 'words', '14. Bb3': 'words', '': 'words'}.items():
            self.assertEqual(self.why(ITALIAN, move), why, move)

    def test_a_piece_that_was_taken_is_gone(self):
        lone = chess.Board('4k3/8/8/8/7q/8/5P2/4K3 w - - 0 1')
        self.assertEqual(explain(lone, 'Rxh4'), {'move': 'Rxh4', 'why': 'gone', 'piece': 'rook', 'to': 'h4'})
        self.assertEqual(self.why(lone, 'f3'), 'king')  # the pawn shields the king from the queen

    def test_two_squares_sideways_is_castling_only_from_home(self):
        self.assertEqual(self.why(chess.Board('4k3/8/8/8/8/8/8/4K3 w - - 0 1'), 'Kg1'), 'castle')
        self.assertEqual(self.why(chess.Board('4k3/8/8/8/8/8/8/3K4 w - - 0 1'), 'Kf1'), 'reach')

    def test_the_piece_and_its_squares_are_named_for_the_board(self):
        self.assertEqual(explain(ITALIAN, 'Bxa3'), {'move': 'Bxa3', 'why': 'blocked', 'piece': 'bishop', 'to': 'a3', 'from': 'c1'})

    def test_a_long_answer_is_cut_and_an_empty_one_shown_as_a_dash(self):
        self.assertLessEqual(len(explain(ITALIAN, 'Nxe5 wins a pawn because the knight on c6 is pinned')['move']), 24)
        self.assertEqual(explain(ITALIAN, '  ')['move'], '–')


if __name__ == '__main__':
    unittest.main()
