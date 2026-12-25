import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { OPENING_STORIES, storyFor } from './openings';
import { openingArt, openingFamilyArt, openingKey } from '../lib/art';

const lessons = new Set(readdirSync(join(__dirname, '../../../torre/content/lessons')).filter(f => f.endsWith('.json')).map(f => f.replace(/\.json$/, '')));

test('every opening story has a matching emblem and links only to lessons that exist', () => {
  for (const [key, story] of Object.entries(OPENING_STORIES)) {
    expect(openingKey(story.name, ''), story.name).toBe(key);
    expect(existsSync(join(__dirname, '../../public', openingFamilyArt(key))), key).toBe(true);
    if (story.course) expect(lessons, `${key} course`).toContain(story.course);
    if (story.game) expect(lessons, `${key} game`).toContain(story.game.lesson);
  }
});

test('the openings in Insights find their story', () => {
  expect(storyFor(openingKey('London System', 'D02'))?.name).toBe('London System');
  expect(storyFor(openingKey('East Indian Defense', 'A48'))?.name).toBe("Queen's Pawn Game");
  expect(storyFor(openingKey('Philidor Defense', 'C41'))?.course).toBe('philidor-setup');
  expect(storyFor(openingKey('QGD: Exchange', 'D35'))?.moves).toBe('1. d4 d5 2. c4');
  expect(openingKey('D35', 'D35')).toBe('queens-gambit');
  expect(openingKey('D10', 'D10')).toBe('slav');
  expect(storyFor(openingKey('Ruy Lopez: Bird Defense', 'C61'))?.name).toBe('Ruy Lopez');
  expect(storyFor(openingKey("King’s Indian Defense: Classical", 'E92'))?.name).toBe("King's Indian Defense");
});

test.each([
  ['Nimzo-Indian Defense', 'E20'], ['Réti Opening', 'A06'], ["King's Indian Attack", 'A07'],
  ['Modern Defense', 'B06'], ['Benoni Defense', 'A56'], ['Grünfeld Defense', 'D70'], ['Unknown', ''],
])('%s keeps neutral art and has no unrelated story', (name, eco) => {
  expect(openingArt(name, eco)).toBe('art/topics/opening.webp');
  expect(storyFor(openingKey(name, eco))).toBeUndefined();
});
