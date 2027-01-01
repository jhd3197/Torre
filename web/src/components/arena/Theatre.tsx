// The room around a match: curtains, the wooden stage and the people in the front row, who jump when something happens.
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { assetUrl } from '../../lib/base';
import { motionReduced } from '../../lib/settings';

const GUESTS = 4;
const CLOTH = { '--cloth': `url(${assetUrl('art/arena/cloth.webp')})`, '--swags': `url(${assetUrl('art/arena/valance.webp')})` } as CSSProperties;

export function Theatre({ closed, stir = null, children, front }: {
  /** The curtain is in front of the stage: the title stands on it. */
  closed: 'shut' | 'opening' | null;
  /** Changes when the front row should jump. */
  stir?: string | number | null;
  /** What stands on the stage. */
  children?: ReactNode;
  /** What stands in front of it: the commentator and the controls. */
  front: ReactNode;
}) {
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (stir === null || motionReduced()) return;
    // The gap below a jumping guest stays behind the seat.
    row.current?.querySelectorAll('.guest').forEach((guest, i) => guest.animate?.(
      [{ top: '0px' }, { top: `-${14 + (i * 5) % 12}px` }, { top: '0px' }, { top: `-${5 + (i * 3) % 5}px` }, { top: '0px' }],
      { duration: 620, delay: (i * 83) % 230, easing: 'ease-out' }));
  }, [stir]);
  return (
    <>
      <div className="stage" style={CLOTH}>
        <div className="stage-room" aria-hidden="true"><i className="stage-light" /></div>
        {children}
        <div className="stage-curtains" data-curtain={closed ?? 'open'} aria-hidden="true"><i /><i /></div>
        <div className="stage-frame" aria-hidden="true">
          <img src="art/arena/drape.webp" alt="" width="215" height="805" />
          <img src="art/arena/drape.webp" alt="" width="215" height="805" />
        </div>
      </div>
      <div className="stage-front">{front}</div>
      <div className="front-row" ref={row} aria-hidden="true">
        {Array.from({ length: GUESTS }, (_, i) => (
          <span key={i}>
            <img className="guest" src="art/arena/guest.webp" alt="" width="142" height="150" />
            <img src="art/arena/seat.webp" alt="" width="170" height="79" />
          </span>
        ))}
      </div>
    </>
  );
}
