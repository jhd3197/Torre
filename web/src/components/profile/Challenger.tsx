// Beside the last games stands the opponent met most and asks for another one. Before there is one, somebody about as
// strong as the player asks for a game.
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { opponentPath, useNextOpponent } from '../../hooks/useNextOpponent';
import { shortName } from '../../lib/botName';
import { formatNumber } from '../../lib/format';
import type { Rival } from '../../lib/gameLibrary';
import { rematchPath } from '../../lib/rematch';
import { botGamesPath } from '../../lib/routes';
import { opponentBot } from '../OpponentFace';
import { ProfileOpponent } from './ProfileOpponent';

export function Challenger({ rival, played }: { rival?: Rival | null; played: boolean }) {
  return rival ? <Favourite rival={rival} /> : <Stranger played={played} />;
}

function Asking({ bot, name, says, children }: { bot?: string; name: string; says: string; children: ReactNode }) {
  return (
    <section className="profile-rival">
      <div>
        <p className="profile-bubble">{says}</p>
        {children}
      </div>
      <ProfileOpponent bot={bot} name={name} />
    </section>
  );
}

function Favourite({ rival: { opponent, bot_id, counts } }: { rival: Rival }) {
  const { t } = useTranslation('profile');
  const bot = opponentBot({ bot: bot_id, name: opponent });
  const again = rematchPath(bot?.id);
  const met = { times: formatNumber(counts.win + counts.draw + counts.loss), won: formatNumber(counts.win), name: opponent };
  return (
    <Asking bot={bot?.id} name={opponent} says={bot ? t(counts.win ? 'rival.said' : 'rival.saidNone', met) : t('rival.person', met)}>
      {bot && again ? <Link className="button primary" to={again} state={{ setup: true, suggestedBot: bot.id }}>{t('leaderboard.play', { name: shortName(bot) })}</Link>
        : <Link className="button" to={bot_id ? botGamesPath(bot_id) : `/games?q=${encodeURIComponent(opponent)}`}>{t('rival.games')}</Link>}
    </Asking>
  );
}

function Stranger({ played }: { played: boolean }) {
  const { t } = useTranslation('profile');
  const pick = useNextOpponent();
  if (!pick) return null;
  const { bot } = pick;
  return (
    <Asking bot={bot.id} name={bot.name} says={t(played ? 'rival.next' : 'empty.said')}>
      <Link className="button primary" to={opponentPath(pick)} state={{ setup: true, suggestedBot: bot.id }}>{t('leaderboard.play', { name: shortName(bot) })}</Link>
      {!played && <Link className="profile-import" to="/import">{t('empty.import')}</Link>}
    </Asking>
  );
}
