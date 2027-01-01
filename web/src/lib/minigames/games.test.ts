import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { seeded } from '../drills';
import { GAMES, climb, gameById, LEVEL_BOARDS, mix, mixLevel, mixPace, nextBoard, seedOf } from './index';
import { squaresOf } from './board';
import { LEVELS, type Action, type MiniGame, type Scene } from './types';

/** The scene once everything that moves by itself has moved. */
const settled = (scene: Scene): Scene => (scene.then ? settled(scene.then.scene) : scene);

/** Whether the screen would let the player do this. */
function offered(scene: Scene, action: Action): boolean {
  if (action.type === 'move') return !!scene.moves?.[action.from]?.includes(action.to);
  if (action.type === 'tap') return !!scene.taps?.includes(action.square);
  return !!scene.choices?.some(choice => choice.id === action.choice);
}

const LANGUAGES = ['en', 'es', 'pt', 'de'].map(language => {
  const { games } = JSON.parse(readFileSync(resolve(`src/i18n/locales/${language}/minigames.json`), 'utf8')) as { games: Record<string, Record<string, string>> };
  return [language, games] as const;
});
/** The texts of the game that a scene shows, and those of every scene that follows by itself. */
const textsOf = (scene: Scene): string[] => [scene.ask, ...(scene.choices ?? []).flatMap(choice => choice.label ?? []), ...(scene.then ? textsOf(scene.then.scene) : [])];

/** Everything the player could do now. */
function options(scene: Scene): Action[] {
  return [
    ...Object.entries(scene.moves ?? {}).flatMap(([from, to]) => to.map(square => ({ type: 'move' as const, from, to: square }))),
    ...(scene.taps ?? []).map(square => ({ type: 'tap' as const, square })),
    ...(scene.choices ?? []).map(choice => ({ type: 'pick' as const, choice: choice.id })),
  ];
}

/** Follow the game's own answer to the end, asking again after every move. Says whether a mistake was possible on the way. */
function solve(game: MiniGame, start: Scene, texts: Set<string>): boolean {
  let scene = settled(start), trap = false;
  for (let steps = 1; steps < 60; steps++) {
    for (const key of textsOf(scene)) texts.add(key);
    trap ||= options(scene).some(option => game.act(scene, option).verdict === 'wrong');
    const [action] = game.answer(scene);
    expect(action, `${game.id} has no answer`).toBeDefined();
    expect(offered(scene, action), `${game.id}: ${JSON.stringify(action)}`).toBe(true);
    const { verdict, scene: next } = game.act(scene, action);
    if (verdict === 'solved') return trap;
    expect(verdict, `${game.id} calls its own answer wrong`).toBe('on');
    for (const key of textsOf(next)) texts.add(key);
    scene = settled(next);
  }
  throw new Error(`${game.id} never ends`);
}

const SEEDS = 40;
/** What a player sees of a board. */
const look = ({ pieces, flag, stars, who, values, choices, flipped }: Scene) => JSON.stringify([pieces, flag, stars, who, values, choices, flipped]);

describe.each(GAMES.map(game => [game.id, game] as const))('%s', (_, game) => {
  test('every board of every level can be solved, and can be got wrong', () => {
    const texts = new Set<string>();
    for (let level = 1; level <= LEVELS; level++) {
      const rng = seeded(level * 1000);
      let last: Scene | undefined;
      let decisions = 0;
      for (let i = 0; i < SEEDS; i++) {
        const scene = game.make(level, rng);
        for (const key of textsOf(scene)) texts.add(key);
        expect(scene.seconds).toBeGreaterThan(2);
        for (const at of [...Object.keys(scene.pieces), ...(scene.flag ? [scene.flag] : [])]) expect(squaresOf(scene.size)).toContain(at);
        if (last) expect(look(nextBoard(game, level, rng, last))).not.toBe(look(last));
        if (solve(game, scene, texts)) decisions++;
        last = scene;
      }
      // The first level may be plain sailing.
      if (level > 1) expect(decisions, `${game.id} at level ${level} cannot be got wrong`).toBeGreaterThan(SEEDS * 0.9);
    }
    for (const [language, games] of LANGUAGES) for (const key of ['name', 'how', ...texts]) expect(games[game.id]?.[key], `${language}: ${game.id}.${key}`).toBeTruthy();
  }, 30_000);

  test('the same seed makes the same board', () => {
    expect(game.make(4, seeded(9))).toEqual(game.make(4, seeded(9)));
  });

  test('its small board on the page has its pieces and its moves inside', () => {
    const { size, pieces, play } = game.demo;
    const inside = squaresOf(size);
    for (const at of Object.keys(pieces)) expect(inside).toContain(at);
    expect(play.length).toBeGreaterThan(0);
    for (const step of play) for (const at of step.replace(/^[A-Za-z](?=[a-h]\d$)/, '').match(/../g)!) expect(inside).toContain(at);
  });
});

test('a mix is the same for the same day, never repeats a game at once and gets harder and faster', () => {
  const row = (words: string) => {
    const boards = mix(seedOf(words));
    return Array.from({ length: 40 }, () => boards.next().value);
  };
  const today = row('2026-12-29');
  expect(row('2026-12-29').map(round => [round.game.id, round.scene.pieces])).toEqual(today.map(round => [round.game.id, round.scene.pieces]));
  expect(row('2026-12-30').map(round => round.game.id)).not.toEqual(today.map(round => round.game.id));
  today.forEach((round, i) => { if (i) expect(round.game.id).not.toBe(today[i - 1].game.id); });
  expect(new Set(today.slice(0, GAMES.length).map(round => round.game.id)).size).toBe(GAMES.length);
  expect([mixLevel(0), mixLevel(4), mixLevel(400)]).toEqual([1, 2, LEVELS]);
  expect(mixPace(0)).toBe(1);
  expect(mixPace(10)).toBeLessThan(mixPace(9));
  expect(mixPace(500)).toBeGreaterThan(0.5);
});

test('a level stays with its game', () => {
  const boards = climb(gameById('rook-race')!, 3, 7);
  for (let i = 0; i < LEVEL_BOARDS + 2; i++) expect(boards.next().value).toMatchObject({ level: 3, game: { id: 'rook-race' } });
});

test('a game that finds no board draws again, and one that never finds any says so', () => {
  let draws = 0;
  const rare: MiniGame = { ...GAMES[0], make: (level, rng) => { if (++draws % 3) throw new Error('No board found.'); return GAMES[0].make(level, rng); } };
  expect(nextBoard(rare, 1, seeded(1)).pieces).toBeTruthy();
  expect(draws).toBe(3);
  expect(() => nextBoard({ ...rare, make: () => { throw new Error('No board found.'); } }, 1, seeded(1))).toThrow('No board found.');
});

test('every picture of a game exists', () => {
  for (const { friend, host, demo } of GAMES) {
    for (const art of [friend, demo.starArt, ...Object.values(host ?? {}), ...Object.values(demo.props ?? {})]) {
      if (art) expect(existsSync(resolve('public', art.replace(/^\//, ''))), art).toBe(true);
    }
  }
});
