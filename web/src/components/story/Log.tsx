// Beside the Story map: how far you are in one bar, what you have earned as pictures with a number, the days
// of this week, and your place in this week's list. The words show on hover, on tap and to screen readers.
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { DailyGoal, streakWeek, WEEK } from './Streak';
import type { Profile, Streak } from '../../types';
import { formatNumber } from '../../lib/format';
import { Glyph } from '../Glyph';
import { Star } from '../Reward';
import { WeekPlace } from '../WeekPlace';
import { Tally, XpMark } from '../XpMark';
import chapterBook from '../../assets/chapter-book.webp';
import streakFlame from '../../assets/streak-flame.webp';

export interface StoryTotals { lessonsDone: number; lessons: number; stars: number; chaptersDone: number; chapters: number }

function StoryProgress({ profile, totals }: { profile: Profile | null; totals: StoryTotals }) {
  const { t } = useTranslation('story');
  const { lessonsDone, lessons, stars, chaptersDone, chapters } = totals;
  const told = t('sidebar.lessons', { done: lessonsDone, total: lessons });
  const xp = profile?.xp ?? 0;
  return (
    <div className="log-progress">
      <div className="log-bar" role="img" aria-label={told} data-tip={told}>
        <i style={{ width: `${lessons ? (lessonsDone / lessons) * 100 : 0}%` }} />
        <span>{lessonsDone} / {lessons}</span>
      </div>
      <div className="log-tallies">
        <Tally icon={<XpMark size={26} />} label={t('sidebar.xp', { count: xp, xp: formatNumber(xp) })}>{formatNumber(xp)}</Tally>
        <Tally icon={<Star size={26} />} label={t('sidebar.starCount', { count: stars })}>{stars}</Tally>
        <Tally icon={<img src={chapterBook} alt="" width="30" height="26" />}
          label={t('sidebar.chapterCount', { done: chaptersDone, total: chapters })}>{chaptersDone}/{chapters}</Tally>
      </div>
    </div>
  );
}

function StreakWeek({ streak }: { streak: Streak }) {
  const { t } = useTranslation('story');
  const says = streak.count > 0 ? t('sidebar.streak', { count: streak.count }) : t('sidebar.startStreak');
  return (
    <div className="log-streak">
      <div className="log-streak-head" data-tip={streak.doneToday ? t('sidebar.doneToday') : t('sidebar.meetGoal')}>
        <img src={streakFlame} className={streak.doneToday ? 'lit' : undefined} alt="" width="34" height="34" />
        <strong>{says}</strong>
      </div>
      <ol className="log-week">
        {streakWeek(streak).map((on, i) => (
          <li key={WEEK[i]} className={on ? 'on' : undefined}><span aria-hidden="true">{on && <Glyph name="check" />}</span>{t(`sidebar.days.${WEEK[i]}`)}</li>
        ))}
      </ol>
      <DailyGoal streak={streak} />
    </div>
  );
}

/** `check` is there for whoever may still skip lessons they know. */
export function StoryLog({ profile, totals, check }: { profile: Profile | null; totals: StoryTotals; check: boolean }) {
  const { t } = useTranslation('story');
  const placed = profile?.placement;
  return (
    <aside className="story-side" aria-label={t('sidebar.label')}>
      <StoryProgress profile={profile} totals={totals} />
      <div className="story-log">
        <WeekPlace />
        {profile?.streak && <StreakWeek streak={profile.streak} />}
        {check && (
          <Link className="log-check" to="/story/placement"
            data-tip={placed ? t('check.level', { level: t(`check.${placed.band}`), ...placed }) : t('check.intro')}>
            <img src="art/mascot/small/magnify.webp" width="44" height="44" alt="" />
            <span>{t('check.start')}</span>
          </Link>
        )}
        <Link className="log-library" to="/lessons">{t('page.library')}</Link>
      </div>
    </aside>
  );
}
