// The day of a saved game in words. A game keeps its date as "2026.12.28", or a dash of question marks when unknown.
import i18n from '../i18n';

/** The day itself, or null when the game does not say. */
export function gameDate(value: string | null | undefined): Date | null {
  const [year, month, day] = (value ?? '').split(/[.\-/]/).map(Number);
  return year > 1970 && month >= 1 && month <= 12 && day >= 1 && day <= 31 ? new Date(year, month - 1, day) : null;
}

/** "Dec 28", with the year when it is not this one. */
export function dayWords(value: string | null | undefined, now = new Date()): string {
  const day = gameDate(value);
  if (!day) return i18n.t('common:date.undated');
  return day.toLocaleDateString(i18n.language || 'en', { day: 'numeric', month: 'short', ...(day.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) });
}
