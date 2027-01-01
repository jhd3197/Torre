// Level, points, streak and ratings of the profile: small pictures with their numbers, the words on hover or tap.
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { PAGE_ART } from '../../lib/art';
import { formatNumber } from '../../lib/format';
import type { GameSummary, Profile, PuzzleCatalog } from '../../types';
import { FlameIcon } from '../story/Streak';
import { Tally, XpMark } from '../XpMark';

export function Level({ profile }: { profile: Profile | null }) {
  const { t } = useTranslation('profile');
  if (!profile) return <p className="profile-level" aria-busy="true"><span className="sr-only">{t('loading')}</span></p>;
  const next = t('toNext', { xp: profile.xpIntoLevel, goal: profile.xpForLevel, level: profile.level + 1 });
  return (
    <div className="profile-level">
      <strong>{t('level', { level: profile.level })}</strong>
      <span className="profile-bar" role="progressbar" aria-label={t('progressLabel')} aria-valuemin={0} aria-valuemax={profile.xpForLevel}
        aria-valuenow={profile.xpIntoLevel} aria-valuetext={next} data-tip={next}>
        <i style={{ width: `${profile.xpForLevel > 0 ? Math.min(100, 100 * profile.xpIntoLevel / profile.xpForLevel) : 0}%` }} />
      </span>
      <Tally icon={<XpMark size={24} />} label={t('xp', { xp: formatNumber(profile.xp) })}>{formatNumber(profile.xp)}</Tally>
    </div>
  );
}

const change = (delta: number) => `${delta > 0 ? '+' : '−'}${formatNumber(Math.abs(delta))}`;
const DAYS = 30 * 86_400_000;
const gameTime = (date?: string) => (date ? Date.parse(date.replaceAll('.', '-')) : NaN);

/** The rating after the newest rated game, and how far it moved in 30 days. */
function playRating(rated: GameSummary[]) {
  if (!rated.length) return null;
  const [latest] = rated, value = Number(latest.user_rating), played = gameTime(latest.date);
  const before = rated.find(game => gameTime(game.date) < played - DAYS);
  return { value, moved: before && Date.now() - played <= DAYS ? value - Number(before.user_rating) : 0 };
}

export function Numbers({ profile, rated, puzzles }: { profile: Profile | null; rated: GameSummary[]; puzzles: PuzzleCatalog | null }) {
  const { t } = useTranslation('profile');
  const days = profile?.streak.count ?? 0, play = playRating(rated);
  const ratings = [
    ...(play ? [{ key: 'play' as const, to: '/coach/progress', art: PAGE_ART.Games, value: play.value, moved: play.moved }] : []),
    ...(puzzles && puzzles.rated > 0 ? [{ key: 'puzzles' as const, to: '/puzzles', art: PAGE_ART.Puzzles, value: puzzles.rating, moved: puzzles.trend.length > 1 ? puzzles.rating - puzzles.trend[0] : 0 }] : []),
  ];
  if (!days && !ratings.length) return null;
  return (
    <div className="profile-numbers">
      {days > 0 && <Tally icon={<FlameIcon size={42} />} label={t('streak', { count: days })}>{formatNumber(days)}</Tally>}
      {ratings.map(({ key, to, art, value, moved }) => (
        <Link key={key} to={to}>
          <Tally icon={<img src={art} alt="" width="50" height="50" />} label={t(moved ? `rating.${key}Moved` : `rating.${key}`, { value: formatNumber(value), change: change(moved) })}>
            {formatNumber(value)}{moved !== 0 && <small data-up={moved > 0 || undefined}>{change(moved)}</small>}
          </Tally>
        </Link>
      ))}
    </div>
  );
}
