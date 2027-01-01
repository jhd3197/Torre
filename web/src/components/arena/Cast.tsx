// One side of a match, standing on the stage: its figure, its name, and what it says.
import { useEffect, useRef, type ReactNode } from 'react';
import { motionReduced } from '../../lib/settings';
import type { Color } from '../../types';

/** What a figure does for a moment. */
export type Act = 'move' | 'slip' | 'shine' | 'balk' | 'win' | null;

const ACTS: Record<NonNullable<Act>, { frames: Keyframe[]; ms: number }> = {
  move: { ms: 320, frames: [{ transform: 'none' }, { transform: 'translateY(-7px)' }, { transform: 'none' }] },
  slip: { ms: 620, frames: [{ transform: 'none' }, { transform: 'rotate(-9deg)' }, { transform: 'rotate(7deg)' }, { transform: 'rotate(-3deg)' }, { transform: 'none' }] },
  shine: { ms: 700, frames: [{ transform: 'none' }, { transform: 'translateY(-34px) scale(1.04)' }, { transform: 'none' }, { transform: 'translateY(-10px)' }, { transform: 'none' }] },
  balk: { ms: 420, frames: [{ transform: 'none' }, { transform: 'translateX(-9px)' }, { transform: 'translateX(9px)' }, { transform: 'translateX(-5px)' }, { transform: 'none' }] },
  win: { ms: 1100, frames: [{ transform: 'none' }, { transform: 'translateY(-40px)' }, { transform: 'none' }, { transform: 'translateY(-26px)' }, { transform: 'none' }, { transform: 'translateY(-10px)' }, { transform: 'none' }] },
};

export function Cast({ side, name, figure, act = null, beat, wreath = false, children, note }: {
  side: Color;
  name: string;
  figure: string;
  act?: Act;
  /** Changes with every step of the match, so the same act can happen twice in a row. */
  beat: number;
  /** The winner wears it. */
  wreath?: boolean;
  /** What it says now, in its bubble. */
  children?: ReactNode;
  /** The line under the name: who made it, or how often it tried something impossible. */
  note?: ReactNode;
}) {
  const figureRef = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (!act || motionReduced()) return;
    const { frames, ms } = ACTS[act];
    figureRef.current?.animate?.(frames, { duration: ms, easing: 'ease-in-out' });
  }, [act, beat]);
  return (
    <div className={`cast cast-${side}`}>
      {children}
      <div className="cast-stand">
        {wreath && <img className="cast-wreath" src="art/legends/hall-wreath.webp" alt="" width="320" height="320" />}
        <img className="cast-figure" ref={figureRef} src={figure} alt="" width="360" height="480" fetchPriority="high" />
      </div>
      <div className="cast-plate">
        <strong>{name}</strong>
        {note}
      </div>
    </div>
  );
}
