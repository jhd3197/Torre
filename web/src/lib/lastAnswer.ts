// What the server said last time. Home opens on it and catches up when the new answer comes: a player's own studio
// on torre.sh can need a few seconds to start. One device can hold several accounts, so each has its own place.
import i18n from 'i18next';
import { studioHost } from './studio';

/** Raise the number when something kept here changes its shape. */
const PREFIX = 'torre-last-1:';

export interface Kept<T> { data: T; at: number }

/** When this page last sent the server something. What was kept before that may be behind it. */
let changed = 0;
export const answersChanged = () => { changed = Date.now(); };

/** Null when the host does not say whose answers these are. */
function place(name: string): string | null {
  const host = studioHost();
  if (host && !host.dataset.player) return null;
  return `${PREFIX}${host?.dataset.player ?? 'here'}:${i18n.language}:${name}`;
}

export function keepAnswer(name: string, data: unknown): void {
  const key = place(name);
  if (!key) return;
  try { localStorage.setItem(key, JSON.stringify({ data, at: Date.now() })); } catch { /* full or private: the page waits instead */ }
}

export function lastAnswer<T>(name: string): Kept<T> | null {
  const key = place(name);
  if (!key) return null;
  try {
    const kept = JSON.parse(localStorage.getItem(key) ?? 'null') as Kept<T> | null;
    return kept && kept.at >= changed ? kept : null;
  } catch { return null; }
}

/** Signing out leaves nothing about the player on the device. */
export function forgetAnswers(): void {
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith(PREFIX)) localStorage.removeItem(key);
  } catch { /* nothing was kept */ }
}
