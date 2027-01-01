// My progress: your best mix and the games you have the most stars in, on the shelf that the site keeps for them.
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { GAMES } from '../../lib/minigames';
import { nextLevel, useRecord } from '../../lib/minigames/record';
import { LEVELS } from '../../lib/minigames/types';
import { Star } from '../Reward';

/** The shelf has ten places, and the mix takes the first. */
const PLACES = 9;

export function Records() {
  const { t } = useTranslation('minigames');
  const { record } = useRecord();
  // Games with the same number of stars: the ones with a friend first.
  const games = GAMES.map(game => ({ game, stars: (record.games[game.id] ?? []).reduce((all, one) => all + one, 0) }))
    .sort((a, b) => b.stars - a.stars || Number(!!b.game.host) - Number(!!a.game.host)).slice(0, PLACES);
  return (
    <>
      <Link to="/minigames/mix">
        <img src="art/mascot/small/alarm.webp" alt="" width="92" height="92" loading="lazy" />
        {t('mix')}
        {record.best > 0 && <strong>{t('end.best', { count: record.best })}</strong>}
      </Link>
      {games.map(({ game, stars }) => (
        <Link key={game.id} to={`/minigames/${game.id}`}>
          <img src={game.friend} alt="" width="92" height="92" loading="lazy" />
          {t(`games.${game.id}.name`)}
          {stars > 0 && <strong><Star size={18} />{stars}</strong>}
          <small>{t('level', { level: nextLevel(record.games[game.id], LEVELS) })}</small>
        </Link>
      ))}
    </>
  );
}
