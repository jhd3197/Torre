// The weekly result is a link to the standings. All positions and public names come from the current list.
import '../styles/_week.scss';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PlayerFace } from './PlayerFace';
import { displayName, lookOf, type Standings } from './ranking/standings';
import { formatNumber } from '../lib/format';
import { useClimb, type Climb as Climbed } from '../lib/week';

export function Climb({ before, saved, compact }: { before: Standings | null; saved: boolean; compact?: boolean }) {
  const change = useClimb(before, saved);
  return change && <Ladder change={change} compact={compact} />;
}

export function Ladder({ change, compact }: { change: Climbed; compact?: boolean }) {
  const { t, i18n } = useTranslation(['story', 'profile']);
  const { rows, passed, had, points, from, to, next } = change;
  const headline = from && to && to < from ? t('climb.up', { from, to })
    : to && !from ? t('climb.entered', { to }) : to ? t('climb.same', { to }) : t('week.title');
  const more = !next ? t('climb.lead') : t('profile:leaderboard.toPlace.points', { count: next.missing, place: next.place });
  const gain = `+${formatNumber(points - had)} ${t('profile:leaderboard.unit.points')}`;
  const names = passed.map(row => displayName(row));
  const overtook = !names.length ? '' : names.length > 2
    ? t('climb.group', { name: names[0], others: names.length - 1 })
    : t('climb.passed', { names: new Intl.ListFormat(i18n.language).format(names) });
  return (
    <Link className={compact ? 'climb compact' : 'climb'} to="/leaderboard"
      aria-label={[headline, gain, overtook, more].filter(Boolean).join('. ')}>
      <span className="week-head">
        <img src="art/ui3d/victory.webp" alt="" width="36" height="36" />
        <strong>{headline}</strong>
        <em>{gain}</em>
      </span>
      {overtook && <span className="climb-pass">{overtook}</span>}
      {!compact && rows.length > 1 && (
        <span className="week-rows">
          {rows.map(({ row, place }) => (
            <span key={row.alias} className={row.me ? 'week-row mine' : 'week-row'}>
              <span className="week-number">{formatNumber(place)}</span>
              <PlayerFace className="player-face" name={displayName(row)} look={lookOf(row)} />
              <bdi>{row.me ? t('week.you') : displayName(row)}</bdi>
              <b>{formatNumber(row.points)}</b>
            </span>
          ))}
        </span>
      )}
      {(!compact || !overtook) && <span className="week-note">{more}</span>}
    </Link>
  );
}
