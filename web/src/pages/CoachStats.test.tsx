import { fireEvent, screen, within } from '@testing-library/react';
import { fakeServer, renderAt } from '../test/harness';
import type { GameStatsData, InsightsData, StatsRow } from '../types';

const row = (extra: Partial<StatsRow> = {}): StatsRow => ({ moves: 100, inaccuracy: 8, mistake: 4, blunder: 2, error_rate: 14, blunder_rate: 2, acpl: 40, ...extra });

const INSIGHTS: InsightsData = {
  user: 'player', games: 12, wins: 8, draws: 1, losses: 3, avgAcc: 82.3, avgCpl: 41, blPerGame: 1.5, totalBlunders: 18,
  mistakes: 9, inaccuracies: 20, coverage: { analyzed: 3, total: 12 },
  grades: { best: 60, good: 30, blunder: 10 },
  series: [
    { id: 1, date: '2026.01.01', acpl: 60, acc: 70, blunders: 3, result: 0, opp: 'Old' },
    { id: 2, date: '2026.09.20', acpl: 40, acc: 80, blunders: 1, result: 1, opp: 'Recent' },
    { id: 3, date: '2026.10.01', acpl: 20, acc: 90, blunders: 0, result: 1, opp: 'Newest' },
  ],
  phases: [],
  colors: [{ color: 'white', games: 7, winrate: 71, acpl: 38, bl_per_game: 1.2 }, { color: 'black', games: 5, winrate: 60, acpl: 44, bl_per_game: 1.8 }],
  opponents: Array.from({ length: 10 }, (_, i) => ({ opp: `Rival ${i + 1}`, games: 10 - i, w: 5, d: 1, l: 4 - Math.min(i, 4), acpl: 40 })),
  openings: [], recurring: [], concepts: [], worstBlunders: [],
};

const STATS: GameStatsData = {
  counts: { games: 12, analyzed: 3, timed_games: 2 },
  accuracy: { opening: row({ accuracy: 80.5 }), middlegame: row({ accuracy: 86 }), endgame: row({ accuracy: 93.8 }), overall: row({ accuracy: 85 }) },
  heatmap: { bucket_size: 5, by_move: [row({ bucket: '1-5', error_rate: 16 }), row({ bucket: '6-10', error_rate: 27 }), row({ bucket: '61+', moves: 0 })], peak: '6-10' },
  time: { timed_moves: 40, by_think_time: [row({ bucket: '<2s', error_rate: 9, blunder_rate: 1.5 })], by_clock: [] },
  tilt: { recommendation: { break_after_losses: 1, text: null } },
  performance: { by_rating: { much_higher: { games: 6, wins: 1, draws: 1, losses: 4, score_pct: 25 } } },
  summary: { weaknesses: [], facts: [] },
  motifs: { errors: 5, allowed: [{ tag: 'fork', slug: 'fork', count: 3, examples: [] }], missed: [] },
};

function show() {
  const server = fakeServer();
  server.on('api/insights', () => INSIGHTS);
  server.on('api/stats', () => STATS);
  return renderAt('/coach/progress');
}

describe('Coach stats', () => {
  test('lays out the overview: the title, Rooky\'s read, figures, moves, blind spots and opponents', async () => {
    show();
    expect(await screen.findByRole('heading', { level: 1, name: 'Coach' })).toBeInTheDocument();
    expect(screen.getByText('3 of 12 games analyzed · 100 of your moves checked by Stockfish')).toBeInTheDocument();
    const read = await screen.findByRole('region', { name: "Rooky's read on your stats" });
    expect(within(read).getByText('Your weakest phase: Opening')).toBeInTheDocument();
    expect(within(read).getByText('Your errors peak at moves 6-10.')).toBeInTheDocument();
    expect(within(read).getAllByRole('listitem')).toHaveLength(3);
    expect(document.querySelectorAll('.coach-moves-legend li')).toHaveLength(3);
    expect(screen.getByText('82.3%')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Your moves' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Your blind spots' })).toBeInTheDocument();
    expect(screen.getByText('Peak: moves 6-10')).toBeInTheDocument();
    expect(screen.getByText('White · 7 games')).toBeInTheDocument();
    // Opponents: the top eight, then all of them.
    expect(screen.queryByText('Rival 9')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show all 10' }));
    expect(screen.getByText('Rival 10')).toBeInTheDocument();
  });

  test('a range narrows the figures and the chart to the analyzed games in it', async () => {
    show();
    await screen.findByRole('heading', { name: 'Form over time' });
    fireEvent.click(screen.getByRole('button', { name: 'Last 30 days' }));
    const games = screen.getAllByText('Games')[0].closest('.coach-kpi')!;
    expect(games).toHaveTextContent('2');
    expect(screen.getAllByText('Analyzed games in this range').length).toBeGreaterThan(0);
  });

  test('the review board, move explanation and full review link follow every ply', async () => {
    const server = fakeServer();
    const start = { fen: '1n3rk1/7p/1p2p3/R2p1pp1/3P4/p3P1P1/7P/1R4K1', cp: 249,
      best: { san: 'Rxb6', uci: 'b1b6' }, alternative: { cp: 0 } };
    const played = { fen: '1n3rk1/7p/1R2p3/R2p1pp1/3P4/p3P1P1/7P/6K1', cp: 286,
      grade: 'great', san: 'Rxb6', uci: 'b1b6', number: 34, best: { san: 'Nd7', uci: 'b8d7' } };
    const actual = { fen: '1n3rk1/7p/1R2p3/R2p1pp1/3P4/4P1P1/p6P/6K1', cp: 389,
      grade: 'mistake', class: 'mistake', san: 'a2', uci: 'a3a2', number: 34 };
    const next = { fen: '1n3rk1/R6p/1R2p3/3p1pp1/3P4/4P1P1/p6P/6K1', san: 'Ra7', uci: 'a5a7', number: 35 };
    const last = { fen: '1n3rk1/R6p/1R2p3/3p1pp1/3P4/4P1P1/7P/q5K1', san: 'a1=Q+', uci: 'a2a1q', number: 35, grade: 'best' };
    const item = { id: 'rook', color: 'white', opponent: 'Duke', ply: 1, number: 34, san: 'Rxb6',
      before: start, played, actual, timeline: [start, played, actual, next, last],
      reply: { fen: '5rk1/3n3p/1R2p3/R2p1pp1/3P4/p3P1P1/7P/6K1', san: 'Nd7', uci: 'b8d7', number: 34, projected: true } };
    server.on('api/insights', () => ({ ...INSIGHTS, grades: { great: 1 } }));
    server.on(/^api\/insights\/moves/, () => ({ total: 1, offset: 0, limit: 5, examples: [item] }));
    renderAt('/coach/progress?grade=great');
    const modal = within(await screen.findByRole('dialog'));
    const slider = await modal.findByRole('slider');
    const verdict = document.querySelector('#move-examples .example-verdict')!;
    const board = document.querySelector('#move-examples #board')!;
    expect(board.querySelector('[data-square=b6] .grade-great')).toBeVisible();
    expect(verdict).toHaveTextContent('White captured the pawn on b6 with the rook from b1.');
    expect(verdict).toHaveTextContent(/next best loses \d+%/);
    fireEvent.click(modal.getByRole('button', { name: 'Next move' }));
    expect(verdict).toHaveTextContent('34… a2 is a mistake');
    expect(verdict).toHaveTextContent('Black’s winning chances fell');
    expect(verdict).toHaveTextContent('Stockfish preferred Nd7');
    expect(board.querySelector('[data-square=a2] .grade-mistake')).toBeVisible();
    expect(modal.getByRole('link')).toHaveAttribute('href', '/games/rook/2');
    fireEvent.change(slider, { target: { value: '3' } });
    expect(board.querySelector('.grade-mark')).toBeNull();
    expect(verdict).toHaveTextContent('White moved the rook from a5 to a7.');
    fireEvent.change(slider, { target: { value: '4' } });
    expect(verdict).toHaveTextContent('The pawn promoted to queen. Check.');
    expect(board.querySelector('[data-square=g1]')).toHaveClass('check');
    expect(modal.getByRole('link')).toHaveAttribute('href', '/games/rook/4');
    fireEvent.change(slider, { target: { value: '0' } });
    expect(verdict).toHaveTextContent('White to move.');
    expect(modal.getByRole('link')).toHaveAttribute('href', '/games/rook/0');
    fireEvent.click(modal.getByRole('button', { name: 'Best reply Nd7' }));
    expect(verdict).toHaveTextContent('Engine line');
    expect(board.querySelector('.grade-mark')).toBeNull();
    expect(modal.getByRole('link')).toHaveAttribute('href', '/games/rook/1');
    expect(server.calls.some(call => ['api/engine', 'api/line', 'api/review'].includes(call.path))).toBe(false);
  });

  test('scrubbing a black badge keeps White scores, real replies and projections distinct', async () => {
    const server = fakeServer();
    const start = { fen: '8/8/8/8/8/8/8/8', cp: 0 };
    const played = { ...start, cp: 120, san: 'Bg4', number: 10, uci: 'f5g4' };
    const actual = { ...start, cp: -90, san: 'Qxc6+', number: 11, uci: 'c4c6' };
    const item = { id: 'sample', color: 'black', opponent: 'Rival', ply: 1, number: 10, san: 'Bg4',
      before: start, played, actual, reply: actual, best: { ...played, cp: 0, san: 'Qd7', projected: true },
      timeline: [start, played, actual] };
    server.on('api/insights', () => ({ ...INSIGHTS, grades: { 'tunnel-visioned': 1 } }));
    server.on(/^api\/insights\/moves/, () => ({ total: 1, offset: 0, limit: 5, examples: [item] }));
    renderAt('/coach/progress?grade=tunnel-visioned');
    const modal = within(await screen.findByRole('dialog'));
    const slider = await modal.findByRole('slider');
    const bar = document.querySelector('#move-examples .eval-track')!;
    expect(bar).toHaveClass('flipped');
    expect(bar).toHaveAttribute('data-label', 'top');
    expect(bar).toHaveAttribute('data-ahead', 'white');
    fireEvent.change(slider, { target: { value: '2' } });
    expect(bar).toHaveAttribute('data-label', 'bottom');
    expect(bar).toHaveAttribute('data-ahead', 'black');
    expect(modal.getByText('11. Qxc6+')).toBeVisible();
    fireEvent.click(modal.getByRole('button', { name: /Stockfish preferred/ }));
    expect(modal.getByText('Projected · Roughly even')).toBeVisible();
    fireEvent.click(modal.getByRole('button', { name: 'Back to your move' }));
    expect(modal.getByRole('slider')).toHaveValue('1');
    expect(server.calls.filter(call => call.path.startsWith('api/insights/moves'))).toHaveLength(1);
  });

  test('orders by frequency, filters badges and opens the exact move with separate game and engine replies', async () => {
    const server = fakeServer();
    const position = (san: string, uci: string) => ({ fen: '8/8/8/8/8/8/8/8', san, uci });
    const example = { id: 'first', ply: 9, number: 5, color: 'white', san: 'Nxd4', opponent: 'Rival', date: '2026.09.04',
      reason: 'check', piece: 'pawn', before: position('', ''), played: position('Nxd4', 'f3d4'), actual: position('d5', 'd7d5'),
      reply: position('Qa5+', 'd8a5'), best: position('a3', 'a2a3') };
    server.on('api/insights', () => ({ ...INSIGHTS, grades: { speculative: 3, greedy: 56, good: 700 } }));
    server.on(/^api\/insights\/moves/, (_, url) => ({
      total: 56, offset: 0, limit: 5, examples: [example, { ...example, id: 'other', opponent: 'Other player' }],
      counts: { greedy: 56 }, url,
    }));
    const { location } = renderAt('/coach/progress');
    const rows = within((await screen.findByRole('heading', { name: 'Your moves' })).closest('section')!);
    const first = () => rows.getAllByRole('button', { name: /Good|Greedy|Speculative/ })[0];
    expect(first()).toHaveTextContent('Good');
    fireEvent.change(rows.getByRole('combobox'), { target: { value: 'rare' } });
    expect(first()).toHaveTextContent('Speculative');
    fireEvent.click(rows.getByRole('button', { name: 'Badges only' }));
    expect(rows.queryByRole('button', { name: /Good/ })).toBeNull();
    fireEvent.click(rows.getByRole('button', { name: /Greedy/ }));
    const modal = within(await screen.findByRole('dialog', { name: 'Greedy' }));
    expect(await modal.findByText(/took their pawn on d4/)).toHaveTextContent('Qa5+');
    expect(modal.getByRole('button', { name: 'They played d5' })).toBeInTheDocument();
    const reply = modal.getByRole('button', { name: 'Best reply Qa5+' });
    fireEvent.click(reply);
    expect(reply).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(modal.getByText('Other player'));
    expect(modal.getByRole('link')).toHaveAttribute('href', '/games/other/9');
    expect(location().search).toContain('example=1');
    fireEvent.click(modal.getByRole('button', { name: 'More games' }));
    expect(location().search).toContain('offset=5');
    expect(server.calls.some(call => call.path === 'api/engine' || call.path === 'api/review')).toBe(false);
  });

  test('/insights keeps its own overview', async () => {
    const server = fakeServer();
    server.on('api/insights', () => INSIGHTS);
    renderAt('/insights');
    expect(await screen.findByText('3 / 12 games analyzed')).toBeInTheDocument();
    expect(document.querySelector('.coach-stats')).toBeNull();
  });
});
