import { act, screen, waitFor } from '@testing-library/react';
import { renderHook } from '@testing-library/react';
import { useEngine } from '../hooks/useChess';
import { savePlay } from '../lib/storage';
import { appBasename } from '../lib/base';
import { fakeServer, renderAt, START } from '../test/harness';
import { continueNode } from '../lib/nextStep';
import { STORY_CHAPTERS } from '../data/story';
import type { LessonCard, LessonCategory } from '../types';

const lesson = (slug: string, category: LessonCategory, completed: string | null = null): LessonCard => ({
  slug, title: `Lesson ${slug}`, summary: 'A lesson.', category, level: 'beginner', minutes: 5,
  requires: [], unit: null, practice: null, step: 0, completed, steps: 3,
});

const profile = { xp: 240, level: 3, xpIntoLevel: 40, xpForLevel: 300, streak: { count: 4, doneToday: false, goal: 30, xpToday: 12 } };

describe('Home', () => {
  test('the hero points START at the current story node, with practice and today below', async () => {
    const server = fakeServer();
    server.on('api/lessons', () => ({ lessons: [lesson('how-pieces-move', 'basics', '2026-09-01'), lesson('the-rules', 'basics')], problems: [] }));
    server.on('api/puzzles', () => ({ rating: 1523, rated: 10, total: 100, missed: 2, trend: [], themes: [], groups: [], recent: [], problems: [] }));
    server.on('api/today', () => ({ drills: { due: 1, new: 1, new_total: 5, total: 5, learned: 2, next_due: null },
      reviews: { due: 1, scheduled: 2, next_due: null }, mine: { total: 0, fresh: 0, today: 0 }, todo: 3 }));
    server.on('api/profile', () => profile);
    renderAt('/');
    // The hero: first uncompleted node of the first unlocked chapter.
    expect(await screen.findByRole('heading', { name: 'Lesson the-rules' })).toBeInTheDocument();
    expect(screen.getByText('Chapter 1 · First Moves · Lesson')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Start the lesson' })).toHaveAttribute('href', '/story/lesson/the-rules');
    // Practice row: three doors, with live stats (the rail has its own
    // Puzzles link, so match the card by its stat line).
    expect(screen.getByRole('link', { name: /Puzzles Rating/ })).toHaveAttribute('href', '/puzzles');
    expect(screen.getByText('Rating 1523')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Fix your mistakes/ })).toHaveAttribute('href', '/train');
    expect(await screen.findByText('3 things to fix today.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Play a bot/ })).toHaveAttribute('href', '/play/bots');
    // Today: streak, this week as seven cells, today's goal.
    expect(screen.getByText('4-day streak')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Today' }).querySelectorAll('.home-week li')).toHaveLength(7);
    expect(screen.getByRole('progressbar', { name: 'Today’s XP goal' })).toHaveAttribute('aria-valuenow', '12');
  });

  test('a saved game gets a slim continue banner above the hero', async () => {
    const server = fakeServer();
    server.on('api/lessons', () => ({ lessons: [lesson('the-rules', 'basics')], problems: [] }));
    savePlay({ initialFen: START, moves: [{ uci: 'e2e4', san: 'e4' }], playerColor: 'white', level: 4, result: null });
    renderAt('/');
    const banner = await screen.findByRole('link', { name: /Game in progress/ });
    expect(banner).toHaveAttribute('href', '/play');
    expect(banner).toHaveTextContent('you vs. Stockfish, 1 move in');
  });

  test.each([
    ['Granny Rose', { botId: 'granny-rose', botName: 'Granny Rose' }],
    ['Charlie Scout', { botId: 'charlie-scout' }], // an older save, or a boss: only the id
    ['Stockfish', { botId: 'long-gone' }],
  ])('a game against %s is named in the banner', async (name, bot) => {
    fakeServer().on('api/lessons', () => ({ lessons: [], problems: [] }));
    savePlay({ initialFen: START, moves: [{ uci: 'e2e4', san: 'e4' }], playerColor: 'white', level: 4, result: null, ...bot });
    renderAt('/');
    expect(await screen.findByRole('link', { name: /Game in progress/ })).toHaveTextContent(`you vs. ${name}, 1 move in`);
  });

  test('when the boss is next, the hero says who and shows the portrait', async () => {
    fakeServer().on('api/lessons', () => ({ lessons: [lesson('the-rules', 'basics', '2026-09-01')], problems: [] }));
    localStorage.setItem('story-gauntlet-first-moves', '1');
    renderAt('/');
    expect(await screen.findByRole('heading', { name: 'Boss: Charlie Scout' })).toBeInTheDocument();
    expect(document.querySelector('.home-hero-boss')).toHaveAttribute('src', expect.stringMatching(/\.webp/));
  });

  test('an unreachable catalog still lands on the story map', async () => {
    fakeServer();
    renderAt('/');
    expect(await screen.findByText('The story map is unreachable.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open Story' })).toHaveAttribute('href', '/story');
  });

  test('continueNode walks the chapters in order and knows when the journey is done', () => {
    const catalog = { lessons: [lesson('a', 'basics', '2026-09-01'), lesson('b', 'basics')], problems: [] };
    // The first undone lesson of the first unlocked chapter is current.
    expect(continueNode(catalog, {})?.node.lesson?.slug).toBe('b');
    // Lessons done: the gauntlet is next, then the boss.
    const lessonsDone = { lessons: [lesson('a', 'basics', '2026-09-01')], problems: [] };
    expect(continueNode(lessonsDone, {})?.node.kind).toBe('gauntlet');
    localStorage.setItem('story-gauntlet-first-moves', '1');
    expect(continueNode(lessonsDone, {})?.node.kind).toBe('boss');
    // Boss beaten: chapter 2 opens even with no lessons of its own.
    expect(continueNode(lessonsDone, { 'charlie-scout': 1 })?.chapter.id).toBe('the-mating-net');
    // Everything done everywhere: nothing left to continue.
    for (const chapter of STORY_CHAPTERS) localStorage.setItem(`story-gauntlet-${chapter.id}`, '1');
    const stars = Object.fromEntries(STORY_CHAPTERS.map(chapter => [chapter.bossBotId, 1]));
    expect(continueNode({ lessons: [], problems: [] }, stars)).toBeNull();
  });

  test('a finished journey gets a celebratory hero', async () => {
    const server = fakeServer();
    server.on('api/lessons', () => ({ lessons: [], problems: [] }));
    server.on('api/profile', () => profile);
    for (const chapter of STORY_CHAPTERS) localStorage.setItem(`story-gauntlet-${chapter.id}`, '1');
    localStorage.setItem('chess-jd-stars-v1', JSON.stringify(Object.fromEntries(STORY_CHAPTERS.map(chapter => [chapter.bossBotId, 1]))));
    renderAt('/');
    expect(await screen.findByRole('heading', { name: 'Journey complete.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Revisit the map' })).toHaveAttribute('href', '/story');
  });
});

describe('engine analysis', () => {
  test('a late result for an earlier position is never shown for the current one', async () => {
    const resolvers: ((value: Response) => void)[] = [];
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(resolve => resolvers.push(resolve))));
    const { result, rerender } = renderHook(({ moves }) => useEngine(START, moves, true, 0), { initialProps: { moves: [] as { uci: string; san: string }[] } });
    await waitFor(() => expect(resolvers).toHaveLength(1));
    rerender({ moves: [{ uci: 'e2e4', san: 'e4' }] });
    await act(async () => {
      resolvers[0](new Response(JSON.stringify({ lines: [{ cp: 999, mate: null, moves: [], uci: [] }], best: 'd2d4' })));
    });
    expect(result.current.result).toBeNull();
    expect(result.current.status).toBe('pending');
  });
});

describe('base path', () => {
  test('the basename comes from the page <base>', () => {
    const base = document.createElement('base');
    base.href = 'http://localhost/apps/chess/';
    document.head.append(base);
    try { expect(appBasename()).toBe('/apps/chess'); } finally { base.remove(); }
    expect(appBasename()).toBe('/');
  });
});
