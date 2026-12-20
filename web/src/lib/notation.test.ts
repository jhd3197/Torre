import i18n, { languageTag } from '../i18n';
import { placeholderText, sanText } from './notation';

test('moves show in Portuguese letters, and stay English elsewhere', () => {
  expect(sanText('1. Nf3 Nc6 2. Bb5 Qxd8+ Rae1 Kg1 O-O e8=Q', 'pt')).toBe('1. Cf3 Cc6 2. Bb5 Dxd8+ Tae1 Rg1 O-O e8=D');
  expect(sanText('Nf3', 'en')).toBe('Nf3');
  expect(sanText('Nf3', 'es')).toBe('Nf3');
});

test('only a value that is one move is converted inside a sentence', () => {
  expect(placeholderText('12. Nxe5', 'pt')).toBe('12. Cxe5');
  expect(placeholderText('Robert Byrne', 'pt')).toBe('Robert Byrne');
  expect(placeholderText(3, 'pt')).toBe(3);
});

test('zero takes the plural in Portuguese, and the page names Brazilian Portuguese', () => {
  expect(languageTag('pt')).toBe('pt-BR');
  expect(i18n.t('games:library.summary', { lng: 'pt', count: 0 })).toBe('0 partidas na sua coleção');
});
