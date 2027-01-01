// Two players face to face on the stage, with something between them: before a match of your own, and after it.
import type { ReactNode } from 'react';
import { figureSrc } from '../../lib/pieces';

export interface DuelSide {
  name: string;
  figure?: string;
  /** How strong it plays, or what it is. */
  detail?: string;
  /** The impossible moves an AI model tried, in words. */
  tried?: string;
  winner?: boolean;
  /** The side the next choice is for. */
  picked?: boolean;
  onPick?: () => void;
}

const COLORS = ['white', 'black'] as const;

export function Duel({ sides, children }: { sides: [DuelSide, DuelSide]; children: ReactNode }) {
  return (
    <div className="duel">
      <div className="duel-middle">{children}</div>
      {sides.map(({ name, figure, detail, tried, winner, picked, onPick }, index) => {
        const color = COLORS[index];
        const inside = (
          <>
            <span className="cast-stand">
              {winner && <img className="cast-wreath" src="art/legends/hall-wreath.webp" alt="" width="320" height="320" />}
              <img className={`cast-figure${figure ? '' : ' nobody'}`} key={figure ?? 'nobody'} src={figure ?? figureSrc(color, 'knight')} alt="" width="360" height="480" />
            </span>
            <span className="cast-plate"><strong>{name}</strong>{detail && <span>{detail}</span>}{tried && <span className="cast-tries">{tried}</span>}</span>
          </>
        );
        return onPick
          ? <button key={color} type="button" className={`duel-side cast-${color}`} aria-pressed={picked} onClick={onPick}>{inside}</button>
          : <div key={color} className={`duel-side cast-${color}`}>{inside}</div>;
      })}
    </div>
  );
}
