// What /api/coach/home sends for a player whose forks go wrong: three games, a slip in two of them.
import type { CoachHomeData, FocusRow, SkillMoment } from '../components/CoachHome';

export const moment = (extra: Partial<SkillMoment> = {}): SkillMoment => ({
  game: '77', date: '2026.10.09', opponent: 'Granny Rose', bot: 'granny-rose', ply: 15, kind: 'allowed', number: 8,
  fen: 'r1bq1rk1/pppp1ppp/2nb4/8/3Pn3/P2B1N2/1P3PPP/RNBQK2R w KQ - 0 8', color: 'white', move: 'd1b3', san: 'Qb3',
  reply: 'c6d4', reply_san: 'Nxd4', before: 77, after: 46,
  line: 'Here the knight could jump in.', rule: 'Look at every knight jump first.', solved: false, ...extra,
});

export const focusRow = (extra: Partial<FocusRow> = {}): FocusRow => ({
  skill: 'fork', family: 'tactics', name: 'forks', title: 'Forks', idea: 'A fork is one piece attacking two targets at once.',
  mastery: 42, confidence: 0.9, trend: 'worse', events: 30, week: { ok: 1, missed: 2, games_missed: 2 }, evidence: [],
  since: '2026-10-08', start: 40, pinned: false, themes: ['fork'], lessons: ['knight-fork'],
  fresh: { count: 4, ok: 3, pct: 75 }, goal: { count: 6, pct: 75 },
  history: [
    { game: '75', date: '2026.10.07', opponent: 'Duke', bot: null, ok: false, ply: 27 },
    { game: '76', date: '2026.10.08', opponent: 'Duke', bot: null, ok: true, ply: null },
    { game: '77', date: '2026.10.09', opponent: 'Granny Rose', bot: 'granny-rose', ok: false, ply: 15 },
  ],
  moments: [moment(), moment({ game: '75', date: '2026.10.07', opponent: 'Duke', bot: null, ply: 27, number: 14, line: 'This one was a pawn fork.', rule: 'Pawns fork too.' })],
  slips: { total: 2, solved: 0 }, practice: { count: 4, ok: 3 }, watched: false, alone: { games: 0, clean: 0 }, ...extra,
});

export const coachHome = (extra: Partial<CoachHomeData> = {}): CoachHomeData => ({
  day: '2026-10-10', briefing: [], says: ["Right now, we're working on forks.", 'They cost you two of three games.'],
  focus: [focusRow()],
  session: { slug: 'session-2026-10-10-fork', title: 'Forks', summary: '', skill: 'fork', steps: 8, minutes: 8, step: 0, completed: null, kinds: ['explain', 'play'] },
  changes: [], graduated: [], skills: [focusRow()], games: [], hasGames: true, ...extra,
});
