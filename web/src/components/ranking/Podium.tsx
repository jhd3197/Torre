// The first three of a ranking, on three stone drums, and whoever leads cheers. Where players have no person of their
// own the leader is the king of the chess set they play with, the second its queen and the third its rook.
import { useTranslation } from 'react-i18next';
import { figureSrc } from '../../lib/pieces';
import { formatNumber } from '../../lib/format';
import { CountryFlag, useCountryNames } from '../CountryFlag';
import { DevBadge } from '../DevBadge';
import { PlayerFigure } from '../PlayerFace';
import { FollowButton } from './FollowButton';
import { displayName, lookOf, type Metric, type Ranked } from './standings';

const FIGURES = ['king', 'queen', 'rook'] as const;
const LETTERS = { king: 'K', queen: 'Q', rook: 'R' };

export function Podium({ ranked, metric, busy, onFollow }: {
  /** Up to three players, best first. */
  ranked: Ranked[]; metric: Metric; busy: boolean; onFollow?: (player: Ranked['row']) => void;
}) {
  const { t } = useTranslation('profile', { keyPrefix: 'leaderboard' });
  const names = useCountryNames();
  // Learning totals are opt-in. Empty plinths there can look like missing scores.
  const learning = metric === 'puzzles' || metric === 'stars';
  return (
    <ol className="podium" aria-label={t('podium')} data-shared={learning ? ranked.length : undefined}>
      {FIGURES.map((_, spot) => {
        const { row, place = spot + 1 } = ranked[spot] ?? {};
        if (learning && !row) return null;
        const figure = FIGURES[Math.min(place, 3) - 1];
        return (
          <li key={spot} data-place={place} className={row?.me ? 'mine' : undefined}>
            {place === 1 && <img className="podium-wreath" src="art/legends/hall-wreath.webp" alt="" width="320" height="320" />}
            {row && <PlayerFigure key={row.alias + metric} className="podium-figure" look={lookOf(row)} mood={place === 1 ? 'yes' : undefined}>
              <img className="podium-figure" src={row.pieces ? `${row.pieces}w${LETTERS[figure]}.webp` : figureSrc('white', figure)}
                alt="" width="220" height="220" data-house={row.pieces ? undefined : figure} />
            </PlayerFigure>}
            <span className="podium-drum">
              <img src="art/legends/hall-pedestal.webp" alt="" width="320" height="320" />
              <b>{formatNumber(place)}</b>
            </span>
            {row ? (
              <span className="podium-name">
                <strong><bdi>{row.me ? t('you') : displayName(row)}</bdi>{row.dev && <DevBadge />}</strong>
                <span className="podium-score">
                  <CountryFlag code={row.country} label={row.country ? names.get(row.country) : undefined} width={24} />
                  <span>{formatNumber(row[metric])}<span className="sr-only"> {t(`unit.${metric}`)}</span></span>
                  {!row.me && onFollow && <FollowButton player={row} busy={busy} onFollow={onFollow} />}</span>
              </span>
            ) : <span className="podium-name" />}
          </li>
        );
      })}
    </ol>
  );
}
