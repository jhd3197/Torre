"""Legal positions with fixed engine lines. Scores are always White's."""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import chess

from torre.analysis import analyze, game_export, novelty, pgn_export, scoring
from tests.test_scoring import FakeEngine


class Badges(unittest.TestCase):
    def check(self, name, fen, uci, cp, *, end=None, alt=None, best=None, reply=None, bait=None,
              gap=None, pv=(), elapsed=None):
        board = chess.Board(fen)
        move = board.parse_uci(uci)
        before = dict(cp=cp, best=best or uci, alternative=(alt, None) if alt is not None else None)
        after = dict(cp=cp if end is None else end, best=reply, second=bait, pv=pv,
                     alternative=(gap, None) if gap is not None else None)
        flags = scoring.classify(board, move, before, after, elapsed=elapsed)
        self.assertEqual(scoring.grade(flags), name, flags)
        self.assertEqual(board.fen(), fen)
        return flags

    def test_tactics_need_actual_alternatives_and_follow_up(self):
        trap = '1k5r/5P2/p1r5/2b5/Ppp5/1P1nB1P1/5P1P/3R1RK1 w - - 0 28'
        result = self.check('devious', trap, 'b3c4', 126, reply='d3b2', bait='d3f2', gap=494)
        self.assertEqual(result['trap'], {'bait': 'Nxf2', 'defense': 'Nb2'})
        self.check('best', trap, 'b3c4', 126, reply='d3b2', bait='d3f2')
        self.check('tricky', 'r1bq1rk1/pp1n1ppp/2p1pn2/b2pN3/2PP4/P1NBP3/1P3PPP/R1BQ1RK1 b - - 4 9',
                   'd7e5', 13, end=15, reply='d4e5', bait='c3d5', gap=-665)
        self.check('double-edged', 'rn1q1rk1/1pp2pb1/3p1npp/p2Pp3/2P1P1P1/2N1B2b/PP2BP1N/R2QK2R b KQ - 0 13',
                   'f6e4', 67, alt=232, end=74, reply='c3e4', gap=-120)
        self.check('clinical', 'r2k4/pbqnbQp1/1p2B3/2prP1B1/8/6P1/PP3P1P/R4RK1 w - - 6 23',
                   'f7g8', 950, reply='d7f8', pv=['d7f8', 'g8f8'])
        sacrifice = 'rn3rk1/1pp3b1/3p2pp/p2Ppp2/2P1q1P1/3BB3/PP1K4/R2Q2R1 b - - 1 23'
        flags = self.check('speculative', sacrifice, 'e4d3', 120, end=271, best='e4e3', reply='d2d3')
        self.assertTrue(scoring.counts_as_error(flags))
        self.check('best', sacrifice, 'e4d3', 271, reply='d2d3')

    def test_position_and_defense(self):
        self.check('prophylactic', 'rnbqkb1r/ppppp1pp/5n2/8/3Pp3/2N2P2/PPP3PP/R1BQKBNR b KQkq - 0 4',
                   'd7d5', 2, end=0)
        self.check('patient', 'r3k2r/pp3ppp/8/2p1p3/2P1P3/8/PP3PPP/R3K2R w KQkq - 0 20',
                   'a1b1', 130, alt=50)
        self.check('suffocating', 'k7/b7/8/8/8/8/2PPPPPP/1R2K3 w - - 0 33', 'b1a1', 150)
        self.check('clutch', 'r1bq1rk1/pp3ppp/2p1pn2/b2pn3/2PP4/P1NBP3/1P3PPP/R1BQ1RK1 w - - 0 10',
                   'd4e5', 15, alt=-665, end=30)
        self.check('resourceful', '3r3r/1Qpk2p1/p4b2/2p4p/2Nq2b1/2p4P/PPP3P1/R4R1K w - - 4 25',
                   'c4b6', -205, alt=-352)
        self.check('resilient', '7r/2Q3pk/p4R2/2p4p/2q3bP/2P3R1/P1P3PK/3r4 w - - 0 38',
                   'f6f5', -330, alt=-527, end=-288)

    def test_errors_keep_severity_and_hasty_requires_time_and_tactic(self):
        wings = 'r5k1/8/8/6n1/8/8/N7/4K2R w - - 0 20'
        knight = '4k3/8/8/4p3/8/5N2/8/4K3 w - - 0 20'
        self.check('tunnel-visioned', wings, 'h1h5', 0, end=-120, best='a2b4', reply='a8a2')
        self.check('greedy', 'r5k1/p7/8/8/8/8/8/R3K3 w - - 0 20', 'a1a7', 0, end=-120, best='e1e2', reply='a8a7')
        self.check('timid', knight, 'f3g1', 300, end=150, best='f3e5')
        self.check('slip', knight, 'f3g1', 0, end=-65, best='f3e5')
        for elapsed, name in [(None, 'mistake'), (2.1, 'mistake'), (-1, 'mistake'), (2, 'hasty')]:
            flags = self.check(name, wings, 'e1e2', 0, end=-120, best='a2b4', reply='a8a2', elapsed=elapsed)
            self.assertEqual(flags['class'], 'mistake')
        self.check('mistake', wings, 'e1e2', 0, end=-120, best='a2b4', elapsed=1)
        self.check('blunder', wings, 'e1e2', 0, end=-500, best='a2b4', reply='a8a2', elapsed=1)

    def test_novel_requires_a_database_and_only_marks_first_departure(self):
        pgn = '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 *'
        rec = {'id': 'test', 'pgn': pgn, 'user_color': 'white'}
        with tempfile.TemporaryDirectory() as folder, patch.object(novelty.masters, '_folders', return_value=[Path(folder)]):
            self.assertIsNone(novelty.first_departure(['e4', 'e5']))
            Path(folder, 'A.pgn').write_text('[Event "A"]\n\n1. e4 c5 *')
            Path(folder, 'B.pgn').write_text('[Event "B"]\n\n1. e4! {a} e5 (1... c6) 2. Bc4 *')
            self.assertIsNone(novelty.first_departure(['e4', 'e5', 'Bc4']))
            analysis = analyze.analyze_game(FakeEngine(), rec, 1)
            grades = [scoring.grade(g) for g in analysis['move_grades']]
            self.assertEqual([i + 1 for i, grade in enumerate(grades) if grade == 'novel'], [3])
            self.assertEqual(analysis['grades']['novel'], 1)
            self.assertEqual(game_export.game_report(pgn, analysis)['quality']['moves'][2]['grade'], 'novel')
            self.assertIn('Novel move.', pgn_export.annotated_pgn(pgn, analysis))
