import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { BOSS_POSES, bossArt, lessonArt, openingArt, PAGE_ART, PROGRESS_ART, PUZZLE_ART } from './art';
import type { LessonCategory } from '../types';

test('openings are matched by name, most specific first', () => {
  expect(openingArt('Indian / Trompowsky', 'A45')).toBe('art/openings/trompowsky.webp');
  expect(openingArt("King's Pawn: Uncommon", 'B00')).toBe('art/openings/kings-pawn.webp');
  expect(openingArt('Uncommon Openings', 'A00')).toBe('art/openings/uncommon.webp');
  expect(openingArt("Queen's Gambit Declined", 'D30')).toBe('art/openings/queens-gambit.webp');
  expect(openingArt('Pirc Defense', 'B07')).toBe('art/openings/pirc.webp');
});

test('an unnamed opening falls back to its ECO family', () => {
  expect(openingArt('A48', 'A48')).toBe('art/openings/queens-pawn.webp');
  expect(openingArt('D05', 'D05')).toBe('art/openings/colle.webp');
  expect(openingArt('C44', 'C44')).toBe('art/openings/kings-pawn.webp');
});

test('lessons find their art by slug, then by whole words', () => {
  expect(lessonArt('carlsen-anand-2013')).toBe('art/history/carlsen.webp');
  expect(lessonArt('botvinnik-capablanca-1938')).toBe('art/history/botvinnik.webp');
  expect(lessonArt('mikhail-tal')).toBe('art/history/tal.webp');
  expect(lessonArt('fischer-game-of-the-century')).toBe('art/history/fischer.webp');
  expect(lessonArt('fatal-pins')).toBe('art/badges/pin-color.webp'); // "tal" inside a word is not Tal
  expect(lessonArt('something-new')).toBe('art/badges/scholar-color.webp');
});

test('no two lessons of a Story chapter show the same picture', () => {
  const folder = resolve('../torre/content/lessons');
  const chapters: Record<string, [string, string][]> = {};
  for (const file of readdirSync(folder).filter(name => name.endsWith('.json') && name !== 'units.json')) {
    const slug = file.slice(0, -'.json'.length);
    const { unit, category } = JSON.parse(readFileSync(resolve(folder, file), 'utf-8')) as { unit?: string; category: string };
    // The Story map draws this one itself (LessonArtwork).
    if (slug !== 'en-passant') (chapters[category] ??= []).push([slug, lessonArt(slug, unit)]);
  }
  expect(Object.keys(chapters)).toHaveLength(7);
  for (const lessons of Object.values(chapters)) {
    const twice = lessons.filter(([, art]) => lessons.filter(other => other[1] === art).length > 1);
    expect(twice).toEqual([]);
  }
});

test('a series without its own art takes its champion or era', () => {
  expect(lessonArt('some-game', 'Judit Polgár')).toBe('art/history/polgar.webp');
  expect(lessonArt('some-event', 'Great Tournaments')).toBe('art/history/romantic-era.webp');
  expect(lessonArt('the-rook', 'Rules of the game')).toBe('art/pieces/white-rook.webp');
});

test('mate cards show one dart per move and each tactic has its own shared illustration', () => {
  expect([1, 2, 3, 4].map(n => PUZZLE_ART[`mate-in-${n}`])).toEqual([
    'art/badges/checkmate-color.webp', 'art/topics/mate-in-1.webp', 'art/topics/mate-in-2.webp', 'art/topics/mate-in-3.webp',
  ]);
  expect(new Set(Object.values(PUZZLE_ART)).size).toBe(Object.keys(PUZZLE_ART).length);
  for (const id of ['x-ray', 'clearance', 'interference']) {
    expect(lessonArt(id)).toBe(PUZZLE_ART[id]);
    expect(existsSync(resolve('public', PUZZLE_ART[id]))).toBe(true);
  }
});

test('the coach picks a cover from the lesson metadata even if the slug contains a champion or a tactic', () => {
  const session = (skill: string) => lessonArt('session-2026-10-10-' + skill, null, { kind: 'session', skill, game: null });
  const skills = ['hanging-piece', 'defence', 'fork', 'pin', 'skewer', 'discovered-attack', 'deflection', 'sacrifice',
    'mate-in-one', 'mating-attack', 'back-rank', 'promotion', 'pawn-endgame', 'piece-endgame'];
  const covers = skills.map(session);
  expect(new Set(covers).size).toBe(skills.length);
  expect(covers).not.toContain(PROGRESS_ART.study);
  expect(session('mate-in-one')).toBe(PUZZLE_ART['mate-in-1']);
  expect(session('piece-endgame')).toBe(PUZZLE_ART['rook-endgame']);
  expect(lessonArt('game-tal', null, { kind: 'game', skill: null, game: 'tal' })).toBe('art/topics/mistakes.webp');
  const placement = (category: LessonCategory) => lessonArt('placement-' + category, null, { kind: 'placement', category, skill: null, game: null });
  expect(placement('endgames')).toBe(PAGE_ART.Endgames);
  expect(placement('openings')).toBe(PAGE_ART.Openings);
  expect(placement('tactics')).toBe(PAGE_ART.Puzzles);
});

test('every drawn pose of a boss exists', () => {
  const files = Object.keys(BOSS_POSES).flatMap(id => BOSS_POSES[id].map(pose => bossArt({ id }, pose)!));
  expect(files.filter(file => !existsSync(resolve('public', file)))).toEqual([]);
});
