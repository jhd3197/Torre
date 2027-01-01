// An award as a thing in your hand: it tips after the pointer and turns over to show another metal.
// Copies of the picture stand close behind each other, which gives it a thick edge while it turns.
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { badgeImage, type AwardTier } from '../../lib/awards';
import { motionReduced } from '../../lib/settings';

const EDGE = [6, 5, 4, 3, 2, 1, 0];
const TIP = 22;

export function AwardFigure({ id, tier, fill = 1 }: {
  id: string; tier: Exclude<AwardTier, 'locked'>;
  /** How much of it is earned, from the foot up. The rest is a shape on the wall. */
  fill?: number;
}) {
  const { t } = useTranslation('awards');
  const [shown, setShown] = useState({ tier, fill });
  const body = useRef<HTMLSpanElement>(null);

  const turn = async (next: typeof shown) => {
    const element = body.current;
    if (!element?.animate || motionReduced()) { setShown(next); return; }
    try {
      await element.animate([{ transform: 'rotateY(0)' }, { transform: 'rotateY(90deg)' }], { duration: 170, easing: 'ease-in' }).finished;
      setShown(next);
      element.animate([{ transform: 'rotateY(-90deg)' }, { transform: 'rotateY(16deg)', offset: 0.65 }, { transform: 'rotateY(0)' }], { duration: 460, easing: 'ease-out' });
    } catch { /* closed while it turned */ }
  };
  useEffect(() => {
    if (tier !== shown.tier || fill !== shown.fill) void turn({ tier, fill });
    // Only a new choice turns it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tier, fill]);

  const tip = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty('--tip-y', `${((event.clientX - box.left) / box.width - 0.5) * 2 * TIP}deg`);
    event.currentTarget.style.setProperty('--tip-x', `${(0.5 - (event.clientY - box.top) / box.height) * 2 * TIP}deg`);
  };
  const rest = (event: PointerEvent<HTMLElement>) => { event.currentTarget.style.removeProperty('--tip-x'); event.currentTarget.style.removeProperty('--tip-y'); };

  return (
    <button type="button" className="award-figure" aria-label={t('turn')} onClick={() => void turn(shown)} onPointerMove={tip} onPointerLeave={rest} onPointerUp={rest}>
      <span className="award-body" ref={body} style={{ '--fill': shown.fill } as CSSProperties}>
        <span>
          {shown.fill < 1 && <img className="award-ghost" src={badgeImage(id, shown.tier)} alt="" width="256" height="256" />}
          {EDGE.map(depth => <img key={depth} src={badgeImage(id, shown.tier)} alt="" width="256" height="256" style={{ '--depth': depth } as CSSProperties} />)}
        </span>
      </span>
    </button>
  );
}
