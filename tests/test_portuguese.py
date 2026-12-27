"""Portuguese: every text is there, and the moves it quotes are real moves written in Portuguese letters."""
import json
import unittest
from unittest.mock import patch

import chess

from torre import translations
from torre.learning import endgames, lessons, openings
from torre.tools import translate_content as tc

LANG = 'pt'
ENGLISH_LETTERS = str.maketrans('RDTBC', 'KQRBN')
# Moves named as what could follow, two plies past anything on the board.
COULD_FOLLOW = {('philidor-traps', 'fxe6'), ('interference', 'exd8')}


def boards(lesson):
    """Every position a lesson shows or plays through, its side lines included."""
    for step in lesson['steps']:
        if not step.get('fen'):
            continue
        for line in (step.get('moves') or [], step.get('demo') or [], *(b.get('moves') or [] for b in step.get('branches') or ())):
            board = chess.Board(step['fen'])
            yield board.copy()
            for move in line:
                board.push_uci(move['uci'])
                yield board.copy()


def playable(lesson):
    """The moves either side could make in those positions, without + or #."""
    moves = set()
    for board in boards(lesson):
        for turn in chess.COLORS:
            side = board.copy(stack=False)
            side.turn = turn
            if turn != board.turn:
                side.ep_square = None
            moves.update(side.san(move).rstrip('+#') for move in side.legal_moves)
    return moves


class MoveLetters(unittest.TestCase):
    def test_moves_take_portuguese_letters_and_other_languages_keep_theirs(self):
        self.assertEqual(translations.moves('Nf3 e5 Bb5 Qxd8+ Rae1 Kg1 O-O e8=Q', 'pt'), 'Cf3 e5 Bb5 Dxd8+ Tae1 Rg1 O-O e8=D')
        self.assertEqual(translations.moves('Nf3', 'en'), 'Nf3')

    def test_the_tool_refuses_english_letters_and_european_words(self):
        english = 'Nf3 attacks the {{count}} pawns.'
        self.assertEqual(tc.problems(english, 'Cf3 ataca os {{count}} peões.', 'pt'), [])
        self.assertIn('move notation', tc.problems(english, 'Nf3 ataca os {{count}} peões.', 'pt'))
        self.assertIn('not Brazilian Portuguese', tc.problems('Look at the screen.', 'Olhe para o ecrã.', 'pt'))


class Texts(unittest.TestCase):
    lang = LANG

    def test_every_text_the_app_shows_has_its_translation(self):
        for source in tc.SOURCES.values():
            for label, _, items, write in source.groups(self.lang):
                with self.subTest(group=label):
                    written = self.written(write, items)
                    self.assertEqual([key for key in items if key not in written], [])
                    wrong = {tc.place(key): issues for key, english in items.items()
                             if english and (issues := tc.problems(english, written[key], self.lang))}
                    self.assertEqual(wrong, {})

    def written(self, write, items):
        """The committed overlay, read back by the keys the tool writes it with."""
        seen = {}
        with patch.object(tc, '_write_json', lambda path, data: seen.update(path=path, shape=data)):
            write({key: json.dumps(key) for key in items})
        overlay = json.loads(seen['path'].read_text(encoding='utf-8'))
        own = dict(tc._flatten(overlay))
        return {tuple(json.loads(key)): own[path] for path, key in tc._flatten(seen['shape']) if path in own and key.startswith('[')}

    def test_endgames_are_explained_in_every_language(self):
        for position in endgames.POSITIONS:
            for field in ('title', 'explain'):
                self.assertEqual(set(position[field]), set(translations.LANGS), position['id'])
                self.assertEqual(tc.problems(position[field]['en'], position[field][self.lang], self.lang), [], position['id'])


class ServerMessages(unittest.TestCase):
    def test_a_message_that_carries_a_value_is_translated_around_it(self):
        self.assertEqual(translations.message('Maia 1500 is not installed.', LANG), 'Maia 1500 não está instalado.')
        self.assertEqual(translations.message('Maia 1500 is not installed.', 'en'), 'Maia 1500 is not installed.')
        self.assertEqual(translations.message('Something new.', LANG), 'Something new.')

    def test_engines_are_described_in_every_language(self):
        from torre.analysis import engines
        for lang in ('es', 'pt', 'de'):
            for engine in engines.BUILTIN_ENGINES:
                with self.subTest(lang=lang, engine=engine['id']):
                    self.assertNotEqual(translations.message(engine['description'], lang), engine['description'])

    def test_an_opening_line_is_typed_in_either_language(self):
        english = openings.parse_line('1. e4 e5 2. Nf3 Nc6 3. Bb5')
        self.assertEqual(openings.parse_line('1. e4 e5 2. Cf3 Cc6 3. Bb5', LANG), english)
        self.assertEqual(openings.parse_line('1. e4 e5 2. Nf3 Nc6 3. Bb5', LANG), english)
        with self.assertRaisesRegex(ValueError, '^Cf5 is not a legal move'):
            openings.parse_line('1. e4 e5 2. Cf5', LANG)


class QuotedMoves(unittest.TestCase):
    lang = LANG
    english_letters = ENGLISH_LETTERS

    def test_moves_quoted_in_the_lessons_are_legal(self):
        loaded, errors = lessons.load_all()
        self.assertFalse(errors)
        quoted = 0
        for slug, lesson in loaded.items():
            overlay = json.loads((lessons.LESSONS_DIR / self.lang / f'{slug}.json').read_text(encoding='utf-8'))
            moves = playable(lesson)
            for path, text in tc._flatten(overlay):
                for san in tc.SAN_IN[self.lang].findall(text):
                    quoted += 1
                    english = san.rstrip('+#').translate(self.english_letters)
                    if (slug, english) not in COULD_FOLLOW:
                        with self.subTest(lesson=slug, at=path, move=san):
                            self.assertIn(english, moves)
        self.assertGreater(quoted, 400)


if __name__ == '__main__':
    unittest.main()
