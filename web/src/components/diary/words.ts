// What the diary writes about a game: the day, how it went, and what decided it (turning_point.py).
import type { TFunction } from 'i18next';
import i18n from '../../i18n';
import { gameDate } from '../../lib/gameDay';
import type { GameSummary } from '../../types';

type T = TFunction<'games'>;
const DAY = 86_400_000;

/** "Today", "Yesterday", or "Sunday, December 28". */
export function dayTitle(value: string | null | undefined, now = new Date()): string {
  const day = gameDate(value), lang = i18n.language || 'en';
  if (!day) return i18n.t('common:date.undated');
  const ago = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - day.getTime()) / DAY);
  const words = ago === 0 || ago === 1 ? new Intl.RelativeTimeFormat(lang, { numeric: 'auto' }).format(-ago, 'day')
    : day.toLocaleDateString(lang, { weekday: 'long', day: 'numeric', month: 'long', ...(day.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) });
  return words[0].toLocaleUpperCase(lang) + words.slice(1);
}

/** One sentence: the move that decided the game, or how it ended when nobody has looked at it yet. */
export function decided({ diary, user_result: result }: GameSummary, t: T): string | null {
  if (!diary) return null;
  const { turn, end, moves } = diary;
  if (turn) {
    const { by, move, number, cost } = turn, piece = cost && 'nbrq'.includes(cost) ? t(`train:piece.${cost}`) : null;
    return cost === 'mate' ? t(`diary.${by}.mate`, { move, number }) : piece ? t(`diary.${by}.lost`, { move, number, piece }) : t(`diary.${by}.decided`, { move, number });
  }
  if (!moves) return null;
  return t(`diary.end.${end === 'resigned' ? result === 1 ? 'them' : 'you' : end ?? 'over'}`, { number: moves });
}
