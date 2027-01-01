// How a recorded match came about: who played, on what day, what a language model was told, and what happened when it
// answered with a move that does not exist.
import { useTranslation } from 'react-i18next';
import { formatNumber } from '../../lib/format';
import type { Show, ShowPlayer } from '../../lib/arenaShows';

function Player({ player, show }: { player: ShowPlayer; show: Show }) {
  const { t } = useTranslation('arena');
  if (!player.model) {
    return <li><strong>{player.version ?? player.name}</strong> {t('made.engine', { seconds: formatNumber(player.movetime) })}</li>;
  }
  return (
    <li>
      <strong>{player.name}</strong> {t('made.model', { model: player.model })}{' '}
      {player.build && `${t('made.here', { build: player.build })} `}
      {t(player.help ? 'made.helpFacts' : 'made.helpList')}{' '}
      {player.effort && `${t('made.effort', { effort: t(`setup.aiEfforts.${player.effort}`) })} `}
      {player.thinking && `${t('made.thinking', { tokens: formatNumber(player.thinking) })} `}
      {player.answers === 'free' ? t('made.free', { count: show.tries }) : t('made.listed')}
    </li>
  );
}

export function HowMade({ show }: { show: Show }) {
  const { t, i18n } = useTranslation('arena');
  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(show.date));
  return (
    <details className="made">
      <summary>{t('made.title')}</summary>
      <div className="made-sheet">
        <p>{t('made.real', { date })}</p>
        <ul>
          <Player player={show.players[0]} show={show} />
          <Player player={show.players[1]} show={show} />
        </ul>
        <p>{t('made.judge', { judge: show.judge })}</p>
        {Object.keys(show.says).length > 0 && <p>{t('made.words')}</p>}
      </div>
    </details>
  );
}
