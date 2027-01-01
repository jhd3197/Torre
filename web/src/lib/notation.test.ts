import i18n, { languageTag } from '../i18n';
import { placeholderText, sanText } from './notation';

test('moves follow each language’s display letters', () => {
  expect(sanText('1. Nf3 Nc6 2. Bb5 Qxd8+ Rae1 Kg1 O-O e8=Q', 'pt')).toBe('1. Cf3 Cc6 2. Bb5 Dxd8+ Tae1 Rg1 O-O e8=D');
  expect(sanText('1. Nf3 Nc6 2. Bb5 Qxd8+ Rae1 Kg1 O-O e8=Q', 'de')).toBe('1. Sf3 Sc6 2. Lb5 Dxd8+ Tae1 Kg1 O-O e8=D');
  expect(sanText('Nf3', 'en')).toBe('Nf3');
  expect(sanText('Nf3', 'es')).toBe('Nf3');
});

test('only a value that is one move is converted inside a sentence', () => {
  expect(placeholderText('12. Nxe5', 'pt')).toBe('12. Cxe5');
  expect(placeholderText('12... Nxe5+', 'de-DE')).toBe('12... Sxe5+');
  expect(placeholderText('bxc8=N#', 'de')).toBe('bxc8=S#');
  expect(placeholderText('Sicilian Defense', 'de')).toBe('Sicilian Defense');
  expect(placeholderText('Robert Byrne', 'pt')).toBe('Robert Byrne');
  expect(placeholderText(3, 'pt')).toBe(3);
});

test('German browser narration uses the Germany locale', () => {
  expect(languageTag('de')).toBe('de-DE');
});

test('zero takes the plural in Portuguese, and the page names Brazilian Portuguese', () => {
  expect(languageTag('pt')).toBe('pt-BR');
  expect(i18n.t('coach:fix.unread', { lng: 'pt', count: 0 })).toBe('O Rooky ainda não viu suas 0 partidas.');
});
