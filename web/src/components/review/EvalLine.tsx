// How the game went, from your side: the line, the coins of the key moves on it, and a slider through the game.
import { useLayoutEffect, useRef } from 'react';
import { gradeIcon } from '../../lib/grades';
import { graphY } from '../../lib/reviewWalk';
import { motionReduced } from '../../lib/settings';
import type { Grade } from '../../types';

const W = 100, H = 40;

export interface EvalLineProps {
  /** Your side's view of each position; null where nobody has looked yet. */
  values: (number | null)[];
  /** How far the line is drawn. */
  reach: number;
  ply: number;
  coins: { ply: number; grade: Grade }[];
  current: number | null;
  /** Where the newest coin lifts off. */
  from: DOMRect | null;
  label: string; valueText: string; disabled: boolean;
  onSlide: (ply: number) => void; onRest: (ply: number) => void;
}

export function EvalLine({ values, reach, ply, coins, current, from, label, valueText, disabled, onSlide, onRest }: EvalLineProps) {
  const last = values.length - 1, x = (i: number) => i / last * W;
  const unknown = values.findIndex(value => value == null), end = Math.min(reach, unknown < 0 ? last : unknown - 1);
  const known = values.slice(0, Math.max(0, end) + 1) as number[];
  const path = (keep: (value: number) => number) => known.map((value, i) => `${x(i).toFixed(2)} ${graphY(keep(value), H).toFixed(2)}`).join('L');
  const area = (keep: (value: number) => number) => `M0 ${H / 2}L${path(keep)}L${x(Math.max(0, end)).toFixed(2)} ${H / 2}z`;
  return (
    <div className="r-graph">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        {known.length > 1 && <>
          <path className="up" d={area(value => Math.max(0, value))} />
          <path className="down" d={area(value => Math.min(0, value))} />
          <path className="line" d={'M' + path(value => value)} />
        </>}
        <path className="even" d={`M0 ${H / 2}H${W}`} />
      </svg>
      <i className="r-here" style={{ left: x(ply) + '%' }} />
      {coins.map(coin => <Coin key={coin.ply} grade={coin.grade} now={coin.ply === current} from={from}
        left={Math.max(4, Math.min(96, x(coin.ply)))} top={graphY(values[coin.ply] ?? 0, H) / H * 100} />)}
      <input type="range" min={0} max={last} step={1} value={ply} disabled={disabled} aria-label={label} aria-valuetext={valueText}
        onChange={e => onSlide(Number(e.target.value))}
        onPointerUp={e => onRest(Number(e.currentTarget.value))} onKeyUp={e => onRest(Number(e.currentTarget.value))} />
    </div>
  );
}

function Coin({ grade, now, from, left, top }: { grade: Grade; now: boolean; from: DOMRect | null; left: number; top: number }) {
  const ref = useRef<HTMLImageElement>(null), start = useRef(from);
  useLayoutEffect(() => {
    const at = start.current, coin = ref.current;
    if (!at || !coin?.animate || motionReduced()) return;
    const to = coin.getBoundingClientRect();
    const dx = at.x + at.width / 2 - to.x - to.width / 2, dy = at.y + at.height / 2 - to.y - to.height / 2;
    coin.animate([{ transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1.5)` }, { transform: 'translate(-50%, -50%) scale(1)' }],
      { duration: 420, easing: 'cubic-bezier(.4, 0, .3, 1)' });
  }, []);
  return <img ref={ref} className={now ? 'r-spot now' : 'r-spot'} src={gradeIcon(grade)} alt="" width="26" height="26" style={{ left: left + '%', top: top + '%' }} />;
}
