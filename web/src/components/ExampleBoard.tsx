import { useTranslation } from 'react-i18next';
import { describeEval, evalFill, scoreLabel } from '../lib/format';
import { evalBar } from '../lib/settings';
import { EvalBar } from './workspace/EvalBar';
import { MiniBoard } from './MiniBoard';

export type Position = {
  fen: string; san?: string; uci?: string; number?: number;
  cp?: number; mate?: number; result?: string; projected?: boolean;
};

const score = (p: Position) => p.cp != null || p.mate != null ? { cp: p.cp ?? 0, mate: p.mate ?? null } : null;

export function positionLabel(position: Position) {
  const line = score(position);
  return position.result ?? (line ? (position.projected ? '≈' : '') + scoreLabel(line) : '');
}

// Use the same scale as the vertical bar. Don't interpolate across missing records.
function chartPoint(p: Position) {
  if (p.result) return p.result === '1-0' ? 0 : p.result === '0-1' ? 100 : 50;
  if (p.mate != null) return p.mate > 0 ? 3 : 97;
  return p.cp == null ? null : 100 - evalFill(p.cp);
}

export function ExampleBoard({ opponent, position, flipped, timeline, cursor, marked, select }: {
  opponent: string; position: Position; flipped: boolean; timeline?: Position[]; cursor: number; marked: number;
  select: (ply: number) => void;
}) {
  const { t } = useTranslation('insights');
  const line = score(position);
  const verdict = position.result ? t(position.result === '1-0' ? 'browse.whiteWin' : position.result === '0-1' ? 'browse.blackWin' : 'browse.draw')
    : line ? describeEval(line) : t('browse.unscored');
  const showBar = evalBar.use();
  const winning = position.result ? position.result === '1-0' ? 'white' : position.result === '0-1' ? 'black' : null
    : !line || (line.mate == null && Math.abs(line.cp) < 35) ? null : (line.mate ?? line.cp) > 0 ? 'white' : 'black';
  const player = winning && ((winning === 'black') === flipped ? t('games:summary.you') : opponent);
  const points = timeline?.map(chartPoint) ?? [];
  const last = points.length - 1;
  const showLine = last > 0 && points.every(point => point !== null);
  const isBlack = flipped !== (Math.abs(cursor - marked) % 2 === 1);
  const move = !cursor ? t('games:graph.start') : position.number ? `${position.number}${isBlack ? '…' : '.'} ${position.san}` : position.san;
  return <div className="example-board">
    <div className="example-score" role="status" aria-atomic="true">
      <span>{position.projected && t('browse.projected')}{verdict}{player && <> · {player}</>}</span>
      <b>{positionLabel(position)}</b>
    </div>
    <div className="example-squares">
      {showBar && <EvalBar board={position.result ? { result: position.result, termination: verdict } : null}
        line={line} flipped={flipped} unavailable={t('browse.unscored')} />}
      <MiniBoard fen={position.fen} flipped={flipped} highlight={position.uci} />
    </div>
    {last > 0 && (position.projected ? <button className="example-return" type="button" onClick={() => select(marked)}>
      {t('browse.return')}
    </button> : <div className="example-replay">
      <button type="button" aria-label={t('browse.backMove')} disabled={cursor <= 0} onClick={() => select(cursor - 1)}>‹</button>
      <div className="example-history">
        {showLine && <svg viewBox={`0 0 ${last} 100`} preserveAspectRatio="none" aria-hidden="true">
          <path d={`M0 100 ${points.map((y, i) => `L${i} ${y}`).join(' ')} L${last} 100 Z`} />
          <line x1="0" x2={last} y1="50" y2="50" />
        </svg>}
        <i style={{ left: `${100 * marked / last}%` }} />
        <b style={{ left: `${100 * cursor / last}%` }} />
        <input type="range" min={0} max={last} value={Math.min(cursor, last)} aria-label={t('browse.scrub')}
          aria-valuetext={`${move} · ${verdict}`}
          onChange={event => select(Number(event.target.value))} />
      </div>
      <button type="button" aria-label={t('browse.forwardMove')} disabled={cursor >= last} onClick={() => select(cursor + 1)}>›</button>
    </div>)}
    {last > 0 && <p className="example-move"><span>{position.projected ? t('browse.variation') : t('browse.gameLine')}</span>
      <b>{move}</b></p>}
  </div>;
}
