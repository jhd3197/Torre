"""Opening names in Spanish and Portuguese: torre/tools/opening_names.py writes one table per language,
part by part, and translations.opening_name puts a name back together from it."""
import re
import unittest

from torre import translations
from torre.tools import opening_names


def words(text):
    return {w for w in re.split(r"[ \-/()]", re.sub(r"'s?\b", '', text)) if w}


class OpeningNameTableTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tables = {lang: opening_names.table(lang) for lang in opening_names.LANGS}

    def test_the_files_are_up_to_date(self):
        for lang, table in self.tables.items():
            with self.subTest(lang=lang):
                self.assertEqual(opening_names.path(lang).read_text(encoding='utf-8'), opening_names.render(table),
                                 'run python -m torre.tools.opening_names')

    def test_every_part_of_every_name_is_in_the_table(self):
        names = opening_names.english_names()
        self.assertGreater(len(names), 3000)
        every_part = {part for name in names for part in opening_names.parts(name)}
        for lang in opening_names.LANGS:
            with self.subTest(lang=lang):
                self.assertEqual(sorted(every_part - set(translations.content(lang, 'openings'))), [])

    def test_no_english_opening_word_is_left(self):
        for lang, table in self.tables.items():
            with self.subTest(lang=lang):
                english = opening_names.english_words(lang)
                self.assertTrue({'Defense', 'Variation', 'Attack', 'Gambit', 'Opening', 'Game', 'Line',
                                 'Accepted', 'Declined', 'Knight', 'Exchange', 'Indian'} <= english)
                self.assertEqual({part: text for part, text in table.items() if words(text) & english}, {})

    def test_an_unknown_word_stops_the_build(self):
        with self.assertRaisesRegex(ValueError, 'Zorblax'):
            opening_names.translate('Zorblax Variation', 'es')


class OpeningNameTests(unittest.TestCase):
    def test_common_openings_read_naturally(self):
        for name, es, pt in [
            ('Sicilian Defense: Najdorf Variation, English Attack',
             'Defensa Siciliana: Variante Najdorf, Ataque Inglés', 'Defesa Siciliana: Variante Najdorf, Ataque Inglês'),
            ("Queen's Gambit Declined: Orthodox Defense",
             'Gambito de Dama Rehusado: Defensa Ortodoxa', 'Gambito da Dama Recusado: Defesa Ortodoxa'),
            ('Ruy Lopez: Morphy Defense, Closed', 'Apertura Española: Defensa Morphy, Cerrada', 'Ruy López: Defesa Morphy, Fechada'),
            ('Caro-Kann Defense: Exchange Variation', 'Defensa Caro-Kann: Variante del Cambio', 'Defesa Caro-Kann: Variante das Trocas'),
            ('Italian Game: Two Knights Defense, Fried Liver Attack',
             'Apertura Italiana: Defensa de los Dos Caballos, Ataque del Hígado Frito',
             'Abertura Italiana: Defesa dos Dois Cavalos, Ataque do Fígado Frito'),
            ('Sicilian Defense: Accelerated Dragon', 'Defensa Siciliana: Dragón Acelerado', 'Defesa Siciliana: Dragão Acelerado'),
            ("King's Gambit Accepted", 'Gambito de Rey Aceptado', 'Gambito do Rei Aceito'),
            ('Scotch Game', 'Juego Escocés', 'Abertura Escocesa'),
            ("Queen's Pawn Game: London System", 'Juego de Peón de Dama: Sistema Londres', 'Abertura do Peão da Dama: Sistema Londres'),
            ('Nimzo-Indian Defense: Rubinstein System', 'Defensa Nimzoindia: Sistema Rubinstein', 'Defesa Nimzo-Índia: Sistema Rubinstein'),
        ]:
            with self.subTest(name=name):
                self.assertEqual(translations.opening_name(name, 'es'), es)
                self.assertEqual(translations.opening_name(name, 'pt'), pt)

    def test_words_agree_with_the_noun_they_describe(self):
        self.assertEqual(opening_names.translate('Reversed Sicilian', 'es'), 'Siciliana Invertida')
        self.assertEqual(opening_names.translate('Reversed Dragon', 'es'), 'Dragón Invertido')
        self.assertEqual(opening_names.translate('Modern Gambit', 'pt'), 'Gambito Moderno')
        self.assertEqual(opening_names.translate('Modern Defense', 'pt'), 'Defesa Moderna')

    def test_moves_use_the_readers_piece_letters(self):
        self.assertEqual(opening_names.translate('Nc6 Defense', 'pt'), 'Defesa Cc6')
        self.assertEqual(opening_names.translate('Nc6 Defense', 'es'), 'Defensa Nc6')

    def test_english_and_unknown_parts_stay_as_they_are(self):
        name = 'Sicilian Defense: Najdorf Variation'
        self.assertEqual(translations.opening_name(name, 'en'), name)
        self.assertEqual(translations.opening_name('Sicilian Defense: Brand New Idea', 'es'), 'Defensa Siciliana: Brand New Idea')
        self.assertIsNone(translations.opening_name(None, 'es'))


if __name__ == '__main__':
    unittest.main()
