"""The translation checks and clean-ups (translate_content.py) that stand between a model and the app."""
import unittest

from torre.tools import translate_content as tc


class CheckTests(unittest.TestCase):
    def test_a_translation_must_keep_cues_squares_moves_and_placeholders(self):
        english = 'Knight to d4 attacks the queen. [move] Then Nxc2+ wins {{count}} <strong>pawns</strong>.'
        good = 'El caballo a d4 ataca a la dama. [move] Luego Nxc2+ gana {{count}} <strong>peones</strong>.'
        self.assertEqual(tc.problems(english, good), [])
        self.assertIn('[move] cues', tc.problems(english, good.replace(' [move]', '')))
        self.assertIn('square names', tc.problems(english, good.replace('d4', 'd5')))
        self.assertIn('move notation', tc.problems(english, good.replace('Nxc2+', 'Cxc2+')))
        self.assertIn('{{placeholders}}', tc.problems(english, good.replace('{{count}}', '{{n}}')))
        self.assertIn('em dash', tc.problems(english, good.replace('. ', ' — ', 1)))

    def test_tidy_fixes_what_models_often_get_wrong(self):
        self.assertEqual(tc.tidy('¡Cápturalo con tu torre. Bien  hecho — sí.'), '¡Captúralo con tu torre! Bien hecho, sí.')

    def test_prompt_shaped_leftovers_are_removed(self):
        self.assertEqual(tc.strip_artifacts('Meet the king.', '4. "Conoce *al* rey."'), 'Conoce al rey.')
        self.assertEqual(tc.strip_artifacts('1. e4 is popular.', '1. e4 es popular.'), '1. e4 es popular.')

    def test_a_note_that_starts_with_a_move_keeps_only_its_move_number(self):
        strip = tc.strip_artifacts
        # A white move, wrapped in the item number and quotes.
        self.assertEqual(strip('18.Bd6!! The famous move.', "1. '18.Bd6!! La jugada famosa.'"), '18.Bd6!! La jugada famosa.')
        self.assertEqual(strip('22.Rxa1: the queen is recaptured.', '22. Rxa1: la dama es recapturada.'),
                         '22.Rxa1: la dama es recapturada.')
        # A black move, two items and three quotes deep.
        self.assertEqual(strip('19...e5: Bauer opens a path.', '2. "3. «19...e5: Bauer abre un camino. »"'),
                         '19...e5: Bauer abre un camino.')
        # A move number in the middle of the sentence stays as it is.
        self.assertEqual(strip('15.Bxh7+! The king must take, and 16.Qxh5+ wins the knight back.',
                               "1. '15.Bxh7+! El rey debe tomar, y 16.Qxh5+ recupera el caballo.'."),
                         '15.Bxh7+! El rey debe tomar, y 16.Qxh5+ recupera el caballo.')
        self.assertEqual(strip('Then 16.Qxh5+ wins.', '3. "Luego 16. Qxh5+ gana."'), 'Luego 16. Qxh5+ gana.')
        # Portuguese writes the moves with its own piece letters.
        self.assertEqual(strip('18.Qg4+: the queen keeps checking.', '1. “18.Dg4+: a dama continua dando xeque.”'),
                         '18.Dg4+: a dama continua dando xeque.')

    def test_quotes_around_the_whole_line_go_but_quoted_words_stay(self):
        self.assertEqual(tc.strip_artifacts('When it works', "'Cuando funciona.'."), 'Cuando funciona.')
        self.assertEqual(tc.strip_artifacts('Quick one before bed?', '“¿Una rápida antes de dormir?”'), '¿Una rápida antes de dormir?')
        self.assertEqual(tc.strip_artifacts('The "Immortal Game" was played in 1851.', '3. «La Inmortal» se jugó en 1851.'),
                         '«La Inmortal» se jugó en 1851.')
        self.assertEqual(tc.strip_artifacts('"Patzer sees a check."', '2. "Patzer ve un jaque."'), '"Patzer ve un jaque."')


if __name__ == '__main__':
    unittest.main()


class VoiceLineTests(unittest.TestCase):
    def test_every_voice_json_line_is_recorded_in_both_languages(self):
        from torre.voice import narrate
        # voice.json is written natively per language; each language's file is recorded in full.
        self.assertIn('Another one bites the dust!', narrate.all_lines('en'))
        self.assertIn('¡Otro que muerde el polvo!', narrate.all_lines('es'))
        self.assertIn('Lo lograste al segundo intento. ¿Puedes repetirlo?', narrate.all_lines('es'))
        self.assertIn('You found it on the second try. Can you do it again?', narrate.all_lines('en'))
