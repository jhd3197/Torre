// Your place this week with the two around you. One tap opens the whole list.
import '../styles/_week.scss';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PlayerFace } from './PlayerFace';
import { displayName, lookOf } from './ranking/standings';
import { formatNumber } from '../lib/format';
import { neighbours, useWeek } from '../lib/week';

export function WeekPlace() {
  const { t, i18n } = useTranslation('story');
  const list = useWeek();
  if (!list) return null;
  const rows = neighbours(list, i18n.language);
  const me = list.rows.find(row => row.me);
  const need = me && !me.places.world?.points ? list.need.world?.points : undefined;
  return (
    <Link className="week-place" to="/leaderboard" aria-label={t('week.open')}>
      <span className="week-head">
        <img src="art/ui3d/victory.webp" alt="" width="40" height="40" />
        <strong>{t('week.title')}</strong>
      </span>
      {rows.length > 0 && (
        <span className="week-rows">
          {rows.map(({ row, place }) => (
            <span key={row.alias} className={row.me ? 'week-row mine' : 'week-row'}>
              <span className="week-number">{place ? formatNumber(place) : ''}</span>
              <PlayerFace className="player-face" name={displayName(row)} look={lookOf(row)} />
              <bdi>{row.me ? t('week.you') : displayName(row)}</bdi>
              <b>{formatNumber(row.points)}</b>
            </span>
          ))}
        </span>
      )}
      <span className="week-note">{!list.joined ? t('week.hidden')
        : need ? t('week.need', { count: need, top: list.top }) : null}</span>
    </Link>
  );
}
