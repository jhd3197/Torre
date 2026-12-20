import { openingName } from './openingNames';
import { openingFamily } from './commentary';
import { language } from '../i18n';

describe('openingName', () => {
  test('names an opening in the reader language, part by part', () => {
    const name = 'Sicilian Defense: Najdorf Variation, English Attack';
    expect(openingName(name)).toBe(name);
    language.set('es');
    expect(openingName(name)).toBe('Defensa Siciliana: Variante Najdorf, Ataque Inglés');
    expect(openingName('Ruy Lopez: Exchange Variation')).toBe('Apertura Española: Variante del Cambio');
    language.set('pt');
    expect(openingName(name)).toBe('Defesa Siciliana: Variante Najdorf, Ataque Inglês');
    expect(openingName('Ruy Lopez: Exchange Variation')).toBe('Ruy López: Variante das Trocas');
  });

  test('keeps a part it does not know, and the spoken family follows the translation', () => {
    language.set('es');
    expect(openingName('Sicilian Defense: Brand New Idea')).toBe('Defensa Siciliana: Brand New Idea');
    expect(openingFamily(openingName("Queen's Gambit Declined: Orthodox Defense"))).toBe('Gambito de Dama Rehusado');
  });
});
