"""The row of positions on the Mistakes page: .venv/Scripts/python -m unittest tests.test_drill_row -v"""
import json
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest import mock

import chess

from torre.analysis import analyze, scoring
from torre.coaching import coach_lessons
from torre.learning import drill_row, drills
from torre.server import api_training, appdata, studio
from torre.server.routes import NotFound
from tests.test_training import BEFORE_NF6, PGN, equal, losing, record

NOW = datetime(2026, 10, 3, 12, tzinfo=timezone.utc)


def deck_of(count):
    return drills.build_deck([record(i, f'2026.09.{i:02d}') for i in range(1, count + 1)])


def fresh():
    return drills.load_state(Path(tempfile.gettempdir()) / 'no-such-drills.json')


def answer(deck, state, now, name='', right=True, xp=0):
    row = drill_row.load(deck, state, now, name)
    asked = drill_row.current(row)
    drills.review(state, asked, right, now)
    return asked, drill_row.mark(state, now, name, row, asked, right, xp)


class RowTests(unittest.TestCase):
    def test_a_day_asks_five_positions_and_keeps_them(self):
        deck, state = deck_of(12), fresh()
        first = drill_row.load(deck, state, NOW)
        self.assertEqual(len(first['ids']), drill_row.SIZE)
        answer(deck, state, NOW)
        # A new game with a slip in it does not change the row of a day that has begun.
        later = drill_row.load({**deck_of(13)}, state, NOW + timedelta(hours=3))
        self.assertEqual(later['ids'], first['ids'])
        self.assertEqual(drill_row.current(later), first['ids'][1])

    def test_a_missed_position_is_asked_again_after_the_others(self):
        deck, state = deck_of(3), fresh()
        missed, _ = answer(deck, state, NOW, right=False)
        others = [answer(deck, state, NOW, xp=5)[0] for _ in range(2)]
        self.assertNotIn(missed, others)
        again, row = answer(deck, state, NOW)
        self.assertEqual(again, missed)
        self.assertEqual(row['done'], {missed: 'fixed', others[0]: 'right', others[1]: 'right'})
        self.assertIsNone(drill_row.current(row))
        self.assertEqual(row['xp'], 10)

    def test_missed_twice_it_waits_for_another_day(self):
        deck, state = deck_of(1), fresh()
        answer(deck, state, NOW, right=False)
        asked, row = answer(deck, state, NOW, right=False)
        self.assertEqual(row['done'], {asked: 'later'})
        self.assertIsNone(drill_row.current(row))
        self.assertEqual(drill_row.further(deck, state, NOW)['ids'], [])
        self.assertEqual(drill_row.load(deck, state, NOW + timedelta(days=1))['ids'], [asked])

    def test_the_next_day_brings_two_reviews_and_three_new_ones(self):
        deck, state = deck_of(12), fresh()
        today = [answer(deck, state, NOW)[0] for _ in range(drill_row.SIZE)]
        tomorrow = drill_row.load(deck, state, NOW + timedelta(days=1))['ids']
        self.assertEqual(len(tomorrow), drill_row.SIZE)
        self.assertEqual(sum(cid in today for cid in tomorrow), drill_row.REVIEWS)
        # With nothing new left, all five are reviews.
        only_these = {cid: deck[cid] for cid in today}
        self.assertEqual(set(drill_row.load(only_these, state, NOW + timedelta(days=1))['ids']), set(today))

    def test_further_rows_repeat_nothing_and_pass_the_daily_limit(self):
        deck, state = deck_of(12), fresh()
        asked = [answer(deck, state, NOW)[0] for _ in range(drill_row.SIZE)]
        for size in (5, 2, 0):
            self.assertEqual(drill_row.waiting(deck, state, NOW), size)
            row = drill_row.further(deck, state, NOW)
            self.assertEqual(len(row['ids']), size)
            asked += [answer(deck, state, NOW)[0] for _ in range(size)]
        self.assertEqual(sorted(asked), sorted(deck))

    def test_a_run_asks_only_what_is_not_fixed(self):
        deck, state = deck_of(4), fresh()
        done, _ = answer(deck, state, NOW - timedelta(days=2), 'skill:fork')
        self.assertNotIn(done, drill_row.load(deck, state, NOW, 'skill:fork')['ids'])
        missed, _ = answer(deck, state, NOW - timedelta(days=2), 'skill:fork', right=False)
        self.assertIn(missed, drill_row.load(deck, state, NOW, 'skill:fork')['ids'])

    def test_an_answer_outside_the_row_or_given_twice_changes_nothing(self):
        deck, state = deck_of(2), fresh()
        asked, row = answer(deck, state, NOW)
        self.assertIs(drill_row.mark(state, NOW, '', row, asked, False), row)
        self.assertIs(drill_row.mark(state, NOW, '', row, 'elsewhere:1', True), row)


class DeckTests(unittest.TestCase):
    def test_new_positions_go_from_game_to_game(self):
        card = lambda game, ply, date, lost: {'id': f'{game}:{ply}', 'game_id': game, 'date': date, 'win_before': 80, 'win_after': 80 - lost}
        cards = [card('old', 3, '2026.09.01', 50), card('new', 5, '2026.09.08', 12), card('new', 9, '2026.09.08', 40)]
        self.assertEqual(list(drills.spread({c['id']: c for c in cards})), ['new:9', 'old:3', 'new:5'])

    def test_a_slip_too_small_for_the_worst_moves_still_gets_a_card(self):
        game = {'id': '1', 'pgn': PGN, 'user_color': 'black'}
        rec = {**record(1), 'user_color': 'black', 'worst_moves': [], 'moves': [{'ply': 6, 'class': 'blunder'}]}
        card = drills.slip_cards([rec], {'1': game}, {'1': {6}})['1:6']
        self.assertEqual((card['fen'], card['played'], card['best'], card['class'], card['phase']), (BEFORE_NF6, 'Nf6', 'g7g6', 'blunder', 'opening'))
        view = drills.card_view(card)
        self.assertEqual((view['played_uci'], view['win_after']), ('g8f6', 2.5))  # mate next move: as low as chances go
        self.assertNotIn('best', view)

    def test_a_move_of_your_own_says_what_it_would_have_kept(self):
        deck, state = deck_of(1), fresh()
        self.assertEqual(drills.answer(deck, state, '1:6', 'd8e7', equal, NOW)['win'], 50)
        self.assertLess(drills.answer(deck, state, '1:6', 'g8f6', losing, NOW)['win'], 10)
        self.assertIsNone(drills.answer(deck, state, '1:6', 'g7g6', losing, NOW)['win'])

    def test_the_piece_a_move_wins(self):
        won = lambda fen, uci: scoring.piece_won(chess.Board(fen), chess.Move.from_uci(uci))
        self.assertEqual(won('4k3/8/8/3n4/4P3/8/8/4K3 w - - 0 1', 'e4d5'), 'n')
        self.assertIsNone(won('4k3/8/2p5/3n4/8/8/8/3RK3 w - - 0 1', 'd1d5'))  # the pawn takes back
        self.assertIsNone(won(chess.STARTING_FEN, 'e2e4'))


class ApiTests(unittest.TestCase):
    """GET /api/drills, POST /api/drills/answer and /api/drills/more."""
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.data = Path(self.tmp.name)
        played = {'id': 'bot-1', 'date': '2026.09.08', 'user_color': 'black', 'result': '1-0', 'bot_id': '01-2', 'bot_name': 'Alon Luz',
                  'moves': ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6', 'h5f7']}
        rec = {**record('bot-1', '2026.09.08'), 'opponent': 'Alon Luz', 'user_color': 'black', 'moves': [{'ply': 6, 'class': 'blunder', 'san': 'Nf6'}]}
        (self.data / 'played.jsonl').write_text(json.dumps(played) + '\n', encoding='utf-8')
        (self.data / 'analysis.jsonl').write_text(json.dumps(rec) + '\n', encoding='utf-8')
        studio.use_data_dir(self.data)

    def ask(self, handler, **params):
        request = mock.Mock(payload=params, lang='en')
        request.arg = lambda key, default='': params.get(key, default)
        return handler(request)

    def test_a_position_brings_its_game_and_the_move_played(self):
        view = self.ask(api_training.drills_next)
        card = view['card']
        self.assertEqual((card['id'], card['bot'], card['opponent'], card['played'], card['played_uci']), ('bot-1:6', '01-2', 'Alon Luz', 'Nf6', 'g8f6'))
        self.assertEqual([(p['id'], p['status'], p['bot']) for p in view['row']], [('bot-1:6', None, '01-2')])
        self.assertEqual((view['solved'], view['total']), (0, 1))
        self.assertNotIn('best', card)

    def test_an_answer_says_why_in_the_coachs_words(self):
        with mock.patch.object(api_training.engine_service, 'evaluate', losing), \
             mock.patch.object(api_training.engine_service, 'ENGINE_PATH', self.data / 'played.jsonl'):
            wrong = self.ask(api_training.drills_answer, id='bot-1:6', move='g8f6')
            self.assertFalse(wrong['correct'])
            self.assertEqual((wrong['why']['skill'], wrong['why']['line']), ('mate-in-one', 'This move allowed checkmate in one.'))
            self.assertEqual((wrong['why']['reply'], wrong['why']['reply_san']), ('h5f7', 'Qxf7#'))
            self.assertEqual(wrong['why']['kind'], 'allowed')
            self.assertEqual(wrong['why']['rule'], coach_lessons.Lines('en').skill('mate-in-one', 'idea'))  # what to do next time
            self.assertEqual((wrong['next']['row'][0]['status'], wrong['next']['card']['id']), ('missed', 'bot-1:6'))
            right = self.ask(api_training.drills_answer, id='bot-1:6', move='g7g6')
        self.assertEqual((right['next']['row'][0]['status'], right['next']['card'], right['next']['solved']), ('fixed', None, 1))
        self.assertEqual(self.ask(api_training.drills_more)['row'], [])

    def test_a_run_holds_the_slips_of_one_weakness_or_one_part_of_the_game(self):
        weakness = self.ask(api_training.drills_next, skill='mate-in-one')
        self.assertEqual((weakness['card']['id'], weakness['title']), ('bot-1:6', 'Mate in one'))
        self.assertIsNone(self.ask(api_training.drills_next)['title'])
        self.assertIsNone(self.ask(api_training.drills_next, skill='fork')['card'])
        self.assertIsNone(self.ask(api_training.drills_next, phase='endgame')['card'])
        with self.assertRaises(NotFound):
            self.ask(api_training.drills_next, skill='juggling')
        with self.assertRaises(NotFound):
            self.ask(api_training.drills_next, phase='lunch')


if __name__ == '__main__':
    unittest.main()
