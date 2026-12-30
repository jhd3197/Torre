// The recorded matches: every file is a whole game, and the order, the pace and the words of the show.
import i18n from '../i18n';
import {
  beatMs, beatsOf, commentedLive, commentOn, commentText, loadShow, markWatched, momentAt, nextMoment, plyAt, quotesOf, reelOf, SHOWS, triedBy, whiteShare, type Show,
} from './arenaShows';
import { POSTERS } from '../components/arena/posterLooks';
import { replayBoards } from './replayBoard';
import type { Grade } from '../types';

const LETTER: Record<string, string> = { K: 'K', Q: 'Q', R: 'R', B: 'B', N: 'N', O: 'K' };
const all = await Promise.all(SHOWS.map(card => loadShow(card.slug)));

describe('the recorded matches', () => {
  test.each(SHOWS.map((card, i) => [card.slug, card, all[i]!] as const))('%s is a whole game', (slug, card, show) => {
    const uci = show.uci.split(' '), san = show.san.split(' '), plies = uci.length;
    expect(show).toMatchObject({ slug, date: card.date, result: card.result, end: card.end, players: card.players });
    expect([san.length, show.evals.length, show.seconds.length, card.plies]).toEqual([plies, plies + 1, plies, plies]);
    // Each move starts with the piece it names, and the last one ends the game as the card says.
    const boards = replayBoards(uci.map((move, i) => ({ uci: move, san: san[i] })), show.result, show.end);
    uci.forEach((move, i) => {
      const piece = boards[i].pieces[move.slice(0, 2)];
      expect(piece?.toUpperCase(), `${i + 1}. ${san[i]}`).toBe(LETTER[san[i][0]] ?? 'P');
      expect(piece === piece.toUpperCase(), `${i + 1}. ${san[i]}`).toBe(i % 2 === 0);
    });
    expect(san.at(-1)!.endsWith('#')).toBe(show.end === 'checkmate');
    if (show.end === 'checkmate') expect(show.result).toBe(plies % 2 ? '1-0' : '0-1');
    // It says who played: a model by its full name and how it was asked, an engine by its version.
    for (const player of show.players) {
      if (player.model) expect(player).toMatchObject({ help: expect.any(Number), answers: expect.stringMatching(/^(listed|free)$/) });
      else expect(player.version).toMatch(/\d/);
    }
    // The impossible moves on the poster are the ones in the file, and dice only follow the last try.
    const tried = [0, 0];
    for (const [ply, list] of Object.entries(show.impossible)) tried[Number(ply) % 2 ? 0 : 1] += list.length;
    expect(card.impossible).toEqual(tried);
    for (const ply of show.random) expect(show.impossible[ply]?.length ?? 0).toBeLessThanOrEqual(show.tries);
    expect(card.random).toEqual([show.random.filter(ply => ply % 2).length, show.random.filter(ply => ply % 2 === 0).length]);
    // The big moments are in order, and the end is the last of them.
    const at = show.moments.map(([ply]) => ply);
    expect(at).toEqual([...new Set(at)].sort((a, b) => a - b));
    expect(show.moments.at(-1)).toEqual([plies, show.end === 'checkmate' ? 'mate' : 'draw']);
  });

  test('each has a title and a poster of its own', () => {
    expect(new Set(SHOWS.map(card => card.slug)).size).toBe(SHOWS.length);
    for (const { slug } of SHOWS) {
      expect(i18n.exists(`arena:shows.${slug}`), slug).toBe(true);
      expect(POSTERS[slug], slug).toBeDefined();
    }
    expect(Object.keys(POSTERS).sort()).toEqual(SHOWS.map(card => card.slug).sort());
  });

  test('the commentator has words for them, and never a broken one', () => {
    for (const show of all) {
      const reel = reelOf(show!);
      const said = reel.moves.map((_, i) => commentText(reel, i + 1, commentOn(reel, i + 1)));
      expect(said.filter(Boolean).length, show!.slug).toBeGreaterThan(reel.moves.length / 4);
      for (const text of said) expect(text).not.toMatch(/undefined|null|NaN|\{\{|\$t/);
      expect(said.at(-1), show!.slug).not.toBe('');
    }
  });
});

// A short made-up line for the order and the pace of things.
const show = (extra: Partial<Show> = {}): Show => ({
  slug: 'test', date: '2026-12-29', ids: ['a'], players: [{ name: 'A', model: 'x/a', answers: 'free', help: 0 }, { name: 'B', version: 'B 1' }], result: '1-0', end: 'checkmate',
  tries: 3, fallback: 'random', judge: 'Stockfish 18', uci: 'e2e4 e7e5 g1f3 b8c6 f1c4 g8f6', san: 'e4 e5 Nf3 Nc6 Bc4 Nf6',
  evals: [20, 30, 25, 30, 30, 30, 30], seconds: [1, null, 2, null, 3, null], grades: {}, best: {}, says: {}, impossible: {}, random: [], moments: [[6, 'mate']], ...extra,
});

describe('the order of the show', () => {
  const tried = show({ impossible: { 3: [{ move: 'Nf4', why: 'reach' }, { move: 'Ke3', why: 'reach' }], 4: [{ move: 'Nb4', why: 'reach' }] } });

  test('impossible answers come before the move they were made for', () => {
    expect(beatsOf(tried).slice(0, 8)).toEqual([
      { kind: 'open' }, { kind: 'move', ply: 1 }, { kind: 'move', ply: 2 }, { kind: 'try', ply: 3, index: 0 }, { kind: 'try', ply: 3, index: 1 }, { kind: 'move', ply: 3 },
      { kind: 'try', ply: 4, index: 0 }, { kind: 'move', ply: 4 },
    ]);
    expect(beatsOf(tried).map(plyAt)).toEqual([0, 1, 2, 2, 2, 3, 3, 4, 5, 6]);
  });

  test('they are counted for each side as they happen', () => {
    const at = (index: number) => triedBy(tried, beatsOf(tried)[index]);
    expect([0, 2, 3, 4, 5, 6, 9].map(at)).toEqual([[0, 0], [0, 0], [1, 0], [2, 0], [2, 0], [2, 1], [2, 1]]);
  });

  test('the next big moment is the first one still to come', () => {
    const { moments } = show({ moments: [[2, 'blunder'], [6, 'mate']] });
    expect(nextMoment({ moments }, 0)).toEqual([2, 'blunder']);
    expect(nextMoment({ moments }, 2)).toEqual([6, 'mate']);
    expect(nextMoment({ moments }, 6)).toBeNull();
    expect(momentAt({ moments }, 2)).toBe('blunder');
    expect(momentAt({ moments }, 3)).toBeNull();
  });
});

describe('the pace of the show', () => {
  const long = 'I keep the pressure on the center and wait for my moment to strike.';

  test('a model is quoted at every moment, at the answer to it, and now and then in between', () => {
    const plies = 40, says = Object.fromEntries(Array.from({ length: plies }, (_, i) => [i + 1, long]));
    const quotes = [...quotesOf({ says, moments: [[20, 'blunder']], grades: { 6: 'book' }, uci: Array(plies).fill('a1a2').join(' ') })].sort((a, b) => a - b);
    expect(quotes).toContain(20);
    expect(quotes).toContain(21);
    expect(quotes).not.toContain(6);
    for (let i = 1; i < quotes.length; i++) if (quotes[i] !== 21) expect(quotes[i] - quotes[i - 1]).toBeGreaterThanOrEqual(6);
  });

  test('words that are too short or too long do not stop a quiet game', () => {
    const quotes = quotesOf({ says: { 7: 'Good.', 8: long.repeat(4), 9: long }, moments: [], grades: {}, uci: Array(12).fill('a1a2').join(' ') });
    expect([...quotes]).toEqual([9]);
  });

  test('there is time to read what stands there, and a big moment stays longest', () => {
    const match = show({ moments: [[4, 'blunder'], [6, 'mate']], grades: { 1: 'book' as Grade } });
    const ms = (ply: number, quote = '') => beatMs(match, { kind: 'move', ply }, quote, '');
    expect(ms(1)).toBeLessThan(ms(2));
    expect(ms(2)).toBeLessThan(ms(4));
    expect(ms(2, long)).toBeGreaterThan(ms(2) + 1000);
    expect(ms(2, long.repeat(20))).toBeLessThan(9000);
    expect(beatMs(match, { kind: 'try', ply: 4, index: 0 }, '', '')).toBeGreaterThan(beatMs(match, { kind: 'try', ply: 2, index: 0 }, '', ''));
  });
});

describe('the commentator', () => {
  test('is quiet in the opening until it has a name', () => {
    const reel = reelOf(show({ grades: { 1: 'book', 2: 'book', 3: 'book' }, opening: { ply: 3, name: 'Italian Game' } }));
    expect(commentOn(reel, 1)).toEqual([]);
    expect(commentText(reel, 3, commentOn(reel, 3))).toContain('Italian');
  });

  test('knows a match in play only by its moves and its grades', () => {
    const moves = show().uci.split(' ').map((uci, i) => ({ uci, san: show().san.split(' ')[i] }));
    const board = { ...replayBoards(moves).at(-1)!, result: null, termination: null };
    const live = commentedLive(moves, ['book', 'book', null, 'blunder', null, null], [null, null, 60, null, null, null], [4], board);
    expect(live.show).toMatchObject({ grades: { 1: 'book', 2: 'book', 4: 'blunder' }, evals: [], best: {}, result: null, random: [4] });
    expect(live.outOfBook).toBe(3);
    expect(live.boards).toHaveLength(7);
    // No score is known for the moves so far, so none is spoken of.
    expect(commentText(live, 4, commentOn(live, 4))).not.toBe('');
  });
});

test('White has all of the bar with a forced mate, none of it against one, and half when nobody knows', () => {
  expect([whiteShare('m3'), whiteShare('m-2'), whiteShare(null), whiteShare(0)]).toEqual([100, 0, 50, 50]);
  expect(whiteShare(300)).toBeGreaterThan(70);
});

test('a match that was watched is remembered once', () => {
  markWatched('one');
  markWatched('two');
  markWatched('one');
  expect(localStorage.getItem('chess-jd-arena-watched')).toBe('one two');
});
