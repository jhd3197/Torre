// The story map: chapter banners, hard locks, node links; and the boss focus screen.
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { fakeServer, playMove, renderAt, START, type FakeServer } from '../test/harness';
import { savePlay } from '../lib/storage';
import { recordStars } from '../lib/stars';
import { STORY_CHAPTERS } from '../data/story';
import xpToken from '../assets/xp-token.webp';
import goldStar from '../assets/star-gold.webp';
import chapterBook from '../assets/chapter-book.webp';
import type { LessonCard } from '../types';

const card = (slug: string, category: LessonCard['category'], completed: string | null = null): LessonCard => ({
  slug, title: `Lesson ${slug}`, summary: '', category, level: 'beginner', minutes: 5,
  requires: [], unit: null, practice: null, steps: 3, step: 0, completed,
});

function lessonsServer(lessons: LessonCard[]): FakeServer {
  const server = fakeServer();
  server.on('api/lessons', () => ({ lessons, problems: [] }));
  return server;
}

describe('StoryPage', () => {
  test('hosted players can open the Story stars leaderboard from the map', async () => {
    const server = lessonsServer([]);
    server.on('auth/me', () => ({ email: 'player@example.org' }));
    renderAt('/story');
    expect(await within(screen.getByRole('main')).findByRole('link', { name: 'Leaderboard' }))
      .toHaveAttribute('href', '/leaderboard?metric=stars');
  });

  test('renders every chapter banner in campaign order', async () => {
    lessonsServer([card('the-rook', 'basics'), card('back-rank', 'checkmates')]);
    renderAt('/story');
    await act(async () => {});
    const banners = screen.getAllByRole('heading', { level: 2 }).map(h => h.textContent);
    expect(banners).toEqual(STORY_CHAPTERS.map(chapter => chapter.title));
    expect(screen.queryByRole('link', { name: 'Leaderboard' })).toBeNull();
  });

  test('chapter 1 is open with a current node; chapter 2 stays locked until the boss falls', async () => {
    lessonsServer([card('the-rook', 'basics'), card('back-rank', 'checkmates')]);
    renderAt('/story');
    await act(async () => {});
    // The first lesson of chapter 1 is the current node, with a Start flag and a story link.
    const start = screen.getByText('Start');
    expect(start.closest('a')).toHaveAttribute('href', '/story/lesson/the-rook');
    // Chapter 2's section announces itself as locked; its nodes are not links.
    const locked = screen.getByLabelText('Chapter 2, locked');
    expect(within(locked).queryByRole('link')).toBeNull();
  });

  test('jump focuses the current node and a saved lesson opens at the next unfinished step', async () => {
    lessonsServer([{ ...card('the-rook', 'basics'), step: 1 }]);
    renderAt('/story');
    fireEvent.click(await screen.findByRole('button', { name: /Jump to the next activity/ }));
    expect(document.activeElement).toHaveAttribute('href', '/story/lesson/the-rook/2');
    expect(document.activeElement).toHaveTextContent('Step 2 of 3');
  });

  test('the gauntlet can retry loading without leaving the chapter', async () => {
    const server = lessonsServer([]);
    server.on(/^api\/puzzles\/next/, () => { throw new Error('offline'); });
    renderAt('/story/gauntlet/' + STORY_CHAPTERS[0].id);
    expect(await screen.findByText('offline')).toBeInTheDocument();
    const requests = () => server.calls.filter(c => c.path.startsWith('api/puzzles/next')).length;
    const first = requests();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('offline')).toBeInTheDocument();
    expect(requests()).toBe(first + 1);
  });

  test('beating a chapter boss unlocks the next chapter', async () => {
    recordStars(STORY_CHAPTERS[0].bossBotId, 1);
    try {
      lessonsServer([card('the-rook', 'basics', '2026-01-01'), card('back-rank', 'checkmates')]);
      renderAt('/story');
      await act(async () => {});
      expect(screen.queryByLabelText('Chapter 2, locked')).toBeNull();
      const links = screen.getAllByRole('link').map(link => link.getAttribute('href'));
      // Chapter 1's gauntlet is now the current node there; chapter 2's first lesson opens.
      expect(links).toContain(`/story/gauntlet/${STORY_CHAPTERS[0].id}`);
      expect(links).toContain(`/story/lesson/back-rank`);
      // Chapter 2's own gauntlet and boss stay locked until its path reaches them.
      expect(links).not.toContain(`/story/gauntlet/${STORY_CHAPTERS[1].id}`);
      expect(links).not.toContain(`/story/boss/${STORY_CHAPTERS[1].id}`);
    } finally {
      localStorage.clear();
    }
  });

  test('the library link offers free browsing outside the path', async () => {
    lessonsServer([]);
    renderAt('/story');
    await act(async () => {});
    expect(screen.getByRole('link', { name: /lesson library/i })).toHaveAttribute('href', '/lessons');
  });

  test('the progress card pairs each total with its own icon', async () => {
    const server = lessonsServer([card('the-rook', 'basics')]);
    server.on('api/profile', () => ({ xp: 835, level: 4 }));
    recordStars(STORY_CHAPTERS[0].bossBotId, 2);
    renderAt('/story');
    const progress = within(await screen.findByRole('complementary', { name: 'Your progress' }));
    await progress.findByText('835');
    for (const [label, value, icon] of [
      ['XP earned', '835', xpToken],
      ['Stars', '2', goldStar],
      ['Chapters', `0/${STORY_CHAPTERS.length}`, chapterBook],
    ]) {
      const tile = progress.getByText(label);
      expect(within(tile).getByText(value)).toBeInTheDocument();
      expect(tile.querySelector('img')).toHaveAttribute('src', icon);
    }
  });

  test('shows today’s goal ring from the profile streak, quiet until done', async () => {
    const server = lessonsServer([]);
    server.on('api/profile', () => ({
      xp: 40, level: 1, xpIntoLevel: 40, xpForLevel: 100,
      streak: { count: 2, doneToday: false, goal: 30, xpToday: 18 },
    }));
    renderAt('/story');
    await act(async () => {});
    expect(screen.getByRole('img', { name: 'Today’s goal: 18 of 30 XP' })).toBeInTheDocument();
    const goal = screen.getByText('Today’s goal 18/30 XP').closest('.daily-goal');
    expect(goal).not.toHaveClass('done');
    expect(document.querySelector('.side-streak-head img')).not.toHaveClass('lit');
  });

  test('the goal ring celebrates a done day', async () => {
    const server = lessonsServer([]);
    server.on('api/profile', () => ({
      xp: 40, level: 1, xpIntoLevel: 40, xpForLevel: 100,
      streak: { count: 3, doneToday: true, goal: 30, xpToday: 30 },
    }));
    renderAt('/story');
    await act(async () => {});
    expect(screen.getByText('Today’s goal 30/30 XP').closest('.daily-goal')).toHaveClass('done');
    expect(document.querySelector('.side-streak-head img')).toHaveClass('lit');
  });
});

describe('Story level check', () => {
  const lessons = ['the-rook', 'the-bishop', 'the-queen', 'the-knight', 'the-king', 'the-pawn', 'check-and-checkmate', 'stalemate']
    .map(slug => card(slug, 'basics'));
  const tasks = ['rook', 'bishop', 'queen', 'knight', 'king', 'pawn', 'mate', 'stalemate'];
  const exercises = lessons.map(({ slug, title }, i) => ({
    slug, title, task: tasks[i], squares: { take: 'e4', leave: 'd4' },
    step: { id: slug, kind: 'play', fen: START, title: null, prompt: '', hint: null, success: null,
      marks: [], moves: [{ uci: 'e2e4', san: 'e4' }], alternatives: [], mate: false },
  }));
  const pass = () => fireEvent.click(screen.getByRole('button', { name: 'Practice this later' }));

  test('a first-time player can check their level and go back to the new suggested bot', async () => {
    const server = lessonsServer(lessons);
    const placement = { score: 0, total: 8, band: 'starter' };
    server.on('api/story/placement', body => {
      if (!body) return { exercises };
      server.on('api/profile', () => ({ xp: 0, placement }));
      return { placement, eligible: [], next: 'The rook' };
    });
    renderAt('/play/bots');
    fireEvent.click(await screen.findByRole('link', { name: 'Check my level' }));
    await screen.findByRole('button', { name: 'Practice this later' });
    for (let i = 0; i < 8; i++) pass();
    await screen.findByText(/at your own pace/);
    fireEvent.click(screen.getByRole('link', { name: 'Play a bot' }));
    expect(await screen.findByText(/based on your Story challenge/)).toBeVisible();
    expect(document.querySelector('.suggested-game strong')).toHaveTextContent(/· 350$/);
  });

  test('scores the current attempt, leaves hints and passes for practice and asks before skipping', async () => {
    const server = lessonsServer(lessons);
    const placement = { score: 1, total: 8, band: 'starter' };
    server.on('api/story/placement', body => body
      ? { placement, eligible: ['the-rook'], next: 'The bishop' } : { exercises });
    server.on('api/lessons/skip', () => {
      server.on('api/profile', () => ({ xp: 0, placement }));
      server.on('api/lessons', () => ({ lessons: [{ ...lessons[0], completed: 'today', skipped: true }, ...lessons.slice(1)], problems: [] }));
      return { skipped: ['the-rook'] };
    });
    renderAt('/story');
    fireEvent.click(await screen.findByRole('link', { name: 'Check my level' }));
    expect(await screen.findByText(/Your rook can make two captures/)).toBeInTheDocument();
    await playMove(/on e2$/, /e4$/);
    expect(screen.getByText(/Nothing was guarding e4.*d4 was guarded/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Continue/ }));
    expect(screen.getByText(/Your bishop can make two captures/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show a hint' }));
    await playMove(/on e2$/, /e4$/);
    fireEvent.click(screen.getByRole('button', { name: /Continue/ }));
    for (let i = 2; i < 8; i++) pass();
    const skip = await screen.findByRole('button', { name: 'Skip 1 lesson' });
    expect(screen.getByText(/Recommended next lesson .*The bishop/)).toBeInTheDocument();
    expect(server.calls.filter(c => c.path === 'api/story/placement' && c.body).map(c => c.body)).toEqual([
      { results: Object.fromEntries(lessons.map(l => [l.slug, l.slug === 'the-rook'])) },
    ]);
    expect(server.calls.some(c => c.path.startsWith('api/lessons/'))).toBe(false);
    fireEvent.click(skip);
    const skipped = await screen.findByRole('link', { name: /Skipped/ });
    expect(skipped).toHaveAttribute('href', '/story/lesson/the-rook');
    expect(within(skipped).queryByRole('img', { name: /stars/ })).toBeNull();
    expect(screen.getByText('0 / 8 lessons')).toBeInTheDocument();
    expect(screen.getByText(/Story level .*Learning the pieces .*1\/8/)).toBeInTheDocument();
    await waitFor(() => expect(document.activeElement).toHaveAttribute('href', '/story/lesson/the-bishop'));
    expect(server.calls.find(c => c.path === 'api/lessons/skip')?.body).toEqual({ slugs: ['the-rook'] });
  });

  test('every task has its words', async () => {
    const server = lessonsServer(lessons);
    server.on('api/story/placement', () => ({ exercises }));
    renderAt('/story/placement');
    for (const words of [/Your rook can/, /Your bishop can/, /Your queen can/, /Your knight can/, /Your king stands next to/, /worth more/, /in one move/, /end in a draw/]) {
      expect(await screen.findByText(words)).toBeInTheDocument();
      if (words.source !== 'end in a draw') pass();
    }
  });

  test('a player with a puzzle rating and the basics behind them is not asked to check their level', async () => {
    const done = lessons.map(l => ({ ...l, completed: 'today', skipped: true }));
    const server = lessonsServer(done);
    server.on('api/puzzles', () => ({ rating: 1100, rated: 30 }));
    const first = renderAt('/story');
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('link', { name: 'Check my level' })).toBeNull());
    first.unmount();
    // With lessons still to skip, the check is worth taking.
    lessonsServer(lessons).on('api/puzzles', () => ({ rating: 1100, rated: 30 }));
    renderAt('/story');
    expect(await screen.findByRole('link', { name: 'Check my level' })).toBeInTheDocument();
  });

  test('leaving a check early changes neither the level nor the path', async () => {
    const server = lessonsServer(lessons);
    server.on('api/story/placement', () => ({ exercises }));
    renderAt('/story/placement');
    fireEvent.click(await screen.findByRole('button', { name: 'Practice this later' }));
    fireEvent.click(screen.getByRole('link', { name: 'Back to the map' }));
    expect(await screen.findByText('Start')).toBeInTheDocument();
    expect(server.calls.some(c => c.path === 'api/story/placement' && c.body || c.path === 'api/lessons/skip')).toBe(false);
  });

  test('keeping a winning position without solving the task needs a retry and offers practice', async () => {
    const server = lessonsServer(lessons);
    server.on('api/story/placement', body => body
      ? { placement: { score: 0, total: 8, band: 'starter' }, eligible: [], next: 'The rook' } : { exercises });
    server.on('api/move', () => ({ san: 'd4', termination: null }));
    server.on('api/judge', () => ({ verdict: 'good', loss: 0, line: [], uci: [] }));
    renderAt('/story/placement');
    await playMove(/on d2$/, /d4$/);
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    await playMove(/on e2$/, /e4$/);
    fireEvent.click(screen.getByRole('button', { name: /Continue/ }));
    for (let i = 1; i < 8; i++) pass();
    expect(await screen.findByText(/at your own pace/)).toBeInTheDocument();
    expect(server.calls.find(c => c.path === 'api/story/placement' && c.body)?.body?.results).toEqual(
      Object.fromEntries(lessons.map(l => [l.slug, false])));
    expect(screen.queryByRole('button', { name: /Skip/ })).toBeNull();
    fireEvent.click(screen.getByRole('link', { name: 'Back to the map' }));
    expect((await screen.findByText('Start')).closest('a')).toHaveAttribute('href', '/story/lesson/the-rook');
  });

  test('after skipping the first eight, Home and Story point to castling with no stars awarded', async () => {
    lessonsServer([...lessons.map(l => ({ ...l, completed: 'today', skipped: true })), card('castling', 'basics')]);
    const view = renderAt('/');
    expect(await screen.findByRole('link', { name: 'Start the lesson' })).toHaveAttribute('href', '/story/lesson/castling');
    await act(() => view.router.navigate('/story'));
    expect((await screen.findByText('Start')).closest('a')).toHaveAttribute('href', '/story/lesson/castling');
    expect(screen.getByLabelText('0 of 30 stars')).toBeInTheDocument();
    expect(screen.getAllByText('Skipped · Play anytime')).toHaveLength(8);
    expect(screen.getByLabelText('Chapter 2, locked')).toBeInTheDocument();
  });
});

describe('the placement offer', () => {
  const ratedServer = (rating: number) => {
    const server = lessonsServer([card('the-rook', 'basics'), card('back-rank', 'checkmates')]);
    server.on('api/puzzles', () => ({ rating, rated: 25 }));
    return server;
  };

  test('a rated player with chapter 2 locked gets the one-time skip-ahead modal', async () => {
    ratedServer(1500);
    renderAt('/story');
    await act(async () => {});
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('You already solve tactics like a 1500 player');
    expect(within(dialog).getByRole('button', { name: 'Unlock up to Chapter 4' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Start from the beginning' })).toBeInTheDocument();
  });

  test('accepting unlocks through the offered chapter and records the placement', async () => {
    try {
      ratedServer(1250);
      renderAt('/story');
      await act(async () => {});
      fireEvent.click(await screen.findByRole('button', { name: 'Unlock up to Chapter 2' }));
      await act(async () => {});
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(JSON.parse(localStorage.getItem('story-placement')!)).toEqual({ unlockedThrough: 2 });
      expect(screen.queryByLabelText('Chapter 2, locked')).toBeNull();
      expect(screen.getByLabelText('Chapter 3, locked')).toBeInTheDocument();
    } finally {
      localStorage.clear();
    }
  });

  test('declining records the decline and never asks again', async () => {
    try {
      ratedServer(1800);
      renderAt('/story');
      await act(async () => {});
      fireEvent.click(await screen.findByRole('button', { name: 'Start from the beginning' }));
      await act(async () => {});
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(JSON.parse(localStorage.getItem('story-placement')!)).toEqual({ declined: true });
      expect(screen.getByLabelText('Chapter 2, locked')).toBeInTheDocument();
    } finally {
      localStorage.clear();
    }
  });

  test('a fresh install at the default rating gets no offer: it has not solved any rated puzzles', async () => {
    const server = lessonsServer([card('the-rook', 'basics'), card('back-rank', 'checkmates')]);
    server.on('api/puzzles', () => ({ rating: 1500, rated: 0 }));
    renderAt('/story');
    await act(async () => {});
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  test('no modal below 1200, once answered, or when chapter 2 is already open', async () => {
    ratedServer(1100);
    renderAt('/story');
    await act(async () => {});
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  test('no modal when the offer was already answered', async () => {
    try {
      localStorage.setItem('story-placement', JSON.stringify({ declined: true }));
      ratedServer(1800);
      renderAt('/story');
      await act(async () => {});
      await act(async () => {});
      expect(screen.queryByRole('dialog')).toBeNull();
    } finally {
      localStorage.clear();
    }
  });

  test('no modal when chapter 2 is already open', async () => {
    recordStars(STORY_CHAPTERS[0].bossBotId, 1);
    try {
      ratedServer(1800);
      renderAt('/story');
      await act(async () => {});
      await act(async () => {});
      expect(screen.queryByRole('dialog')).toBeNull();
    } finally {
      localStorage.clear();
    }
  });
});

describe('Story focus mode', () => {
  test('the boss page renders shell-less with an exit X that asks before leaving', async () => {
    fakeServer();
    const view = renderAt(`/story/boss/${STORY_CHAPTERS[0].id}`);
    await act(async () => {});
    // No nav rail, and the boss intro is up.
    expect(document.querySelector('.rail-shell')).toBeNull();
    const boss = STORY_CHAPTERS[0].bossBotId;
    expect(screen.getByRole('button', { name: 'Start the fight' })).toBeInTheDocument();
    expect(boss).toBeTruthy();
    // The X opens the exit modal instead of leaving.
    fireEvent.click(screen.getByRole('button', { name: /leave/i }));
    expect(await screen.findByRole('dialog')).toHaveTextContent('Wait, don’t go!');
    fireEvent.click(screen.getByRole('button', { name: 'Keep learning' }));
    // Leaving returns to the story map.
    fireEvent.click(screen.getByRole('button', { name: /leave/i }));
    fireEvent.click(await screen.findByRole('button', { name: 'Leave' }));
    await act(async () => {});
    expect(view.location().pathname).toBe('/story');
  });

  test('a game in progress offers a resume action against the same boss', async () => {
    fakeServer();
    savePlay({ initialFen: '', moves: [], playerColor: 'white', level: 4, result: null, botId: STORY_CHAPTERS[0].bossBotId });
    renderAt('/story/boss/' + STORY_CHAPTERS[0].id);
    expect(await screen.findByRole('button', { name: /Resume against/ })).toBeInTheDocument();
  });

  test('a beaten boss shows the earned stars and offers to fight again', async () => {
    recordStars(STORY_CHAPTERS[0].bossBotId, 2);
    try {
      fakeServer();
      renderAt(`/story/boss/${STORY_CHAPTERS[0].id}`);
      await act(async () => {});
      expect(screen.getByRole('button', { name: 'Fight again' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Start the fight' })).toBeNull();
      expect(screen.getByText(/already fallen/)).toBeInTheDocument();
    } finally {
      localStorage.clear();
    }
  });

  test('an unknown chapter redirects back to the map', async () => {
    fakeServer().on('api/lessons', () => ({ lessons: [], problems: [] }));
    const view = renderAt('/story/boss/no-such-chapter');
    await act(async () => {});
    expect(view.location().pathname).toBe('/story');
  });
});
