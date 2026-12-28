"""German chess notation, lesson overlays and narration."""
from contextlib import redirect_stdout
from io import StringIO
import unittest
from unittest.mock import patch

import chess

from tests import test_portuguese
from torre import translations
from torre.coaching.coach_lessons import Lines
from torre.learning import lessons, openings
from torre.tools import translate_content
from torre.voice import narrate


class Texts(test_portuguese.Texts):
    lang = 'de'


class QuotedMoves(test_portuguese.QuotedMoves):
    lang = 'de'
    english_letters = str.maketrans('KDTLS', 'KQRBN')


class German(unittest.TestCase):
    def test_messages_and_openings_preserve_names_and_fallback(self):
        self.assertEqual(translations.message('Maia 1500 is not installed.', 'de'), 'Maia 1500 ist nicht installiert.')
        self.assertEqual(translations.message('Unknown source message.', 'de'), 'Unknown source message.')
        self.assertEqual(translations.opening_name('Sicilian Defense: Najdorf Variation', 'de'),
                         'Sizilianische Verteidigung: Najdorf-Variante')

    def test_move_letters_and_opening_input(self):
        self.assertEqual(translations.language('de-DE'), 'de')
        self.assertEqual(translations.moves('Nf3 Bb5 Qxd8+ Rae1 Kg1 O-O exd8=N#', 'de'),
                         'Sf3 Lb5 Dxd8+ Tae1 Kg1 O-O exd8=S#')
        english = '1. e4 e5 2. Nf3 Nc6 3. Bb5'
        self.assertEqual(openings.parse_line('1. e4 e5 2. Sf3 Sc6 3. Lb5', 'de'), openings.parse_line(english))
        self.assertEqual(openings.parse_line(english, 'de'), openings.parse_line(english))

    def test_moves_and_cues_survive_translation(self):
        line = 'Play [move] Nf3 to attack {{piece}}.'
        translated = 'Greif mit [move] Sf3 {{piece}} an.'
        self.assertEqual(translate_content.problems(line, translated, 'de'), [])
        self.assertIn('move notation', translate_content.problems(line, translated.replace('Sf3', 'Nf3'), 'de'))

    def test_lesson_keeps_the_same_board_and_progress(self):
        loaded, errors = lessons.load_all()
        self.assertFalse(errors)
        original = loaded['the-knight']
        localized = lessons.localize(original, 'de')
        self.assertEqual(localized['title'], 'Der Springer')
        self.assertEqual(localized['unit'], original['unit'])
        self.assertNotEqual(localized['unitTitle'], original['unit'])
        for key in ('id', 'fen', 'answer'):
            self.assertEqual([step.get(key) for step in localized['steps']], [step.get(key) for step in original['steps']])

    def test_generated_lessons_use_recorded_move_words(self):
        lines = Lines('de')
        spoken = lines.move_words(chess.Board(), chess.Move.from_uci('g1f3'))
        self.assertEqual(spoken, ['Springer nach f3'])
        self.assertIn(spoken[0], set(narrate.commentary_lines('de')))

    def test_no_silent_substitution_of_another_languages_voice(self):
        output = StringIO()
        with patch.object(narrate, 'all_lines', return_value=['Schach!']), \
                patch.object(narrate.shutil, 'which', return_value='ffmpeg'), \
                patch.object(narrate, 'speech') as speech, redirect_stdout(output):
            self.assertEqual(narrate.run('de', list_only=True), 0)
            self.assertEqual(narrate.run('de'), 1)
            speech.assert_not_called()
        self.assertIn('Schach!', output.getvalue())
        self.assertIn('--voice', output.getvalue())
