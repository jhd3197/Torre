// An award on its shelf: whole once earned, before that a shape that fills up from its foot. It opens the award.
import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import '../../styles/_awards.scss';
import { badgeImage, badgeSink, progress, TIER_NAMES, type Award } from '../../lib/awards';
import { formatNumber } from '../../lib/format';

/** "9 / 10", or the number alone once there is nothing more to earn. */
export const awardCount = (award: Award) =>
  award.next === null ? formatNumber(award.count) : `${formatNumber(award.count)} / ${formatNumber(award.next)}`;

export function AwardPicture({ award }: { award: Award }) {
  const art = badgeImage(award.id, award.tier);
  return (
    <span className="award-picture" style={{ '--fill': award.level ? 1 : progress(award), '--sink': badgeSink(award.id) } as CSSProperties}>
      {award.level === 0 && <img className="award-ghost" src={art} alt="" width="256" height="256" />}
      <img src={art} alt="" width="256" height="256" />
    </span>
  );
}

/** `opened`: the page it stands on is the one that going back returns to. */
export function Standing({ award, opened = true }: { award: Award; opened?: boolean }) {
  const { t } = useTranslation('awards');
  return (
    <Link className="award" to={`/awards/${award.id}`} state={{ opened }} data-tier={award.tier} data-tip={`${awardCount(award)} ${award.unit}`}
      aria-label={t('standing', { title: award.title, tier: TIER_NAMES[award.tier], value: awardCount(award), unit: award.unit })}>
      <AwardPicture award={award} />
      <strong>{award.title}</strong>
    </Link>
  );
}
