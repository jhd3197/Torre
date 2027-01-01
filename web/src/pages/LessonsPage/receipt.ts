import { studioHost } from '../../lib/studio';
import type { Standings } from '../../components/ranking/standings';
import type { Lesson, StepReport } from '../../types';

interface Receipt {
  startedAt: number;
  xp: number;
  waiting: string[];
  before: Standings | null;
  runs: Record<string, StepReport>;
}

const key = 'torre-lesson-receipt';
const player = () => {
  const host = studioHost();
  return host ? host.dataset.player : 'local';
};

// Preserve only this tab's display data across a reload. The server remains
// the sole source of progress and XP, and no answer is posted again.
export function saveReceipt(receipt: Receipt) {
  try {
    const owner = player();
    if (owner) sessionStorage.setItem(key, JSON.stringify({ ...receipt, owner, path: location.pathname }));
  } catch { /* optional on devices without tab storage */ }
}

export function clearReceipt() {
  try { sessionStorage.removeItem(key); } catch { /* storage blocked */ }
}

export function reloadReceipt(): Receipt | null {
  try {
    const nav = performance.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined;
    if (nav?.type !== 'reload') return null;
    const saved = JSON.parse(sessionStorage.getItem(key) ?? 'null');
    if (!saved?.owner || saved.owner !== player() || saved.path !== location.pathname) return null;
    const age = Date.now() - saved.startedAt;
    if (!Number.isSafeInteger(saved.startedAt) || age < 0 || age > 6 * 60 * 60 * 1000) return null;
    if (!Array.isArray(saved.waiting) || !saved.waiting.every((id: unknown) => typeof id === 'string')) return null;
    if (saved.before && (!Array.isArray(saved.before.rows) || !saved.before.rows.every((row: Standings['rows'][number]) =>
      row?.places && typeof row.alias === 'string' && Number.isFinite(row.points)))) return null;
    if (!Number.isSafeInteger(saved.xp) || saved.xp < 0 || !saved.runs || typeof saved.runs !== 'object') return null;
    return saved;
  } catch { return null; }
}

// Only keep the scores and public identifiers needed to compare places.
// The ladder takes names and pictures from the fresh list after the lesson.
export function weeklyStart(list: Standings | null): Standings | null {
  if (!list?.joined || !list.weekStart) return null;
  const rows = list.rows.filter(row => row.me || row.places.world?.points)
    .map(({ alias, points, places, me, wins }) => ({ alias, points, places, me, wins, country: null, following: false }));
  return { joined: true, weekStart: list.weekStart, rows, need: {}, top: list.top };
}

// A refresh can cut off an award response after the server recorded the answer.
// Only count first completions that its ledger now confirms.
export function recoveredXp(waiting: string[], result: Pick<Lesson, 'stepResults' | 'xpPerStep'> | null) {
  return new Set(waiting.filter(id => result?.stepResults?.[id]?.completedAt)).size * (result?.xpPerStep ?? 0);
}
