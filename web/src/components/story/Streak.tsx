// Streak UI: the flame chip for the focus-mode header and the daily-goal ring
// for the story map. Both read the same `streak` field of GET /api/profile.
import { useTranslation } from 'react-i18next';
import type { Streak } from '../../types';
import streakFlame from '../../assets/streak-flame.webp';
import { Glyph } from '../Glyph';

export const WEEK = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;

/** Which days of this week (Mon..Sun) the streak covers, counting back from today. */
export function streakWeek(streak: Streak, today = new Date()): boolean[] {
  const todayIndex = (today.getDay() + 6) % 7;
  const end = streak.doneToday ? todayIndex : todayIndex - 1;
  const start = end - streak.count + 1;
  return WEEK.map((_, i) => i >= start && i <= end);
}

/** The clay flame of the streak. Until the day is done it is grey (.flame in _shared-parts.scss). */
export function FlameIcon({ lit = true, size = 12 }: { lit?: boolean; size?: number }) {
  return <img className={`flame${lit ? ' lit' : ''}`} src={streakFlame} alt="" width={size} height={size} />;
}

/** Focus-mode header chip: the streak count beside a flame that stays unlit
 *  until today's goal is met. */
export function StreakChip({ streak }: { streak: Streak }) {
  const { t } = useTranslation('story');
  return (
    <span className={`streak-chip${streak.doneToday ? ' lit' : ''}`}
      title={[t('streak.chipTitle', { count: streak.count, xp: streak.xpToday, goal: streak.goal }),
        streak.freezes ? t('streak.freezes', { count: streak.freezes }) : ''].filter(Boolean).join(' ')}>
      <FlameIcon lit={streak.doneToday} />{streak.count}
      {!!streak.freezes && <span className="streak-freezes" aria-label={t('streak.freezes', { count: streak.freezes })}><Glyph name="freeze" />{streak.freezes}</span>}
    </span>
  );
}

/** Story-map header element: a small ring filling toward today's XP goal. */
export function DailyGoal({ streak }: { streak: Streak }) {
  const { t } = useTranslation('story');
  const ratio = streak.goal > 0 ? Math.min(1, streak.xpToday / streak.goal) : 0;
  const radius = 9;
  const circumference = 2 * Math.PI * radius;
  return (
    <span className={`daily-goal${streak.doneToday ? ' done' : ''}`}
      title={t('streak.goalTitle', { xp: streak.xpToday, goal: streak.goal })}>
      <svg className="daily-goal-ring" width="24" height="24" viewBox="0 0 24 24"
        role="img" aria-label={t('streak.goalLabel', { xp: streak.xpToday, goal: streak.goal })}>
        <circle className="daily-goal-track" cx="12" cy="12" r={radius} />
        <circle className="daily-goal-fill" cx="12" cy="12" r={radius}
          strokeDasharray={circumference} strokeDashoffset={circumference * (1 - ratio)} />
        {streak.doneToday && <path className="daily-goal-check" d="M8.6 12.3l2.3 2.3 4.5-4.6" />}
      </svg>
      <span>{t('streak.goal', { xp: streak.xpToday, goal: streak.goal })}</span>
    </span>
  );
}
