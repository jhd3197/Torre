"""Opening names in Spanish and Brazilian Portuguese, built from the English names Torre shows.

The English names (the Lichess list in content/opening-book.json and the ECO names in
analysis/insights.py) stay the key everywhere: stories, grouping and PGN files never change. A
name is made of parts joined by ": " and ", " ("Sicilian Defense: Najdorf Variation, English
Attack"); each part is translated on its own, so content/<lang>/openings.json maps every part to
its translation and the app swaps them one by one (translations.opening_name, and
web/src/lib/openingNames.ts).

The parts repeat a few patterns, so the translation is made here from tables rather than one by
one: a head word with its gender ("Variation" is "Variante", feminine), the words around it
(adjectives agree with the head, so "Classical Variation" is "Variante Clásica" and "Classical
Attack" is "Ataque Clásico"), and the word order of Spanish and Portuguese (the head first, then
the other words from the last to the first: "Modern Steinitz Defense" is "Defensa Steinitz
Moderna"). People's names and places without a usual Spanish or Portuguese name stay as written;
KEEP lists them, so a new English word in a future list stops the build instead of slipping
through untranslated. Parts that do not fit the patterns are written out whole in WHOLE.

    python -m torre.tools.opening_names            # write content/es/openings.json and content/pt/openings.json
    python -m torre.tools.opening_names --check    # exit 1 when a file is out of date
    python -m torre.tools.opening_names --show es  # print every name in full, for reading through
"""
import argparse
import json
import re
import sys

from torre import paths, translations

LANGS = ('es', 'pt')
SEPARATOR = re.compile(r'(: |, )')

# ── Heads: the noun a part is about, with its gender ─────────────────────────────────────────────
# English: (Spanish, gender, Portuguese, gender)
HEADS = {
    'Variation': ('Variante', 'f', 'Variante', 'f'),
    'Defense': ('Defensa', 'f', 'Defesa', 'f'),
    'Attack': ('Ataque', 'm', 'Ataque', 'm'),
    'Gambit': ('Gambito', 'm', 'Gambito', 'm'),
    'Countergambit': ('Contragambito', 'm', 'Contragambito', 'm'),
    'Counterattack': ('Contraataque', 'm', 'Contra-ataque', 'm'),
    'Opening': ('Apertura', 'f', 'Abertura', 'f'),
    'System': ('Sistema', 'm', 'Sistema', 'm'),
    'Line': ('Línea', 'f', 'Linha', 'f'),
    'Formation': ('Formación', 'f', 'Formação', 'f'),
    'Trap': ('Trampa', 'f', 'Armadilha', 'f'),
    'Hybrid': ('Híbrido', 'm', 'Híbrido', 'm'),
    'Sacrifice': ('Sacrificio', 'm', 'Sacrifício', 'm'),
    'Connection': ('Conexión', 'f', 'Conexão', 'f'),
    'Plan': ('Plan', 'm', 'Plano', 'm'),
    'Folly': ('Locura', 'f', 'Loucura', 'f'),
    'Break': ('Ruptura', 'f', 'Ruptura', 'f'),
    'Unpin': ('Desclavada', 'f', 'Descravada', 'f'),
    'Extension': ('Extensión', 'f', 'Extensão', 'f'),
    'Symmetry': ('Simetría', 'f', 'Simetria', 'f'),
    'Move Order': ('Orden de Jugadas', 'm', 'Ordem de Lances', 'f'),
    'Main Line': ('Línea Principal', 'f', 'Linha Principal', 'f'),
}
# Heads that put "de" before a person's name ("Armadilha de Lasker"), by language.
JOIN = {'Trap': ('', 'de'), 'Folly': ('de', 'de'), 'Sacrifice': ('de', 'de')}

# ── Words: adjectives (A) agree with the head; nouns (N) name a thing ────────────────────────────


def A(es, pt, pre=''):
    """An adjective: 'Clásico/Clásica' (masculine/feminine), or one form for both. `pre` names the
    languages that put it before the head ('es' for "Doble Gambito", 'es pt' for "Gran Centro")."""
    forms = lambda text: tuple(text.split('/')) if '/' in text else (text, text)
    return ('A', forms(es), forms(pt), pre.split())


def N(es, pt, es_g='m', pt_g='m', es_of=None, pt_of=None):
    """A noun: on its own it is the head ("Erizo"); beside a head it follows it, as is ("Sistema
    Erizo") or as `es_of` / `pt_of` ("Variante del Cambio", "Variante das Trocas")."""
    return ('N', (es, es_g, es_of or es), (pt, pt_g, pt_of or pt))


def K(es, pt=None):
    """A name with a usual form of its own in Spanish and Portuguese (London: Londres)."""
    return ('K', es, pt if pt is not None else es)


WORDS = {
    # Pieces, squares and parts of the board
    'King': N('Rey', 'Rei', es_of='del Rey', pt_of='do Rei'),
    'Queen': N('Dama', 'Dama', 'f', 'f', 'de la Dama', 'da Dama'),
    'Knight': N('Caballo', 'Cavalo', es_of='del Caballo', pt_of='do Cavalo'),
    'Bishop': N('Alfil', 'Bispo', es_of='del Alfil', pt_of='do Bispo'),
    "Bishop's": N('Alfil', 'Bispo', es_of='del Alfil', pt_of='do Bispo'),
    'Pawn': N('Peón', 'Peão', es_of='del Peón', pt_of='do Peão'),
    "King's Pawn": N('Peón de Rey', 'Peão do Rei', es_of='del Peón de Rey', pt_of='do Peão do Rei'),
    "Queen's Pawn": N('Peón de Dama', 'Peão da Dama', es_of='del Peón de Dama', pt_of='do Peão da Dama'),
    "King's Knight": N('Caballo de Rey', 'Cavalo do Rei', es_of='del Caballo de Rey', pt_of='do Cavalo do Rei'),
    "King's Knight's": N('Caballo de Rey', 'Cavalo do Rei', es_of='del Caballo de Rey', pt_of='do Cavalo do Rei'),
    "Queen's Knight": N('Caballo de Dama', 'Cavalo da Dama', es_of='del Caballo de Dama', pt_of='do Cavalo da Dama'),
    "King's Bishop": N('Alfil de Rey', 'Bispo do Rei', es_of='del Alfil de Rey', pt_of='do Bispo do Rei'),
    "King's Gambit": N('Gambito de Rey', 'Gambito do Rei', es_of='del Gambito de Rey', pt_of='do Gambito do Rei'),
    "Queen's Gambit": N('Gambito de Dama', 'Gambito da Dama', es_of='del Gambito de Dama', pt_of='do Gambito da Dama'),
    "King's Indian": A('Indio del Rey/India del Rey', 'Índio do Rei/Índia do Rei'),
    "Queen's Indian": A('Indio de Dama/India de Dama', 'Índio da Dama/Índia da Dama'),
    'Anti-Queen\'s Indian': A('Anti-India de Dama', 'Anti-Índia da Dama'),
    "Pseudo Queen's Indian": A('Pseudoindio de Dama/Pseudoindia de Dama', 'Pseudoíndio da Dama/Pseudoíndia da Dama'),
    'Kingside': N('Flanco de Rey', 'Ala do Rei', es_of='del Flanco de Rey', pt_of='da Ala do Rei'),
    'Queenside': N('Flanco de Dama', 'Ala da Dama', es_of='del Flanco de Dama', pt_of='da Ala da Dama'),
    'Kingside Fianchetto': N('Fianchetto de Rey', 'Fianqueto do Rei', es_of='del Fianchetto de Rey', pt_of='do Fianqueto do Rei'),
    'Queenside Fianchetto': N('Fianchetto de Dama', 'Fianqueto da Dama', es_of='del Fianchetto de Dama', pt_of='do Fianqueto da Dama'),
    'Queen Fianchetto': N('Fianchetto de Dama', 'Fianqueto da Dama', es_of='del Fianchetto de Dama', pt_of='do Fianqueto da Dama'),
    'Center': N('Centro', 'Centro', es_of='del Centro', pt_of='do Centro'),
    'Big Center': N('Gran Centro', 'Grande Centro', es_of='del Gran Centro', pt_of='do Grande Centro'),
    'Small Center': N('Pequeño Centro', 'Pequeno Centro', es_of='del Pequeño Centro', pt_of='do Pequeno Centro'),
    'Pawn Center': N('Centro de Peones', 'Centro de Peões', es_of='del Centro de Peones', pt_of='do Centro de Peões'),
    'Flank': N('Flanco', 'Flanco', es_of='del Flanco', pt_of='do Flanco'),
    'Wing': N('Ala', 'Ala', 'f', 'f', 'de Ala', 'da Ala'),
    'Edge': N('Borde', 'Borda', 'm', 'f', 'del Borde', 'da Borda'),
    # Moves and ideas
    'Exchange': N('Cambio', 'Troca', 'm', 'f', 'del Cambio', 'das Trocas'),
    'Advance': N('Avance', 'Avanço', es_of='del Avance', pt_of='do Avanço'),
    'Fianchetto': N('Fianchetto', 'Fianqueto', es_of='del Fianchetto', pt_of='do Fianqueto'),
    'Double Fianchetto': N('Doble Fianchetto', 'Fianqueto Duplo', es_of='del Doble Fianchetto', pt_of='do Fianqueto Duplo'),
    'Check': N('Jaque', 'Xeque', es_of='del Jaque', pt_of='do Xeque'),
    'Pin': N('Clavada', 'Cravada', 'f', 'f', 'de la Clavada', 'da Cravada'),
    'Retreat': N('Retirada', 'Retirada', 'f', 'f', 'de la Retirada', 'da Retirada'),
    'Push': N('Empuje', 'Empurrão', es_of='del Empuje', pt_of='do Empurrão'),
    'Pawn Push': N('Avance de Peón', 'Avanço do Peão', es_of='del Avance de Peón', pt_of='do Avanço do Peão'),
    'Pawn Return': N('Devolución del Peón', 'Devolução do Peão', 'f', 'f', 'de la Devolución del Peón', 'da Devolução do Peão'),
    'Pawn Storm': N('Avalancha de Peones', 'Avalanche de Peões', 'f', 'f', 'de la Avalancha de Peones', 'da Avalanche de Peões'),
    'Pawn Grab': N('Captura del Peón', 'Captura do Peão', 'f', 'f', 'de la Captura del Peón', 'da Captura do Peão'),
    'Pawn Sacrifice': N('Sacrificio de Peón', 'Sacrifício de Peão', es_of='del Sacrificio de Peón', pt_of='do Sacrifício de Peão'),
    'Bishop Sacrifice': N('Sacrificio de Alfil', 'Sacrifício de Bispo', es_of='del Sacrificio de Alfil', pt_of='do Sacrifício de Bispo'),
    'Knight Sacrifice': N('Sacrificio de Caballo', 'Sacrifício de Cavalo', es_of='del Sacrificio de Caballo', pt_of='do Sacrifício de Cavalo'),
    'Bishop Check': N('Jaque de Alfil', 'Xeque de Bispo', es_of='del Jaque de Alfil', pt_of='do Xeque de Bispo'),
    'Castling': N('Enroque', 'Roque', es_of='del Enroque', pt_of='do Roque'),
    'Blockade': N('Bloqueo', 'Bloqueio', es_of='del Bloqueo', pt_of='do Bloqueio'),
    'Development': N('Desarrollo', 'Desenvolvimento', es_of='del Desarrollo', pt_of='do Desenvolvimento'),
    'Endgame': N('Final', 'Final', es_of='del Final', pt_of='do Final'),
    'Gambit': N('Gambito', 'Gambito', es_of='del Gambito', pt_of='do Gambito'),
    'Battery': N('Batería', 'Bateria', 'f', 'f'),
    'Counterthrust': N('Contragolpe', 'Contragolpe', es_of='del Contragolpe', pt_of='do Contragolpe'),
    'Outflank': N('Flanqueo', 'Flanqueio', es_of='del Flanqueo', pt_of='do Flanqueio'),
    'Fingerslip': N('Desliz', 'Deslize', es_of='del Desliz', pt_of='do Deslize'),
    'King Walk': N('Paseo del Rey', 'Passeio do Rei', es_of='del Paseo del Rey', pt_of='do Passeio do Rei'),
    'King March': N('Marcha del Rey', 'Marcha do Rei', 'f', 'f', 'de la Marcha del Rey', 'da Marcha do Rei'),
    "Knight's Tour": N('Recorrido del Caballo', 'Passeio do Cavalo', es_of='del Recorrido del Caballo', pt_of='do Passeio do Cavalo'),
    'Poisoned Pawn': N('Peón Envenenado', 'Peão Envenenado', es_of='del Peón Envenenado', pt_of='do Peão Envenenado'),
    'Knights': N('Caballos', 'Cavalos', es_of='de los Caballos', pt_of='dos Cavalos'),
    'Two Knights': N('Dos Caballos', 'Dois Cavalos', es_of='de los Dos Caballos', pt_of='dos Dois Cavalos'),
    'Three Knights': N('Tres Caballos', 'Três Cavalos', es_of='de los Tres Caballos', pt_of='dos Três Cavalos'),
    'Four Knights': N('Cuatro Caballos', 'Quatro Cavalos', es_of='de los Cuatro Caballos', pt_of='dos Quatro Cavalos'),
    'Two Pawns': N('Dos Peones', 'Dois Peões', es_of='de los Dos Peones', pt_of='dos Dois Peões'),
    'Three Pawns': N('Tres Peones', 'Três Peões', es_of='de los Tres Peones', pt_of='dos Três Peões'),
    'Three Pawn': N('Tres Peones', 'Três Peões', es_of='de los Tres Peones', pt_of='dos Três Peões'),
    'Four Pawns': N('Cuatro Peones', 'Quatro Peões', es_of='de los Cuatro Peones', pt_of='dos Quatro Peões'),
    'Six Pawns': N('Seis Peones', 'Seis Peões', es_of='de los Seis Peones', pt_of='dos Seis Peões'),
    'Simul': N('Simultánea', 'Simultânea', 'f', 'f', 'de la Simultánea', 'da Simultânea'),
    'Lasker Simul': N('Simultánea de Lasker', 'Simultânea de Lasker', 'f', 'f', 'de la Simultánea de Lasker', 'da Simultânea de Lasker'),
    'Correspondence': N('Correspondencia', 'Correspondência', 'f', 'f', 'por Correspondencia', 'por Correspondência'),
    "Beginner's": N('Principiante', 'Iniciante', es_of='del Principiante', pt_of='do Iniciante'),
    'Oldtimer': N('Veterano', 'Veterano', es_of='del Veterano', pt_of='do Veterano'),
    # Animals, creatures and things a line is named after
    'Dragon': N('Dragón', 'Dragão', es_of='del Dragón', pt_of='do Dragão'),
    'Hedgehog': N('Erizo', 'Ouriço'),
    'Porcupine': N('Puercoespín', 'Porco-Espinho'),
    'Hippopotamus': N('Hipopótamo', 'Hipopótamo'),
    'Elephant': N('Elefante', 'Elefante'),
    'Giraffe': N('Jirafa', 'Girafa', 'f', 'f'),
    'Kangaroo': N('Canguro', 'Canguru'),
    'Lizard': N('Lagarto', 'Lagarto'),
    'Vulture': N('Buitre', 'Abutre'),
    'Mongoose': N('Mangosta', 'Mangusto', 'f', 'm'),
    'Penguin': N('Pingüino', 'Pinguim'),
    'Raptor': N('Raptor', 'Raptor'),
    'Unicorn': N('Unicornio', 'Unicórnio'),
    'Hawk': N('Gavilán', 'Gavião'),
    'Cobra': N('Cobra', 'Cobra', 'f', 'f'),
    'Crocodile': N('Cocodrilo', 'Crocodilo'),
    'Chameleon': N('Camaleón', 'Camaleão'),
    'Dodo': N('Dodo', 'Dodô'),
    'Wasp': N('Avispa', 'Vespa', 'f', 'f'),
    'Crab': N('Cangrejo', 'Caranguejo'),
    'Snail': N('Caracol', 'Caracol'),
    'Snake': N('Serpiente', 'Serpente', 'f', 'f'),
    'Great Snake': N('Gran Serpiente', 'Grande Serpente', 'f', 'f', 'de la Gran Serpiente', 'da Grande Serpente'),
    'Woodchuck': N('Marmota', 'Marmota', 'f', 'f'),
    'Orangutan': N('Orangután', 'Orangotango'),
    'Rat': N('Rata', 'Rato', 'f', 'm'),
    'Horsefly': N('Tábano', 'Mutuca', 'm', 'f'),
    'Lobster': N('Langosta', 'Lagosta', 'f', 'f'),
    'Mosquito': N('Mosquito', 'Mosquito'),
    'Cormorant': N('Cormorán', 'Cormorão'),
    'Kingfisher': N('Martín Pescador', 'Martim-Pescador'),
    'Nightingale': N('Ruiseñor', 'Rouxinol'),
    'Gibbon': N('Gibón', 'Gibão'),
    'Aged Gibbon': N('Gibón Viejo', 'Gibão Velho', es_of='del Gibón Viejo', pt_of='do Gibão Velho'),
    'Lemming': N('Lemming', 'Lêmingue'),
    'Monster': N('Monstruo', 'Monstro'),
    'Pterodactyl': N('Pterodáctilo', 'Pterodáctilo'),
    'Pteranodon': N('Pteranodonte', 'Pteranodonte'),
    'Black Mustang': N('Mustang Negro', 'Mustangue Negro'),
    'Lion': N('León', 'Leão', es_of='del León', pt_of='do Leão'),
    "Lion's Cave": N('Cueva del León', 'Caverna do Leão', 'f', 'f', 'de la Cueva del León', 'da Caverna do Leão'),
    "Lion's Claw": N('Garra del León', 'Garra do Leão', 'f', 'f', 'de la Garra del León', 'da Garra do Leão'),
    "Lion's Jaw": N('Mandíbula del León', 'Mandíbula do Leão', 'f', 'f', 'de la Mandíbula del León', 'da Mandíbula do Leão'),
    'Maltese Falcon': N('Halcón Maltés', 'Falcão Maltês'),
    'Fishing Pole': N('Caña de Pescar', 'Vara de Pescar', 'f', 'f', 'de la Caña de Pescar', 'da Vara de Pescar'),
    'Long Whip': N('Látigo Largo', 'Chicote Longo', es_of='del Látigo Largo', pt_of='do Chicote Longo'),
    'Berlin Wall': N('Muro de Berlín', 'Muro de Berlim', es_of='del Muro de Berlín', pt_of='do Muro de Berlim'),
    'Swiss Cheese': N('Queso Suizo', 'Queijo Suíço', es_of='del Queso Suizo', pt_of='do Queijo Suíço'),
    'Drunken Knight': N('Caballo Borracho', 'Cavalo Bêbado', es_of='del Caballo Borracho', pt_of='do Cavalo Bêbado'),
    'Drunken Cavalry': N('Caballería Borracha', 'Cavalaria Bêbada', 'f', 'f', 'de la Caballería Borracha', 'da Cavalaria Bêbada'),
    'Mad Dog': N('Perro Loco', 'Cachorro Louco'),
    'Paleface': N('Cara Pálida', 'Cara-Pálida', 'f', 'f'),
    'Hillbilly': N('Montañero', 'Caipira'),
    'Amazon': N('Amazona', 'Amazona', 'f', 'f'),
    'Apocalypse': N('Apocalipsis', 'Apocalipse'),
    'Sodium': N('Sodio', 'Sódio'),
    'Plasma': N('Plasma', 'Plasma'),
    'Medusa': N('Medusa', 'Medusa', 'f', 'f'),
    'Perseus': N('Perseo', 'Perseu'),
    'Ulysses': N('Ulises', 'Ulisses'),
    'Napoleon': N('Napoleón', 'Napoleão'),
    'Millennium': N('Milenio', 'Milênio'),
    'Toilet': N('Baño', 'Banheiro', es_of='del Baño', pt_of='do Banheiro'),
    'Brick': N('Ladrillo', 'Tijolo'),
    'Banker': N('Banquero', 'Banqueiro'),
    'Elbow': N('Codo', 'Cotovelo', es_of='del Codo', pt_of='do Cotovelo'),
    'Drill': N('Taladro', 'Furadeira', 'm', 'f', 'del Taladro', 'da Furadeira'),
    'Wuss': N('Cobarde', 'Covarde'),
    'Clam': N('Almeja', 'Marisco', 'f', 'm'),
    'Corkscrew': N('Sacacorchos', 'Saca-Rolhas'),
    'Tortoise': N('Tortuga', 'Tartaruga', 'f', 'f'),
    'Spike': N('Púa', 'Espigão', 'f', 'm'),
    'Harmonist': N('Armonista', 'Harmonista'),
    'Duck': N('Pato', 'Pato'),
    'Tumbleweed': N('Planta Rodadora', 'Bola de Feno', 'f', 'f'),
    'Goblin': N('Duende', 'Duende'),
    'Martian': A('Marciano/Marciana', 'Marciano/Marciana'),
    'Alien': A('Alienígena', 'Alienígena'),
    'Kiddie': A('Infantil', 'Infantil'),
    # Adjectives
    'Classical': A('Clásico/Clásica', 'Clássico/Clássica'),
    'Neo-Classical': A('Neoclásico/Neoclásica', 'Neoclássico/Neoclássica'),
    'Semi-Classical': A('Semiclásico/Semiclásica', 'Semiclássico/Semiclássica'),
    'Anti-Classical': A('Anticlásico/Anticlásica', 'Anticlássico/Anticlássica'),
    'Modern': A('Moderno/Moderna', 'Moderno/Moderna'),
    'Neo-Modern': A('Neomoderno/Neomoderna', 'Neomoderno/Neomoderna'),
    'Anti-Modern': A('Antimoderno/Antimoderna', 'Antimoderno/Antimoderna'),
    'Orthodox': A('Ortodoxo/Ortodoxa', 'Ortodoxo/Ortodoxa'),
    'Neo-Orthodox': A('Neoortodoxo/Neoortodoxa', 'Neo-Ortodoxo/Neo-Ortodoxa'),
    'Old': A('Antiguo/Antigua', 'Antigo/Antiga'),
    'Open': A('Abierto/Abierta', 'Aberto/Aberta'),
    'Closed': A('Cerrado/Cerrada', 'Fechado/Fechada'),
    'Normal': A('Normal', 'Normal'),
    'Standard': A('Estándar', 'Padrão'),
    'Traditional': A('Tradicional', 'Tradicional'),
    'Positional': A('Posicional', 'Posicional'),
    'Transpositional': A('de Transposición', 'de Transposição'),
    'Flexible': A('Flexible', 'Flexível'),
    'Quiet': A('Tranquilo/Tranquila', 'Tranquilo/Tranquila'),
    'Sharp': A('Agudo/Aguda', 'Agudo/Aguda'),
    'Slow': A('Lento/Lenta', 'Lento/Lenta'),
    'Long': A('Largo/Larga', 'Longo/Longa'),
    'Full': A('Completo/Completa', 'Completo/Completa'),
    'Forcing': A('Forzado/Forzada', 'Forçado/Forçada'),
    'Rare': A('Raro/Rara', 'Raro/Rara'),
    'Forgotten': A('Olvidado/Olvidada', 'Esquecido/Esquecida'),
    'Compromised': A('Comprometido/Comprometida', 'Comprometido/Comprometida'),
    'Primitive': A('Primitivo/Primitiva', 'Primitivo/Primitiva'),
    'Original': A('Original', 'Original'),
    'Improved': A('Mejorado/Mejorada', 'Melhorado/Melhorada'),
    'Lesser': A('Menor', 'Menor'),
    'Inverted': A('Invertido/Invertida', 'Invertido/Invertida'),
    'Reversed': A('Invertido/Invertida', 'Invertido/Invertida'),
    'Accepted': A('Aceptado/Aceptada', 'Aceito/Aceita'),
    'Fully Accepted': A('Totalmente Aceptado/Totalmente Aceptada', 'Totalmente Aceito/Totalmente Aceita'),
    'Declined': A('Rehusado/Rehusada', 'Recusado/Recusada'),
    'Deferred': A('Diferido/Diferida', 'Diferido/Diferida'),
    'Delayed': A('Retrasado/Retrasada', 'Adiado/Adiada'),
    'Accelerated': A('Acelerado/Acelerada', 'Acelerado/Acelerada'),
    'Hyperaccelerated': A('Hiperacelerado/Hiperacelerada', 'Hiperacelerado/Hiperacelerada'),
    'Immediate': A('Inmediato/Inmediata', 'Imediato/Imediata'),
    'Extended': A('Extendido/Extendida', 'Estendido/Estendida'),
    'Early': A('Temprano/Temprana', 'Precoce'),
    'Symmetric': A('Simétrico/Simétrica', 'Simétrico/Simétrica'),
    'Symmetrical': A('Simétrico/Simétrica', 'Simétrico/Simétrica'),
    'Ultra-Symmetrical': A('Ultrasimétrico/Ultrasimétrica', 'Ultrassimétrico/Ultrassimétrica'),
    'Central': A('Central', 'Central'),
    'Global': A('Global', 'Global'),
    'Provincial': A('Provincial', 'Provincial'),
    'Defensive': A('Defensivo/Defensiva', 'Defensivo/Defensiva'),
    'Fluid': A('Fluido/Fluida', 'Fluido/Fluida'),
    'Dynamic': A('Dinámico/Dinámica', 'Dinâmico/Dinâmica'),
    'Shy': A('Tímido/Tímida', 'Tímido/Tímida'),
    'Wild': A('Salvaje', 'Selvagem'),
    'Uncommon': A('Poco Común', 'Incomum'),
    'Double': A('Doble', 'Duplo/Dupla', pre='es'),
    'First': A('Primer/Primera', 'Primeiro/Primeira', pre='es pt'),
    'Second': A('Segundo/Segunda', 'Segundo/Segunda', pre='es pt'),
    'Eastern': A('Oriental', 'Oriental'),
    'Western': A('Occidental', 'Ocidental'),
    'Lusophobe': A('Lusófobo/Lusófoba', 'Lusófobo/Lusófoba'),
    # Peoples and places that have a usual adjective
    'American': A('Americano/Americana', 'Americano/Americana'),
    'Nimzo-American': A('Nimzo-Americano/Nimzo-Americana', 'Nimzo-Americano/Nimzo-Americana'),
    'Argentine': A('Argentino/Argentina', 'Argentino/Argentina'),
    'Argentinian': A('Argentino/Argentina', 'Argentino/Argentina'),
    'Armenian': A('Armenio/Armenia', 'Armênio/Armênia'),
    'Australian': A('Australiano/Australiana', 'Australiano/Australiana'),
    'Austrian': A('Austriaco/Austriaca', 'Austríaco/Austríaca'),
    'Pseudo-Austrian': A('Pseudoaustriaco/Pseudoaustriaca', 'Pseudoaustríaco/Pseudoaustríaca'),
    'Baltic': A('Báltico/Báltica', 'Báltico/Báltica'),
    'Arctic': A('Ártico/Ártica', 'Ártico/Ártica'),
    'Mediterranean': A('Mediterráneo/Mediterránea', 'Mediterrâneo/Mediterrânea'),
    'Basque': A('Vasco/Vasca', 'Basco/Basca'),
    'Bavarian': A('Bávaro/Bávara', 'Bávaro/Bávara'),
    'Bulgarian': A('Búlgaro/Búlgara', 'Búlgaro/Búlgara'),
    'Catalan': A('Catalán/Catalana', 'Catalão/Catalã'),
    'Neo-Catalan': A('Neocatalán/Neocatalana', 'Neocatalão/Neocatalã'),
    'Pseudo-Catalan': A('Pseudocatalán/Pseudocatalana', 'Pseudocatalão/Pseudocatalã'),
    'Chinese': A('Chino/China', 'Chinês/Chinesa'),
    'Czech': A('Checo/Checa', 'Tcheco/Tcheca'),
    'Czech-Indian': A('Checo-Indio/Checo-India', 'Tcheco-Índio/Tcheco-Índia'),
    'Danish': A('Danés/Danesa', 'Dinamarquês/Dinamarquesa'),
    'Dutch': A('Holandés/Holandesa', 'Holandês/Holandesa'),
    'Anglo-Dutch': A('Anglo-Holandés/Anglo-Holandesa', 'Anglo-Holandês/Anglo-Holandesa'),
    'Nimzo-Dutch': A('Nimzo-Holandés/Nimzo-Holandesa', 'Nimzo-Holandês/Nimzo-Holandesa'),
    'English': A('Inglés/Inglesa', 'Inglês/Inglesa'),
    'Anti-English': A('Antiinglés/Antiinglesa', 'Anti-Inglês/Anti-Inglesa'),
    'Nimzo-English': A('Nimzo-Inglés/Nimzo-Inglesa', 'Nimzo-Inglês/Nimzo-Inglesa'),
    'Finnish': A('Finlandés/Finlandesa', 'Finlandês/Finlandesa'),
    'Florentine': A('Florentino/Florentina', 'Florentino/Florentina'),
    'French': A('Francés/Francesa', 'Francês/Francesa'),
    'Franco-Sicilian': A('Franco-Siciliano/Franco-Siciliana', 'Franco-Siciliano/Franco-Siciliana'),
    'German': A('Alemán/Alemana', 'Alemão/Alemã'),
    'Hungarian': A('Húngaro/Húngara', 'Húngaro/Húngara'),
    'Icelandic': A('Islandés/Islandesa', 'Islandês/Islandesa'),
    'Icelandic-Palme': A('Islandés-Palme', 'Islandês-Palme'),
    'Indian': A('Indio/India', 'Índio/Índia'),
    'East Indian': A('Indio Oriental/India Oriental', 'Índio Oriental/Índia Oriental'),
    'West Indian': A('Indio Occidental/India Occidental', 'Índio Ocidental/Índia Ocidental'),
    'Anglo-Indian': A('Anglo-Indio/Anglo-India', 'Anglo-Índio/Anglo-Índia'),
    'Benoni-Indian': A('Benoni-Indio/Benoni-India', 'Benoni-Índio/Benoni-Índia'),
    'Bogo-Indian': A('Bogoindio/Bogoindia', 'Bogo-Índio/Bogo-Índia'),
    'Nimzo-Indian': A('Nimzoindio/Nimzoindia', 'Nimzo-Índio/Nimzo-Índia'),
    'Anti-Nimzo-Indian': A('Anti-Nimzoindio/Anti-Nimzoindia', 'Anti-Nimzo-Índio/Anti-Nimzo-Índia'),
    'Dzindzi-Indian': A('Indio Dzindzi/India Dzindzi', 'Índio Dzindzi/Índia Dzindzi'),
    'Spielmann-Indian': A('Indio Spielmann/India Spielmann', 'Índio Spielmann/Índia Spielmann'),
    'Tartakower-Indian': A('Indio Tartakower/India Tartakower', 'Índio Tartakower/Índia Tartakower'),
    'Irish': A('Irlandés/Irlandesa', 'Irlandês/Irlandesa'),
    'Italian': A('Italiano/Italiana', 'Italiano/Italiana'),
    'Kazakh': A('Kazajo/Kazaja', 'Cazaque'),
    'Latvian': A('Letón/Letona', 'Letão/Letã'),
    'Lithuanian': A('Lituano/Lituana', 'Lituano/Lituana'),
    'Anglo-Lithuanian': A('Anglo-Lituano/Anglo-Lituana', 'Anglo-Lituano/Anglo-Lituana'),
    'Maltese': A('Maltés/Maltesa', 'Maltês/Maltesa'),
    'Mexican': A('Mexicano/Mexicana', 'Mexicano/Mexicana'),
    'Neo-Mongoloid': A('Neomongol/Neomongola', 'Neomongol'),
    'Norwegian': A('Noruego/Noruega', 'Norueguês/Norueguesa'),
    'Polish': A('Polaco/Polaca', 'Polonês/Polonesa'),
    'Batavo-Polish': A('Batavo-Polaco/Batavo-Polaca', 'Batavo-Polonês/Batavo-Polonesa'),
    'Portuguese': A('Portugués/Portuguesa', 'Português/Portuguesa'),
    'Romanian': A('Rumano/Rumana', 'Romeno/Romena'),
    'Russian': A('Ruso/Rusa', 'Russo/Russa'),
    'Scandinavian': A('Escandinavo/Escandinava', 'Escandinavo/Escandinava'),
    'Anglo-Scandinavian': A('Anglo-Escandinavo/Anglo-Escandinava', 'Anglo-Escandinavo/Anglo-Escandinava'),
    'Pseudo-Scandinavian': A('Pseudoescandinavo/Pseudoescandinava', 'Pseudoescandinavo/Pseudoescandinava'),
    'Scotch': A('Escocés/Escocesa', 'Escocês/Escocesa'),
    'Siberian': A('Siberiano/Siberiana', 'Siberiano/Siberiana'),
    'Sicilian': A('Siciliano/Siciliana', 'Siciliano/Siciliana'),
    'Slav': A('Eslavo/Eslava', 'Eslavo/Eslava'),
    'Semi-Slav': A('Semieslavo/Semieslava', 'Semieslavo/Semieslava'),
    'Pseudo-Slav': A('Pseudoeslavo/Pseudoeslava', 'Pseudoeslavo/Pseudoeslava'),
    'Anglo-Slav': A('Anglo-Eslavo/Anglo-Eslava', 'Anglo-Eslavo/Anglo-Eslava'),
    'Spanish': A('Español/Española', 'Espanhol/Espanhola'),
    'Pseudo-Spanish': A('Pseudoespañol/Pseudoespañola', 'Pseudoespanhol/Pseudoespanhola'),
    'Swedish': A('Sueco/Sueca', 'Sueco/Sueca'),
    'Swiss': A('Suizo/Suiza', 'Suíço/Suíça'),
    'Ukrainian': A('Ucraniano/Ucraniana', 'Ucraniano/Ucraniana'),
    'Valencian': A('Valenciano/Valenciana', 'Valenciano/Valenciana'),
    'Venezolana': A('Venezolano/Venezolana', 'Venezuelano/Venezuelana'),
    'Vienna': A('Vienés/Vienesa', 'Vienense'),
    'Viennese': A('Vienés/Vienesa', 'Vienense'),
    'Westphalian': A('Westfaliano/Westfaliana', 'Vestfaliano/Vestfaliana'),
    'Yugoslav': A('Yugoslavo/Yugoslava', 'Iugoslavo/Iugoslava'),
    'Berlin': A('Berlinés/Berlinesa', 'Berlim'),
    'Big': A('Gran', 'Grande', pre='es pt'),
    # Places with a usual Spanish or Portuguese name, and names spelled differently there
    'Agincourt': K('Azincourt'),
    'Aachen': K('Aquisgrán', 'Aachen'),
    'Amsterdam': K('Ámsterdam', 'Amsterdã'),
    'Anti-Berlin': K('Anti-Berlín', 'Anti-Berlim'),
    'Anti-Leningrad': K('Anti-Leningrado'),
    'Anti-Moscow': K('Anti-Moscú', 'Anti-Moscou'),
    'Belgrade': K('Belgrado'),
    'Brussels': K('Bruselas', 'Bruxelas'),
    'Budapest': K('Budapest', 'Budapeste'),
    'Cologne': K('Colonia', 'Colônia'),
    'Copenhagen': K('Copenhague'),
    'Cracow': K('Cracovia', 'Cracóvia'),
    'Dresden': K('Dresde', 'Dresden'),
    'Edinburgh': K('Edimburgo'),
    'Frankfurt': K('Fráncfort', 'Frankfurt'),
    'Goteborg': K('Gotemburgo'),
    'Haiti': K('Haití', 'Haiti'),
    'Leningrad': K('Leningrado'),
    'Semi-Leningrad': K('Semi-Leningrado'),
    'Lisbon': K('Lisboa'),
    'London': K('Londres'),
    'Moscow': K('Moscú', 'Moscou'),
    'Netherlands': K('de los Países Bajos', 'dos Países Baixos'),
    'New York': K('Nueva York', 'Nova York'),
    'New England': K('Nueva Inglaterra', 'Nova Inglaterra'),
    'Nürnberg': K('Núremberg', 'Nuremberg'),
    'Paris': K('París', 'Paris'),
    'Prague': K('Praga'),
    'Pyrenees': K('Pirineos', 'Pireneus'),
    'Saragossa': K('Zaragoza', 'Saragoça'),
    'San Sebastian': K('San Sebastián'),
    'Seville': K('Sevilla', 'Sevilha'),
    'St. George': K('San Jorge', 'São Jorge'),
    "St. Patrick's": K('de San Patricio', 'de São Patrício'),
    'St. Petersburg': K('San Petersburgo', 'São Petersburgo'),
    'Stockholm': K('Estocolmo'),
    'Tashkent': K('Taskent', 'Tashkent'),
    'Valencia': K('Valencia', 'Valência'),
    'Venice': K('Venecia', 'Veneza'),
    'Warsaw': K('Varsovia', 'Varsóvia'),
    'Yerevan': K('Ereván', 'Erevan'),
    'Zurich': K('Zúrich', 'Zurique'),
    'Lopez': K('López'),
    'Lopez-Gianutio': K('López-Gianutio'),
    'Tarzan': K('Tarzán', 'Tarzan'),
    'Frankenstein-Dracula': K('Frankenstein-Drácula'),
    'Achilles-Omega': K('Aquiles-Omega', 'Aquiles-Ômega'),
    'Omega': K('Omega', 'Ômega'),
    'Omega-Delta': K('Omega-Delta', 'Ômega-Delta'),
    'Omega-Isis': K('Omega-Isis', 'Ômega-Ísis'),
    'Scorpion-Grob': K('Escorpión-Grob', 'Escorpião-Grob'),
    'Scorpion-Horus': K('Escorpión-Horus', 'Escorpião-Horus'),
    'Moeller-Bayonet': K('Moeller-Bayoneta', 'Moeller-Baioneta'),
    'Bayonet': N('Bayoneta', 'Baioneta', 'f', 'f'),
    'Anti-Fried Liver': K('Anti-Hígado Frito', 'Anti-Fígado Frito'),
    'Nescafe Frappe': K('Nescafé Frappé'),
    'Spike Lee': K('Spike Lee'),
}
# Words that go after the head even when they come last in English ("Queen's Gambit Accepted").
SUFFIXES = {'Accepted', 'Declined', 'Deferred', 'Reversed', 'Accelerated'}

# Parts written out whole: (Spanish, Portuguese). The usual names come first, as the app already
# names them (locales content.json, glossary_<lang>.json).
WHOLE = {
    # The families with a name of their own
    'Ruy Lopez': ('Apertura Española', 'Ruy López'),
    'Italian Game': ('Apertura Italiana', 'Abertura Italiana'),
    'Scotch Game': ('Juego Escocés', 'Abertura Escocesa'),
    'Vienna Game': ('Juego de Viena', 'Abertura Vienense'),
    "King's Pawn Game": ('Juego de Peón de Rey', 'Abertura do Peão do Rei'),
    "King's Pawn Opening": ('Apertura de Peón de Rey', 'Abertura do Peão do Rei'),
    "Queen's Pawn Game": ('Juego de Peón de Dama', 'Abertura do Peão da Dama'),
    'Four Knights Game': ('Apertura de los Cuatro Caballos', 'Abertura dos Quatro Cavalos'),
    'Three Knights Game': ('Apertura de los Tres Caballos', 'Abertura dos Três Cavalos'),
    'Center Game': ('Apertura del Centro', 'Abertura do Centro'),
    'Center Game Accepted': ('Apertura del Centro Aceptada', 'Abertura do Centro Aceita'),
    "King's Knight Opening": ('Apertura del Caballo de Rey', 'Abertura do Cavalo do Rei'),
    'Bird Opening': ('Apertura de Bird', 'Abertura Bird'),
    "Bird's Opening": ('Apertura de Bird', 'Abertura Bird'),
    'Uncommon Openings': ('Aperturas Poco Comunes', 'Aberturas incomuns'),
    'Fried Liver Attack': ('Ataque del Hígado Frito', 'Ataque do Fígado Frito'),
    'Giuoco Piano': ('Giuoco Piano', 'Giuoco Piano'),
    'Giuoco Pianissimo': ('Giuoco Pianissimo', 'Giuoco Pianissimo'),
    'Wayward Queen Attack': ('Ataque de la Dama Errante', 'Ataque da Dama Errante'),
    "King David's Opening": ('Apertura del Rey David', 'Abertura do Rei Davi'),
    "King's Head Opening": ('Apertura de la Cabeza del Rey', 'Abertura da Cabeça do Rei'),
    "King's English": ('Variante del Peón de Rey', 'Variante do Peão do Rei'),
    "King's English Variation": ('Variante del Peón de Rey', 'Variante do Peão do Rei'),
    # Traps, mates and other named things
    "Noah's Ark Trap": ('Trampa del Arca de Noé', 'Armadilha da Arca de Noé'),
    "Fool's Mate": ('Mate del Loco', 'Mate do Louco'),
    'Sea-Cadet Mate': ('Mate del Cadete Naval', 'Mate do Cadete Naval'),
    'Meadow Hay Trap': ('Trampa del Heno del Prado', 'Armadilha do Feno do Prado'),
    "Monkey's Bum": ('Trasero del Mono', 'Traseiro do Macaco'),
    "Christiansen's Dream": ('Sueño de Christiansen', 'Sonho de Christiansen'),
    "Santasiere's Folly": ('Locura de Santasiere', 'Loucura de Santasiere'),
    'Lasker Simul Special': ('Especial de la Simultánea de Lasker', 'Especial da Simultânea de Lasker'),
    'Lion Claw Gambit': ('Gambito Garra de León', 'Gambito Garra de Leão'),
    'Fried Fox Defense': ('Defensa del Zorro Frito', 'Defesa da Raposa Frita'),
    'Inner Doll Defense': ('Defensa de la Muñeca Interior', 'Defesa da Boneca Interior'),
    'Creepy Crawly Formation': ('Formación Rastrera', 'Formação Rastejante'),
    'Big Clamp Formation': ('Formación de la Gran Tenaza', 'Formação da Grande Tenaz'),
    'Double Duck Formation': ('Formación del Doble Pato', 'Formação do Pato Duplo'),
    'Prickly Pawn Pass System': ('Sistema del Paso Espinoso', 'Sistema do Passo Espinhoso'),
    'Maróczy Bind': ('Estructura Maróczy', 'Estrutura Maróczy'),
    'The Goblin': ('El Duende', 'O Duende'),
    'The Potato': ('La Papa', 'A Batata'),
    'The Squirrel': ('La Ardilla', 'O Esquilo'),
    'The Walrus': ('La Morsa', 'A Morsa'),
    'The Whale': ('La Ballena', 'A Baleia'),
    'Bouncing Bishop Variation': ('Variante del Alfil Saltarín', 'Variante do Bispo Saltitante'),
    'Sicilian Knight Variation': ('Variante del Caballo Siciliano', 'Variante do Cavalo Siciliano'),
    'Sicilian Two Knights': ('Siciliana de los Dos Caballos', 'Siciliana dos Dois Cavalos'),
    'Italian Four Knights Variation': ('Variante Italiana de los Cuatro Caballos', 'Variante Italiana dos Quatro Cavalos'),
    'Brooklyn Retreat Defense': ('Defensa de la Retirada a Brooklyn', 'Defesa da Retirada ao Brooklyn'),
    'Center Holding Variation': ('Variante del Centro Sostenido', 'Variante do Centro Sustentado'),
    'Central Storming Variation': ('Variante del Asalto Central', 'Variante do Assalto Central'),
    'Delayed Castling Line': ('Línea del Enroque Retrasado', 'Linha do Roque Adiado'),
    'Queenside Storm Line': ('Línea del Asalto en el Flanco de Dama', 'Linha do Assalto na Ala da Dama'),
    'Rooks Swap Line': ('Línea del Cambio de Torres', 'Linha da Troca de Torres'),
    'Extended Bishop Swap': ('Cambio de Alfiles Prolongado', 'Troca de Bispos Prolongada'),
    'Ultra-Delayed Exchange Variation': ('Variante del Cambio Muy Retrasada', 'Variante das Trocas Muito Adiada'),
    'Austriadactylus Western': ('Austriadactylus Occidental', 'Austriadactylus Ocidental'),
    'Early b3': ('b3 Temprano', 'b3 Precoce'),
    'Double Pawn Sacrifice': ('Sacrificio de Dos Peones', 'Sacrifício de Dois Peões'),
    'Double-Dutch Gambit': ('Gambito Doble Holandés', 'Gambito Holandês Duplo'),
    'Double Grob': ('Doble Grob', 'Grob Duplo'),
    'Delayed .. Nc6': ('.. Nc6 Retrasado', '.. Nc6 Adiado'),
    '.. a6 Sideline': ('Línea Secundaria con .. a6', 'Linha Secundária com .. a6'),
    'Lesser Simagin (Spassky)': ('Simagin Menor (Spassky)', 'Simagin Menor (Spassky)'),
    'Spassky System3': ('Sistema Spassky', 'Sistema Spassky'),
    'Kling and Horwitz Counterattack': ('Contraataque Kling y Horwitz', 'Contra-ataque Kling e Horwitz'),
    'with Max Lange Defense': ('con Defensa Max Lange', 'com Defesa Max Lange'),
    # Parts that stand alone and need the head they imply
    'Exchange': ('Variante del Cambio', 'Variante das Trocas'),
    'Advance': ('Variante del Avance', 'Variante do Avanço'),
    'Endgame Offer': ('Oferta de Final', 'Oferta de Final'),
    'Early Deviations': ('Desvíos Tempranos', 'Desvios Precoces'),
    'Rare Defenses': ('Defensas Raras', 'Defesas Raras'),
    'Modern Variations': ('Variantes Modernas', 'Variantes Modernas'),
    'Correspondence Refutation': ('Refutación por Correspondencia', 'Refutação por Correspondência'),
    'Standard Development': ('Desarrollo Estándar', 'Desenvolvimento Padrão'),
    'Formation': ('Formación', 'Formação'),
    # Transfers and invitations: a move order that leads into another opening
    'Dragon Transfer': ('Transposición al Dragón', 'Transposição ao Dragão'),
    'Panov Transfer': ('Transposición a la Panov', 'Transposição à Panov'),
    'Sveshnikov Transfer': ('Transposición a la Sveshnikov', 'Transposição à Sveshnikov'),
    'Modern Transfer': ('Transposición Moderna', 'Transposição Moderna'),
    'Sicilian Invitation': ('Invitación a la Siciliana', 'Convite à Siciliana'),
    'Slav Invitation': ('Invitación a la Eslava', 'Convite à Eslava'),
    'Pirc Invitation': ('Invitación a la Pirc', 'Convite à Pirc'),
    'Bird Invitation': ('Invitación a la Bird', 'Convite à Bird'),
    "Queen's Gambit Invitation": ('Invitación al Gambito de Dama', 'Convite ao Gambito da Dama'),
    'Scotch Invitation Declined': ('Invitación a la Escocesa Rehusada', 'Convite à Escocesa Recusado'),
    # ECO names (analysis/insights.py)
    'QGD': ('Gambito de Dama Rehusado', 'Gambito da Dama Recusado'),
    'Indian / Trompowsky': ('Defensa India / Trompowsky', 'Defesa Índia / Trompowsky'),
    'Misc': ('Otras', 'Outras'),
    'Two Knights': ('Dos Caballos', 'Dois Cavalos'),
    # A gambit implied by the part before it
    'Smith-Morra Declined': ('Smith-Morra Rehusado', 'Smith-Morra Recusado'),
    'Réti Accepted': ('Réti Aceptado', 'Réti Aceito'),
}

# People's names, places, coined names and move notation that stay as written in both languages.
KEEP = set("""
150 4. / .. ...d6 Aachen Abbazia Abonyi Abrahams Acton Adams Adhiban Adler Adorjan Aires Aitken Akahi Alapin
Alapin-Steinitz Alatortsev Alatortsev-Lisitsyn Albin Albin-Blackburne Albin-Chatard Alburt Alburt-Miles Alekhine
Alekhine-Chatard Alekhine-Maróczy Alessi Allgaier Alua Amar Ampel Anderssen Anderssen-Cordel Andersson Andreaschek
Anglo-Grünfeld Anhanguera Antal Anti-Alapin Anti-Anti-Grünfeld Anti-Benoni Anti-Cambridge Anti-Colle Anti-Grünfeld
Anti-Marshall Anti-Noteboom Anti-Philidor Anti-Qxd4 Anti-Sozin Anti-Stonewall Anti-Sveshnikov Anti-Tartakower
Anti-Torre Anti-Veresov Anti-Winawer Arafat Arkhangelsk Aronin Aronin-Taimanov Asten Austriadactylus Averbakh
Averbakh-Grivas Baeuerle Bahr Baldwin Balla Balogh Banzai-Leong Barcza Bardeleben Barmen Barnes Barry Basman
Basman-Palatnik Basman-Williams Bastrikov Batavo Battambang Bayreuth Beach Becker Beefeater Been-Koomen Behting
Belezky Bello Bellon Belyavsky Benelux Benima Benjamin Benko Benoni Benoni-Staunton Berg Berger Bernard Bernstein
Bertin Beverwijk Beyer Bielefelder Bilguer Billinger Billockus-Johansen Bird Birmingham Blachly Blackburne
Blackburne-Kloosterboer Blackburne-Kostić Blackmar Blackmar-Diemer Bladel Blake Bled Bledow Blumenfeld
Bobotsov-Korchnoi-Petrosian Boden Boden-Kieseritzky Boehnke Bogoljubow Bogolubovia Boi Boleslavsky Bonet Bongcloud
Bonsch-Osmolovsky Bonsdorf Boor Boren-Svenonius Borg Borisenko Borisenko-Furman Botvinnik Botvinnik-Carls Bourdonnais
Bourdonnais-Denker Bowdler Boyce Bradford Bradley Brandics Braune Bremen-Hort Brentano Breslau Breyer Brigg Brinckmann
Brix Brodsky-Jones Brombacher Bronstein Bronstein-Larsen Brooklyn Browne Bruycker Bryan Buckley Buenos Buerger
Bugayev Bulla Burgess Burille Burk Burn Busch-Gass Byrne Bücker Calabrese Cambridge Campomanes Canal Canard
Cannstatter Capablanca Carlo Carls-Bremen Carlsbad Carlsen Carlson Caro Caro-Kann Carr Carrera Celadon Chabanon
Chandler Charousek Chebanenko Chekhover Chelyabinsk Chenoboskion Chicago Chigorin Chiodini Chistyakov Christensen
Ciesielski Clemenz Cunningham Coca-Cola Cochrane Cochrane-Anderssen Cochrane-Shumov Coles Colle Collijn Colman Colorado
Columpio Cook Cordel Cortlever Costa Cotter Cozio Czerniak Damhaug Damiano De Debrecen Dekker Delmar Deutz Devin
Diemer Diemer-Duhm Diemer-Rosenberg Diepstraten Dilworth Dinic Dlugy Donner Dorfman Dougherty Dr. Drazic Dreyev
Dubois Dubov Duchamp Dudweiler Dufresne Dunst-Perrenet Dunworthy Duras Durkin Duthilleul Duz-Khotimirsky Dyckhoff
Döry Düsseldorf Eastbourne Eifel Eingorn Eisenberg Eisinger Ekolu Ekstrom El Elbert Eliskases Ellis Englund Erben
Erbenheimer Euwe Euwe-Keres Evans Everglades Fajarowicz Falkbeer Farago Fazekas Fegatello Felbecker Ferenc
Finegold Fischer Flohr Flohr-Mikenas-Carls Foltys Foltys-Leonhardt Fontaine Forgacs Fort Franco-Hiva
Franco-Nimzowitsch Francisco Fraser Fraser-Minckwitz Fraser-Mortimer Frederico Frenkel Fricke Friess Fritz From
Fuller Furman Fyfe Gaga Gajewski Gary Gaw-Paw Gedult Geet Geller Gent George Geschev Ghulam-Kassim Gianutio
Gibbins-Weidenhagen Ginsberg Gipslis Gladbacher Gledhill Glek Gligoric Gligoric-Taimanov Gloria Godes Godiva
Goglidze Goldman Goldsmith Gossip Gottschall Grand Graz Greco Grigorian Grigoriev Grimm Grinberg Grob Gruber
Grünfeld Guatemala Gubinsky-Melts Gufeld Guimard Gunderam Gunsberg Gurevich Gurgenidze Gusev Göring Haag
Haberditz Halasz Halasz-McDonnell Hall Halloween Hammer Hammerschlag Hamppe-Allgaier Hamppe-Meitner Hamppe-Muzio
Hanham Hanneken Hanstein Harding Harksen Harrwitz Hartlaub Hartlaub-Charlick Hastings Haxo Hecht-Reefschläger Hector
Heidenfeld Hein Heinola-Deppe Hekili-Loa Henneberger Hennig Heral Herford Hergert Herrstrom Herzog Hevendehl Heyde
Hicken Hickmann Hinrichsen Hirschbach Hjørring Hobbs Hobbs-Zilbermints Hoffmann Holloway Hollywood Holwell
Holzhausen Hooydoon Hopton Hornung Horny Hort-Antoshin Horwitz Howell Hromádka Huisl Hulsemann Hunt Hurst Hübner
Hübsch Ilundain Ilyin-Zhenevsky Intermezzo Ivanchuk Ivanov Ivkov Jadoul Jaenisch Jaffe Jalalabad Janeiro Janowski
Janowski-Larsen Janzen-Korchnoi Jendrossek Jerome Johner Jorge Junge Kahiko-Hula Kaidanov Kalashnikov Kan Kantscher
Karklins-Martinovsky Karniewski Karpov Kasparov Kasparov-Petrosian Kasparov-Vaganian Katalimov Kaufmann Kaulich
Kavalek Kecskemet Keene Keidansky Kennedy Keoni-Hiva Keres Keres-Parma Kevitz Khan Kharlov-Kramnik Kholmov Kiel
Kieseritzky Kitchener Klein Kling Kloosterboer Kloss Kluever Kmoch Knorre Knox Koch Kolisch Kondratiyev Konikowski
Konstantinopolsky Koola-Koola Koomen Kopec Korchnoi Kostić Kotov Kozul Kramer Kramnik Kramnik-Shirov Krause Krebs
Krejcik Krenosz Kronberger Kruijs Kudischewitsch Kuijk Kunin Kupreichik Kurajica Kurkin Kveinis Kádas La Labahn
Lamb Lanc-Arnold Landau Lange Langeheinicke Langheld Larobok Laroche Larsen Larsen-Haakert Lasa Lasker Lasker-Dunne
Lasker-Pelikan Lazard Lee Leko Lemberger Leonardis Leonhardt Levenfish Levitsky Lewis Lichtenhein Liebig Liedmann
Lilienthal Linares Linksspringer Lipke Lipnitsky Lisitsyn Ljubojevic Lobron Locock Lolli Loman Louma Lputian
Lucchini Lucena Lundin Luther Lutikov Löhn Löwenthal MacLeod Macieja Mackenzie Maddigan Mafia Magnus Makogonov
Malaniuk Malich Malkin Malvinas Manhattan Mannheim Mar Marco Maria Maric Marienbad Mariotti Marshall Martinez
Maróczy Maróczy-Wallis Masi Mason Mason-Keres Mason-Showalter Massachusetts Masur Matanovic Matovinsky Matsukevich
Matulovic Maurian Max Mayet Mazedonisch Mbembe McConnell McCormick McCutcheon McDonnell Mecking Meitner
Meitner-Mieses Melbourne Melleby Mellon Mengarini Meran Mestel Metger Michel Middleton Mieses Mieses-Kotroc Miguel
Mikenas Mikenas-Carls Mikhalchishin Miladinovic Miles Milner-Barry Minckwitz Mindeno Mittenberger Mlotkowski Moeller-Therkatz
Mokele Mongredien Monte Montevideo Monticelli Moody Morgado Morozevich Morphy Morris Mortimer Mortimer-Evans Motzko
Mujannah Murrey Mutkin Muzio Myers Möhring Møller Nadanian Najdorf Nakhmanson Nanu Napolitano Naroditsky Naselwaus
Navara Nei Nemeth Nenarokov Neo-Arkhangelsk Neo-Grünfeld Neumann Nikitin Nimzo-Larsen Nimzowitsch
Nimzowitsch-Flohr Nimzowitsch-Marshall Noa Norfolk Norwalde Noteboom Novikov Novosibirsk Nowokunski Nyezhmetdinov
Nyezhmetdinov-Rossolimo Nyholm O'Kelly O'Sullivan Olland Omaha Opocensky Orsini Orthoschnapp Oshima Owen Oxford
Pachman Panno Panov Panov-Botvinnik Panteldakis Paoli Papa-Ticulat Parma Paulsen Paulsen-Basman Pavlov Pelikan
Perenyi Peresypkin Perlis Perreux Perrin Petrosian Petronić Petrov Petruccioli Petursson Pfeiffer Pfrang Philidor
Picklepuss Pickler Pierce Pietrowsky Pillsbury Pilnik Pincus Pinova Pirc Pirc-Diemer Plata Platz Podebrady Polerio
Polerio-Svedenborg Polgar Poli Pollock Polovodin Polugaevsky Pomar Ponomariov Ponziani Ponziani-Steinitz Popiel
Portisch Portisch-Hook Portland Portsmouth Potter Pounds Pozarek Pratt Prianishenmo Prins Prix Przepiorka
Pseudo-Benko Pseudo-Chigorin Pseudo-Sämisch Pseudo-Tarrasch Quaade Quelle Quetzalcoatlus Quinteros Rabinovich
Radisch Ragozin Randspringer Ranken Raphael Rapport-Jobava Rasa-Studier Rashkovsky Rasmussen Rauzer Regina-Nu
Reifir-Spielmann Relfsson Rellstab Remo Reshevsky Reuter Reynolds Rhamphorhynchus Rice Richardson Richter
Richter-Grob Richter-Rauzer Richter-Veresov Riemann Riga Ringelbach Rio Ritter Riumin Riviere Robatsch Rochlin
Romanishin Romanishin-Psakhis Romanovsky Romford Romih Roscher Rosen Rosenthal Rosentreter Ross Rossolimo
Rotary-Albany Rotlewi Rousseau Ruban Rubinstein Ruisdonk Rushmere Ryder Réti Réti-Spielmann Saduleto Salvio San
Sanders-Alapin Sanky-George Santa Santasiere Sarratt Schaeffer Schallopp Schara Scheveningen Schiffler
Schiffler-Sokolsky Schiller Schiller-Pytel Schippler Schlechter Schlenker Schliemann Schlutter Schmid Schmidt
Schneider Schnepper Schofman Schubert Schuehler Schulder Schultz Schulz Schulze-Müller Schurig Schwartz Schwarz
Schönemann Seidel-Hall Seirawan Semi-Averbakh Semi-Benoni Semi-Duras Semi-Meran Semi-Tarrasch Semmering Senechaud
Shabalov Shaposhnikov Shaviliuk Sherbakov Sherzer Shirazi Shirov Shirov-Anand Shocron Short Showalter Shropshire
Shuffle Siegener Siesta Silberschmidt Simagin Siroccopteryx Skipworth Sleipnir Smet Smith Smith-Morra Smyslov
Smyslov-Breyer-Zaitsev Snagglepuss Sneiders Sokolov Sokolsky Soldatenkov Soller Soller-Zilbermints Soltis Somov
Sosonko Soultanbeieff Sozin Spassky Speelsmet Speers Spielmann Spraggett Springs Stader Stafford Stahlberg Stamma
Stanley Staunton Staunton-Cochrane Stein Steinbok Steiner Steinitz Steinitz-Rosenthal Stoltz Stone-Ware Stonewall
Strautins Studier Stummer Sturm Suetin Suhle Suttles Svenonius Sveshnikov Sveshnikov-Jansa Szabo Szén Sämisch
Sörensen Sørensen Süchting Taimanov Tal Tamarkin Tan Tarrasch Tartakower Tate Tayler Teichmann Tennison Testa
Therkatz-Herzog Thomas Thorold Thunderbunny Timman Tiviakov Tiviakov-Fischer Toikkanen Tolush Topalov Torre Totsky
Traxler Trajkovic Trencianske-Teplice Trifunovic Troger Trompowsky Troon Twyble Tübingen Uhlmann Uhlmann-Szabo
Ulvestad Unzicker Urusov Van Van't Vasquez Vavra Vehre Velimirovic Veresov Villemson Vinogradov Vistaneckis Vitolins
Vitolins-Adorjan Vitzthum Voronezh Vos Vukovic Wade Wade-Smyslov Wade-Tartakower Wagenbach Wagner Wagner-Zwitersch
Wahls Walbrodt-Baird Walker Walkerling Waller Walthoffen Ware Warsteiner Weber Weenink Weersel Weinsbach Weiss
Welling Westerinen Westermann Wheeler Wiedenhagen-Beta Wiel Wiesbaden Williams Williams-Zilbermints Wimpy Winawer
Winckelmann-Reimer Wind Winter Winterberg Wolf Wolferts Woozle Wormald Worrall Wurzburger Yankovich Yates Yefimov
Yepishin Young Yurdansky Yusupov-Rubinstein Zagorovsky Zagoryansky Zagreb Zaire Zaitsev Zeller Zhuravlev Ziegler
Zilbermints Zilbermints-Benoni Zilbermints-Hartlaub Zinnowitz Zollner Zukertort Zvjaginsev-Krasenkow de del der
l'Hermet von Lee
""".split())
MOVE = re.compile(r'^(\.\.)?(O-O(-O)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](=[QRBN])?)[+#]?$')
AND = {'and': ('y', 'e')}
WITH = ('con', 'com')


def _unit(token):
    """('K', text, text) for a name kept as written, from KEEP, a move, or a possessive of either."""
    bare = re.sub(r"'s?$", '', token)
    if token in KEEP or MOVE.match(token) or (bare != token and bare in KEEP):
        return ('K', bare if bare in KEEP else token, bare if bare in KEEP else token)
    return None


def _head_as_noun(name):
    """A head word inside a part ("Gambit Line"): a noun that follows the head as "of the ..."."""
    es, es_g, pt, pt_g = HEADS[name]
    return ('N', (es, es_g, f"{'del' if es_g == 'm' else 'de la'} {es}"), (pt, pt_g, f"{'do' if pt_g == 'm' else 'da'} {pt}"))


def parse(part):
    """The part's words as units, longest dictionary phrase first. Raises ValueError for an unknown word."""
    tokens, units, i = part.split(' '), [], 0
    while i < len(tokens):
        for size in range(min(4, len(tokens) - i), 0, -1):
            phrase = ' '.join(tokens[i:i + size])
            if phrase in HEADS:
                units.append(('H', phrase))
            elif phrase in WORDS:
                units.append(('A', *WORDS[phrase][1:], phrase) if WORDS[phrase][0] == 'A' else WORDS[phrase])
            elif size == 1 and phrase in AND:
                units.append(('&', *AND[phrase]))
            elif size == 1 and _unit(phrase):
                units.append(_unit(phrase))
            else:
                continue
            i += size
            break
        else:
            raise ValueError(f'"{tokens[i]}" in "{part}": add it to WORDS, or to KEEP if it is a name.')
    # Only the last head is the head; one before it is about something else ("Paulsen Attack Variation").
    last = max((i for i, unit in enumerate(units) if unit[0] == 'H'), default=None)
    return [_head_as_noun(unit[1]) if unit[0] == 'H' and i != last else unit for i, unit in enumerate(units)]


def _names_together(units):
    """Names next to each other (or joined by "and") as one unit, so "Van der Wiel" keeps its order."""
    out = []
    for unit in units:
        if unit[0] in 'K&' and out and out[-1][0] == 'K*':
            out[-1] = ('K*', out[-1][1] + [unit])
        elif unit[0] == 'K':
            out.append(('K*', [unit]))
        else:
            out.append(unit)
    return [('K', *(' '.join(u[1 + lang] for u in unit[1]) for lang in (0, 1))) if unit[0] == 'K*' else unit
            for unit in out]


def translate(part, lang):
    """One part of a name in `lang` ('es' or 'pt')."""
    L = LANGS.index(lang)
    if part in WHOLE:
        text = WHOLE[part][L]
    elif part.startswith('with '):
        units = _names_together(parse(part[5:]))
        text = f'{WITH[L]} ' + ' '.join(u[1 + L] for u in units)
    else:
        text = _compose(_names_together(parse(part)), L)
    return translations.moves(text, lang)


def _compose(units, L):
    suffix = []
    while len(units) > 1 and units[-1][0] == 'A' and units[-1][4] in SUFFIXES:
        suffix.insert(0, units.pop())
    head, gender, join = None, 'f', ''
    if units[-1][0] == 'H':
        name = units.pop()[1]
        head, gender = HEADS[name][2 * L], HEADS[name][2 * L + 1]
        join = JOIN.get(name, ('', ''))[L]
    elif units[-1][0] == 'N':
        noun = units.pop()[1 + L]
        head, gender = noun[0], noun[1]
    form = lambda unit: (unit[1 + L][0 if gender == 'm' else 1] if unit[0] == 'A'
                         else unit[1 + L][2] if unit[0] == 'N' else unit[1 + L])
    lang = LANGS[L]
    before = [form(u) for u in units if u[0] == 'A' and lang in u[3]]
    after = [form(u) for u in reversed(units) if not (u[0] == 'A' and lang in u[3])]
    if join and after and units[-1][0] == 'K':
        after[0] = f'{join} {after[0]}'
    if head is None and before and not after:
        # Only words that go first ("Double", "Big") and no head: they lead.
        return ' '.join(before + [form(u) for u in suffix])
    words = before + ([head] if head else []) + after + [form(u) for u in suffix]
    return ' '.join(words)


# ── The names, the files, the checks ─────────────────────────────────────────────────────────────

def english_names():
    """Every opening name the app can show: the book's and the ECO names."""
    from torre.analysis import insights, opening_book
    names = {entry['name'] for entry in opening_book.positions().values()}
    names |= set(insights.ECO_NAMES.values()) | {name for _, _, name in insights.ECO_FAMILIES}
    return sorted(names)


def parts(name):
    return SEPARATOR.split(name)[::2]


def table(lang):
    """{English part: translated part} for every part of every name."""
    return {part: translate(part, lang) for part in sorted({p for name in english_names() for p in parts(name)})}


def _own_words(lang):
    """Every word the tables write in `lang`."""
    L, texts = LANGS.index(lang), [AND['and'][LANGS.index(lang)], WITH[LANGS.index(lang)]]
    texts += [head[2 * L] for head in HEADS.values()] + [whole[L] for whole in WHOLE.values()]
    for word in WORDS.values():
        texts += list(word[1 + L]) if word[0] == 'A' else [word[1 + L][0], word[1 + L][2]] if word[0] == 'N' else [word[1 + L]]
    return {w for text in texts for w in re.split(r'[ \-]', text)}


# Prefixes both languages write before a name as English does ("Neo-Grünfeld", "Pseudo-Tarrasch").
PREFIXES = {'Neo', 'Pseudo'}


def english_words(lang):
    """The tables' English words that `lang` does not also write: none may be left in a translation."""
    english = {w for key in [*HEADS, *WORDS, *WHOLE, *AND, 'with'] for w in re.split(r'[ \-]', re.sub(r"'s?\b", '', key))}
    return {w for w in english - _own_words(lang) - KEEP - PREFIXES if w and not MOVE.match(w)}


def path(lang):
    return paths.CONTENT / lang / 'openings.json'


def render(data):
    return json.dumps(data, ensure_ascii=False, indent=1, sort_keys=True) + '\n'


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    parser.add_argument('--check', action='store_true', help='exit 1 when a file is out of date')
    parser.add_argument('--show', choices=LANGS, help='print every name in full in this language')
    args = parser.parse_args(argv)
    if args.show:
        for name in english_names():
            print(f'{name}\n  {translations.opening_name(name, args.show, table(args.show))}')
        return 0
    stale = []
    for lang in LANGS:
        text = render(table(lang))
        if path(lang).exists() and path(lang).read_text(encoding='utf-8') == text:
            continue
        if args.check:
            stale.append(str(path(lang)))
        else:
            path(lang).write_text(text, encoding='utf-8', newline='\n')
            print(f'wrote {path(lang)}')
    if stale:
        print('Out of date, run python -m torre.tools.opening_names:', *stale, sep='\n  ')
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
