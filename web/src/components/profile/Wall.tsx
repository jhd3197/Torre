// The wall at the foot: the strongest opponent beaten, in a wreath, and a shelf with the awards to be proud of. The
// highest metals come first, then the one that needs the least; the last place opens the whole wall. Crests hang below.
// When the awards do not come (null) and nothing else hangs here, there is no wall (_profile.scss).
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { nearest, type Award } from '../../lib/awards';
import { formatNumber } from '../../lib/format';
import { gamePath } from '../../lib/routes';
import type { GameSummary } from '../../types';
import { Standing } from '../awards/Standing';
import { ProfileOpponent } from './ProfileOpponent';

const PROUD = 5;
const LEAST = 4;

export function Wall({ awards, best, children }: { awards?: Award[] | null; best?: GameSummary | null; children: ReactNode }) {
  const { t } = useTranslation('profile');
  const earned = (awards ?? []).filter(award => award.level > 0).sort((a, b) => b.level - a.level);
  const proud = earned.slice(0, PROUD);
  const shown = [...proud, ...nearest(awards ?? [], Math.max(1, LEAST - proud.length)).filter(award => !proud.includes(award))];
  return (
    <section className="profile-wall" aria-label={t('awards.title')} aria-busy={awards === undefined} data-bare={(awards === null && !best) || undefined}>
      <div>
        {best && <BestWin game={best} />}
        <div className="award-shelf">
          <ul>
            {shown.map(award => <li key={award.id}><Standing award={award} opened={false} /></li>)}
            {awards && (
              <li>
                <Link className="award" to="/awards" data-tip={t('awards.all')} aria-label={`${t('awards.all')}, ${t('awards.earned', { earned: earned.length, total: awards.length })}`}>
                  <span className="award-picture profile-all"><img src="art/nav/awards.webp" alt="" width="256" height="256" /></span>
                  <strong>{earned.length} / {awards.length}</strong>
                </Link>
              </li>
            )}
          </ul>
        </div>
      </div>
      <div className="profile-more">{children}</div>
    </section>
  );
}

function BestWin({ game }: { game: GameSummary }) {
  const { t } = useTranslation('profile');
  const opponent = game.opponent ?? '?';
  return (
    <Link className="profile-best" to={gamePath(game.id)} data-tip={t('best.game')}>
      <span className="profile-wreath">
        <ProfileOpponent bot={game.bot_id} name={opponent} />
        <img src="art/profile/wreath.webp" alt="" width="320" height="320" />
      </span>
      <span>
        <small>{t('best.title')}</small>
        <strong>{opponent}</strong>
        <b>{formatNumber(Number(game.opp_rating))}</b>
      </span>
    </Link>
  );
}
