import FACES from '../data/botFaces.json';
import art from '../../bot-art.json';
import { shortName } from './botName';

test('a bot goes by its first name, with a short title it is known by', () => {
  const names: [string, string][] = [
    ['Owen Shutter', 'Owen'], ['Don Ramón Lugo', 'Don Ramón'], ['Dr. Olga Petrova', 'Dr. Olga'], ['El Silbón', 'El Silbón'],
    ['Gambit Gloria', 'Gloria'], ['Iron Wall Ivo', 'Ivo'], ['Abuelo Ramón', 'Ramón'], ['Baron Blunder', 'Blunder'], ['Rooky', 'Rooky'],
  ];
  for (const [name, short] of names) expect(shortName({ name, avatar: 'x' })).toBe(short);
});

test('a legend goes by surname, an engine by its whole name', () => {
  const legends: [string, string, string][] = [
    ['José Raúl Capablanca', 'Capablanca', 'Capablanca'], ['Richard Réti', 'Reti', 'Réti'], ['Hou Yifan', 'Hou', 'Hou'],
    ['Louis de la Bourdonnais', 'DeLaBourdonnais', 'Bourdonnais'], ['Judit Polgar', 'PolgarJ', 'J. Polgar'], ['Wesley So', 'So', 'So'],
  ];
  for (const [name, masterId, short] of legends) expect(shortName({ name, masterId })).toBe(short);
  expect(shortName({ name: 'Leela Chess Zero' })).toBe('Leela Chess Zero');
});

test('every figure has a place for its face, and every place a figure', () => {
  const figures = Object.keys(art).flatMap(path => path.match(/^art\/bots\/(.+)\.webp$/)?.[1] ?? []);
  expect(Object.keys(FACES).filter(key => !key.startsWith('legends/')).sort()).toEqual(figures.sort());
  for (const [key, [left, top, side]] of Object.entries(FACES)) {
    expect(side, key).toBeGreaterThan(100);
    expect(Math.min(left, top), key).toBeGreaterThanOrEqual(0);
    expect(left + side, key).toBeLessThanOrEqual(360);
    expect(top + side, key).toBeLessThanOrEqual(480);
  }
});
