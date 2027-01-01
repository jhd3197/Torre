// The end of a row: how it went, how much of your games is fixed by now, and what comes next.
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Confetti } from '../Confetti';
import { Mascot } from '../Reward';
import { Ground } from '../weakness/Ground';
import { Tally, XpMark } from '../XpMark';
import type { DrillDeck } from '../../types';
import { isFixed, type Run } from './row';
import { RowLine } from './RowLine';

/** `fresh`: the row was finished just now, not on an earlier visit. */
export function RowEnd({ deck, run, fresh, onMore }: { deck: DrillDeck; run: Run; fresh: boolean; onMore: () => Promise<void> }) {
  const { t } = useTranslation('train');
  const [busy, setBusy] = useState(false);
  const actions = useRef<HTMLDivElement>(null);
  useEffect(() => { if (fresh) actions.current?.querySelector<HTMLElement>('a, button')?.focus({ preventScroll: true }); }, [fresh]);
  const count = deck.row.length, fixed = deck.row.filter(place => isFixed(place.status)).length;
  const kinds = !!run.skill;
  const more = (primary: boolean) => deck.more > 0 && (
    <button type="button" className={`button${primary ? ' primary' : ''}`} disabled={busy}
      onClick={() => { setBusy(true); void onMore().finally(() => setBusy(false)); }}>{t('end.more', { count: deck.more })}</button>
  );
  return (
    <Ground className="is-finish">
      {fresh && fixed === count && <Confetti />}
      <h2>{fixed === count ? t('end.all', { count }) : t('end.some', { fixed, count })}</h2>
      {deck.total > 0 && !run.only && (
        <div className="finish-sum">
          <span className="finish-bar" aria-hidden="true"><i style={{ width: `${Math.round(100 * Math.min(1, deck.solved / deck.total))}%` }} /></span>
          <p>{t(kinds ? 'end.kind' : 'end.sum', { solved: deck.solved, total: deck.total })}</p>
        </div>
      )}
      {deck.xp > 0 && <Tally icon={<XpMark size={26} />} label={`${deck.xp} XP`}>+{deck.xp}</Tally>}
      {/* Rooky stands behind everyone of this row. */}
      <div className="finish-team">
        <Mascot pose={fixed === count ? 'trophy' : fixed ? 'cheer' : 'hug'} size={200} />
        <RowLine row={deck.row} />
      </div>
      <div className="ground-actions" ref={actions}>
        {/* A weakness is one step on the Coach page, so its row leads back there. */}
        {kinds ? <><Link className="button primary" to="/coach">{t('end.coach')}</Link>{more(false)}</>
          : <>{more(true) || <Link className="button primary" to="/play/bots">{t('end.play')}</Link>}<Link className="button" to="/coach">{t('end.coach')}</Link></>}
      </div>
    </Ground>
  );
}
