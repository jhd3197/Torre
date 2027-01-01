// The rounds that give XP today: what the next one gives, and a mark for each that turns bright once it is yours.
import { useTranslation } from 'react-i18next';
import type { GamesRecord } from '../../lib/minigames/record';
import { isHosted } from '../../lib/studio';
import { XpMark } from '../XpMark';

export function Coins({ rounds, earned, size = 28, tipBelow = false }: {
  rounds: GamesRecord['rounds'];
  /** What the round that just ended gave. Nothing is said about it while the server still counts. */
  earned?: number;
  size?: number;
  /** Where something above the coins has to stay in sight. */
  tipBelow?: boolean;
}) {
  const { t } = useTranslation('minigames');
  const { paid, limit, xp } = rounds;
  const full = paid >= limit;
  const tip = [full ? t('xp.full', { xp: xp * limit }) : t('xp.tip', { xp, count: limit }), isHosted() ? t('xp.week') : ''].join(' ').trim();
  const words = earned === 0 && !full ? t('xp.none') : full && !earned ? t('xp.done', { xp: xp * limit }) : t('xp.earned', { xp });
  return (
    <span className="game-coins" tabIndex={0} role="img" aria-label={`${words}. ${t('xp.paid', { count: paid, limit })} ${tip}`} data-tip={tip} data-tip-side={tipBelow ? 'below' : undefined}>
      <b>{words}</b>
      {Array.from({ length: limit }, (_, i) => (
        <span key={i} data-paid={i < paid || undefined} data-fresh={(earned && i === paid - 1) || undefined}><XpMark size={size} /></span>
      ))}
    </span>
  );
}
