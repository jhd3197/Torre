import { START_FEN } from './format';
import { resumablePlay, savePlay, type PlaySave } from './storage';

type BotEvent = 'started' | 'suggested' | 'first_move' | 'first_reply' | 'hint' | 'undo' |
  'finished' | 'saved' | 'replaced' | 'rematch' | 'too_easy' | 'just_right' | 'too_hard';

declare global {
  interface Window {
    torreBotCounts?: boolean;
    torreMeasure?: (event: BotEvent, level: string, value: number) => void;
  }
}

/** The host enables counts for consenting players only. Recheck privacy signals at each action. */
export function canMeasureBot(): boolean {
  if (typeof window === 'undefined' || window.torreBotCounts !== true || typeof window.torreMeasure !== 'function') return false;
  const browser = window.navigator as Navigator & { globalPrivacyControl?: boolean; msDoNotTrack?: string };
  const dnt = [browser.doNotTrack, browser.msDoNotTrack, (window as Window & { doNotTrack?: string }).doNotTrack];
  return !browser.globalPrivacyControl && !dnt.some(value => value === '1' || value === 'yes');
}

function level(game: PlaySave) {
  if (game.practice || game.initialFen !== START_FEN) return 'bot-practice';
  if (game.coached || game.botId === 'coach-rooky') return 'bot-coach';
  const elo = game.elo;
  if (!elo || elo < 0 || !Number.isFinite(elo) || game.phaseElo) return 'bot-other';
  return elo < 500 ? 'bot-under500' : elo < 850 ? 'bot-500-849' : elo < 1200 ? 'bot-850-1199' : 'bot-1200plus';
}

// One active save per browser. Deduplicate the coach's hint ladder and threat button
// across in-app resumes. A full reload forgets this flag instead of storing help use.
let askedForHelp = false;

/** Only a fixed event and strength band cross the bridge. No player, game, position or timing data. */
export function measureBot(event: BotEvent, game: PlaySave) {
  if (!canMeasureBot()) return;
  if (event === 'hint') {
    if (askedForHelp) return;
    askedForHelp = true;
  }
  try { window.torreMeasure?.(event, level(game), 0); } catch { /* A host error must never interrupt play. */ }
}

/** A new game replaces this browser's single save. Navigating away leaves the old one resumable. */
export function startPlay(game: PlaySave, source?: 'suggested' | 'rematch') {
  const previous = canMeasureBot() ? resumablePlay() : null;
  if (!savePlay(game)) return;
  askedForHelp = false;
  if (previous) measureBot('replaced', previous);
  measureBot('started', game);
  if (source) measureBot(source, game);
}
