import { Chess } from 'chess.js';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { OPENING_COURSES } from './openingLines';
import { OPENING_STORIES } from './openings';
import {
  answered, courseOf, isMine, learnedOf, linesOf, momentOf, numbered, openingsAt, ownLines, PLACES, placeOf, played, readLine, reasonAt, reasonFor, suggested, withNumber, type SavedLine,
} from '../lib/openingCourse';

const courses = Object.entries(OPENING_COURSES);

test.each(courses)('%s: legal lines, a reason for every move of the player', (key, course) => {
  expect(OPENING_STORIES[key]).toBeDefined();
  const [main, ...answers] = linesOf(key);
  expect(main.moves.map(move => move.san).join(' ')).toBe(course.moves);
  expect(course.answers.length).toBeGreaterThan(0);
  for (const [i, line] of [main, ...answers].entries()) {
    const asked = line.moves.map((_, ply) => ply).filter(ply => ply >= line.from && isMine(course.side, ply));
    expect(asked).toHaveLength((i ? course.answers[i - 1] : course).why.length);
    expect(isMine(course.side, line.moves.length - 1)).toBe(true); // it ends with the player's own move
    for (const ply of asked) expect(reasonAt(key, i, ply)).toMatch(/[.!]$/);
    if (i) { // the opponent leaves the main line, with a move the course does not already show there
      expect(isMine(course.side, line.from)).toBe(false);
      expect(line.moves).toHaveLength(line.from + course.answers[i - 1].moves.split(' ').length);
      expect(line.moves[line.from].san).not.toBe(main.moves[line.from].san);
    }
  }
});

test('the reasons never name a piece by its English letter', () => {
  const words = courses.flatMap(([, course]) => [course.aim, course.suits, ...course.why, ...course.answers.flatMap(other => other.why)]);
  expect(words.filter(text => /\b[KQRBN]x?[a-h][1-8]/.test(text))).toEqual([]);
});

test('every opening has its figure', () => {
  if (!existsSync(join(__dirname, '../../public/art/openings'))) return; // the art is not part of the repository
  expect(courses.filter(([key]) => !existsSync(join(__dirname, `../../public/art/openings/${key}.webp`))).map(([key]) => key)).toEqual([]);
});

test('typed lines are read up to the first move that is not legal', () => {
  expect(readLine('1. e4 e5 2.Nf3').moves.map(move => move.uci)).toEqual(['e2e4', 'e7e5', 'g1f3']);
  expect(readLine('1. e4 e5 2. Ke3')).toEqual({ moves: [{ san: 'e4', uci: 'e2e4' }, { san: 'e5', uci: 'e7e5' }], whole: false });
  expect(readLine('')).toEqual({ moves: [], whole: true });
  expect([withNumber('Bc4', 4), withNumber('Nf6', 5), numbered(['e4', 'e5', 'Nf3'])]).toEqual(['3. Bc4', '3… Nf6', '1. e4 e5 2. Nf3']);
});

test('a repeat knows why its move is played', () => {
  expect(reasonFor('white', ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'])).toMatch(/f7/);
  expect(reasonFor('white', ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'd3'])).toMatch(/e4/); // from an other answer
  expect(reasonFor('black', ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'])).toBeUndefined();
  expect(reasonFor('white', ['a3'])).toBeUndefined();
});

test('the repertoire says how much of an opening is known', () => {
  const [main, other] = linesOf('italian');
  const position = (sans: string[]) => { const chess = new Chess(); sans.forEach(san => chess.move(san)); return `white:${chess.fen()}`; };
  const line = (text: string, cards: SavedLine['cards']): SavedLine => ({ id: text, color: 'white', text, added: null, cards });
  const first = position([]), second = position(['e4', 'e5']);
  expect(learnedOf('italian', [])).toEqual({ saved: [false, false, false], ids: [], total: 10, known: 0, due: 0 });
  const mine = [line(main.text, { [first]: 'known', [second]: 'due', third: 'new' }), line(other.text, { [first]: 'known', [second]: 'due' }), line('1. d4 d5 2. e4', {})];
  expect(learnedOf('italian', mine)).toEqual({ saved: [true, true, false], ids: [main.text, other.text], total: 10, known: 2, due: 1 });
  expect(ownLines(mine).map(own => own.text)).toEqual(['1. d4 d5 2. e4']);
  expect(ownLines([{ ...mine[0], color: 'black' }])).toHaveLength(1);
});

test('a move from the board joins the line when it is legal', () => {
  const { moves } = readLine('e4 e5');
  expect(played(moves, 'g1f3')?.at(-1)).toEqual({ san: 'Nf3', uci: 'g1f3' });
  expect(played(moves, 'g1g3')).toBeNull();
});

test('every opening belongs to one of the three moments, and the next one is suggested', () => {
  expect(PLACES.flatMap(place => openingsAt(place)).sort()).toEqual(Object.keys(OPENING_COURSES).sort());
  expect([placeOf('italian'), placeOf('caro-kann'), placeOf('slav')]).toEqual(['white', 'e4', 'd4']);
  expect([momentOf('white', []), momentOf('black', ['e4']), momentOf('black', ['d4', 'd5', 'c4'])]).toEqual(['white', 'e4', 'd4']);
  const whole = (key: string, known = learnedOf(key, []).total): SavedLine[] => linesOf(key).map(({ text }, i) => ({
    id: `${key}-${i}`, color: OPENING_COURSES[key].side, text, added: null, cards: i ? {} : Object.fromEntries(Array.from({ length: known }, (_, n) => [`${key}-${n}`, 'known' as const])),
  }));
  const [first, second, third] = openingsAt('white');
  expect([suggested('white', []), answered('white', [])]).toEqual([first, false]);
  expect([suggested('white', whole(first)), answered('white', whole(first))]).toEqual([second, true]);
  expect([suggested('white', whole(third, 2)), answered('white', whole(third, 2))]).toEqual([third, false]); // begun ones first
  expect(answered('e4', whole(first))).toBe(false);
});

test('a position knows its opening once the player has begun it', () => {
  const mine: SavedLine[] = [{ id: 'a', color: 'white', text: linesOf('italian')[0].text, added: null }];
  expect(courseOf('white', ['e4', 'e5'], mine)).toBe('italian');
  expect(courseOf('white', ['e4', 'e5'], [])).toBeUndefined();
  expect(courseOf('black', ['e4', 'e5'], mine)).toBeUndefined();
});
