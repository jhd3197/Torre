import { useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Dialog } from './Dialog';
import { ExampleBoard, positionLabel, replayBoard, score, type Position } from './ExampleBoard';
import { NavIcon } from './NavIcon';
import { VerdictText } from './workspace/VerdictText';
import { pieceNames } from '../lib/boardTools';
import type { TFunction } from 'i18next';
import { api } from '../lib/api';
import { GRADES, gradeIcon, isBadge, moverWin } from '../lib/grades';
import { gamePath } from '../lib/routes';
import { displayDate, formatNumber } from '../lib/format';
import { reviewBadges } from '../lib/settings';
import type { BoardState, Grade, InsightsData } from '../types';
import { sanText } from '../lib/notation';

type Step = 'before' | 'played' | 'actual' | 'reply' | 'best';
type Example = {
  timeline?: Position[];
  id: string; date: string; opponent: string; color: 'white' | 'black'; ply: number; number?: number;
  san: string; taken?: boolean; piece?: 'pawn' | 'knight' | 'bishop' | 'rook' | 'queen'; reason?: 'offer' | 'check' | 'exposed' | 'recapture' | 'development';
} & Partial<Record<Step, Position | null>>;
type Page = { counts: Partial<Record<Grade, number>>; total: number; offset: number; limit: number; examples: Example[] };

function useExamples(path: string, archive: InsightsData) {
  const [result, setResult] = useState<{ path: string; page?: Page }>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    api<Page>(path, undefined, controller.signal).then(page => {
      if (!controller.signal.aborted) setResult({ path, page });
    }).catch(() => { if (!controller.signal.aborted) setResult({ path }); });
    return () => controller.abort();
  }, [path, archive, attempt]);
  const current = result?.path === path ? result : undefined;
  return { page: current?.page, failed: !!current && !current.page, retry: () => { setResult(undefined); setAttempt(n => n + 1); } };
}

const notation = (item: Example) => sanText(item.number ? `${item.number}${item.color === 'white' ? '.' : '…'} ${item.san}` : item.san);

function describeMove(t: TFunction<'insights'>, position: Position, before: BoardState | undefined, white: boolean) {
  const { uci, san } = position;
  if (!uci || !san || !before) return '';
  const side = t(white ? 'colors.white' : 'colors.black');
  const from = uci.slice(0, 2), to = uci.slice(2, 4);
  const { pieces } = before;
  const piece = pieceNames[pieces[from]?.toLowerCase()];
  const taken = pieceNames[pieces[to]?.toLowerCase()];
  if (!piece) return '';
  const action = san.startsWith('O-O') ? t(san.startsWith('O-O-O') ? 'browse.longCastle' : 'browse.shortCastle', { side })
    : !san.includes('x') ? t('browse.move', { side, piece, from, to })
    : taken ? t('browse.take', { side, piece, from, to, taken })
    : t('browse.enPassant', { side, from, to, square: to[0] + from[1] });
  const promotion = uci[4] && t('browse.promotion', { piece: pieceNames[uci[4]] });
  const check = san.endsWith('#') ? t('browse.mate') : san.endsWith('+') && t('browse.checkGiven');
  return [action, promotion, check].filter(Boolean).join(' ');
}

function exampleReason(t: TFunction<'insights'>, item: Example, grade: Grade) {
  const reason = item.reason === 'offer' && item.taken ? 'accepted' : item.reason;
  if (reason) return t(`browse.${reason}`, {
    san: item.san, square: item.played?.uci?.slice(2, 4), reply: item.reply?.san,
    piece: item.piece && t(`board:pieces.${item.piece}`), actual: item.actual?.san,
  });
  if (grade === 'tunnel-visioned' && item.reply) return t('browse.tunnel', {
    san: item.san, reply: item.reply.san, square: item.reply.uci?.slice(2, 4),
  });
}

function ExampleVerdict({ position, board, before, grade, number, move, mine, projected, reason }: {
  position: Position; board: BoardState; before?: Position; grade?: Grade; number: string; move: string;
  mine: boolean; projected: boolean; reason?: string;
}) {
  const { t } = useTranslation('insights');
  const moverWhite = board.turn === 'black';
  const previous = before && replayBoard(before, !moverWhite);
  const detail = describeMove(t, position, previous, moverWhite);
  const best = before?.best;
  const evaluation = before && score(before);
  const after = score(position);
  const picks = best && evaluation ? [{ ...evaluation, moves: [best.san], uci: [best.uci] }] : [];
  const slipped = position.class || grade === 'miss';
  let explanation = reason;
  if (!explanation && position.class && grade === position.class && evaluation && after) {
    const from = Math.round(moverWin(evaluation, moverWhite));
    const to = Math.round(moverWin(after, moverWhite));
    if (from > to) explanation = t('browse.loss', { side: t(moverWhite ? 'colors.white' : 'colors.black'), from, to });
  }
  if (!mine && grade === 'miss') explanation = t('browse.otherMiss');
  if (!mine && grade === 'mistake' && !explanation) explanation = t('browse.otherMistake');
  const san = position.san;
  return <div className="example-verdict" role="status" aria-atomic="true">
    {grade && <img src={gradeIcon(grade)} width="36" height="36" alt="" />}
    <div>
      {grade && san ? <VerdictText number={number} san={san} detail={reason ? undefined : detail} reason={explanation}
        mateReply={slipped ? position.best?.san : undefined} context={{
          grade, judged: position, moverWhite, picks, before: previous, after: board,
          played: position.uci ? { san, uci: position.uci } : undefined,
          alternative: before?.alternative ? score(before.alternative) ?? undefined : undefined,
        }} /> : <>
          <strong>{san && <>{projected ? t('browse.variation') : t(mine ? 'browse.played' : 'browse.actual')} · </>}<b>{move}</b></strong>
          <p>{san ? detail : t('browse.start', { side: t(`colors.${board.turn}`) })}</p>
        </>}
      {!projected && slipped && best && best.uci !== position.uci && <p>{t('browse.best')} <b>{sanText(best.san)}</b></p>}
    </div>
  </div>;
}

function PositionReview({ item, grade }: { item: Example; grade: Grade }) {
  const { t } = useTranslation('insights');
  const location = useLocation();
  const [step, setStep] = useState<Step | number>('played');
  const position = typeof step === 'number' ? item.timeline?.[step] : item[step];
  const cursor = typeof step === 'number' ? step : item.ply + (step === 'before' ? -1 : step === 'actual' || step === 'reply' ? 1 : 0);
  const projected = step === 'best' || step === 'reply';
  const reviewPly = projected ? item.ply : cursor;
  const mine = Math.abs(cursor - item.ply) % 2 === 0;
  const moverWhite = mine === (item.color === 'white');
  const board = position && replayBoard(position, moverWhite);
  const before = item.timeline?.[cursor - 1] ?? (cursor === item.ply ? item.before : cursor === item.ply + 1 ? item.played : undefined) ?? undefined;
  const currentGrade = projected || !cursor ? undefined : step === 'played' ? grade : position?.grade;
  const number = position?.number ? `${position.number}${moverWhite ? '.' : '…'}` : '';
  const san = position?.san ?? (step === 'played' ? item.san : '');
  const move = !cursor ? t('games:graph.start') : [number, san].filter(Boolean).join(' ');
  const selectPly = (ply: number) => setStep(ply === item.ply ? 'played' : ply === item.ply - 1 ? 'before' : ply === item.ply + 1 ? 'actual' : ply);
  const same = !!item.actual && item.actual.uci === item.reply?.uci;
  const steps: Step[] = ['before', 'played', 'actual', 'reply', 'best'];
  return <div className="example-position">
    {position && board && <ExampleBoard opponent={item.opponent} position={position} board={board} grade={currentGrade}
      move={move} flipped={item.color === 'black'} timeline={item.timeline} cursor={cursor} marked={item.ply} select={selectPly} />}
    <div className="example-facts">
      {position && board && <ExampleVerdict position={position} board={board} before={before} grade={currentGrade}
        number={number} move={move} mine={mine} projected={projected} reason={step === 'played' ? exampleReason(t, item, grade) : undefined} />}
      <h3>{t('browse.compare', { move: notation(item) })}</h3>
      <div className="example-steps">
        {steps.map(key => item[key] && !(key === 'reply' && same) && (
          <button type="button" key={key} aria-pressed={step === key} onClick={event => {
            setStep(key);
            event.currentTarget.closest('dialog')?.scrollTo?.(0, 0);
          }}>
            <span>{t(`browse.${key === 'actual' && same ? 'matched' : key}`)}</span> <b>{key !== 'before' && sanText(item[key]?.san ?? '')}</b>
            <small aria-hidden="true">{positionLabel(item[key])}</small>
          </button>
        ))}
      </div>
      <Link className="button primary" to={gamePath(item.id, reviewPly)} state={{ fromCoach: reviewPly > 0, returnTo: location.pathname + location.search }}>
        {reviewPly ? t('browse.review', { move: projected ? notation(item) : move }) : t('replay')} <NavIcon to="next" />
      </Link>
    </div>
  </div>;
}

function Examples({ grade, archive, query, close }: {
  grade: Grade; archive: InsightsData; query: string; close: () => void;
}) {
  const { t } = useTranslation('insights');
  const [params, setParams] = useSearchParams();
  const offset = Math.max(0, Number.parseInt(params.get('offset') ?? '', 10) || 0);
  const selected = Number.parseInt(params.get('example') ?? '', 10) || 0;
  function select(start: number, index: number) {
    const next = new URLSearchParams(params);
    next.set('offset', String(start));
    next.set('example', String(index));
    setParams(next, { replace: true, preventScrollReset: true });
    document.getElementById('move-examples')?.scrollTo?.(0, 0);
  }
  const { page, failed, retry } = useExamples(`${query}&grade=${grade}&offset=${offset}`, archive);
  const current = page?.examples[selected] ?? page?.examples[0];
  const turn = (delta: number) => select(offset + delta, 0);
  return <Dialog id="move-examples" open onClose={close} label={t(`quality.${grade}`)}>
    <header>
      <div><h2>{t('quality.title')} · {t(`quality.${grade}`)} {page && <small>{formatNumber(page.total)}</small>}</h2>
        {current && <p>{current.opponent} · {displayDate(current.date)} · {t(`colors.${current.color}`)}</p>}</div>
      <button type="button" className="example-close" aria-label={t('board:badgeClose')} onClick={close}>×</button>
    </header>
    {failed ? <button className="button" type="button" onClick={retry}>{t('status.retry')}</button>
      : !page ? <p role="status">{t('status.loading')}</p>
        : !current ? <p>{t('browse.empty')}</p>
          : <>
            <PositionReview key={current.id + ':' + current.ply} item={current} grade={grade} />
            <div className="example-pages">
              <strong>{t('browse.recent')}</strong>
              <span aria-live="polite">{offset + 1}–{offset + page.examples.length} / {formatNumber(page.total)}</span>
              {page.total > page.limit && <>
                <button type="button" aria-label={t('browse.prev')} disabled={!offset} onClick={() => turn(-page.limit)}><NavIcon to="previous" size={20} /></button>
                <button type="button" aria-label={t('browse.next')} disabled={offset + page.limit >= page.total} onClick={() => turn(page.limit)}><NavIcon to="next" size={20} /></button>
              </>}
            </div>
            <div className="example-games">
              {page.examples.map((item, i) => <button key={item.id + ':' + item.ply} type="button"
                aria-pressed={item === current} onClick={() => select(offset, i)}>
                <b>{notation(item)}</b><span>{item.opponent}</span><time>{displayDate(item.date)}</time>
              </button>)}
            </div>
          </>}
  </Dialog>;
}

export function MoveBrowser({ data, days }: { data: InsightsData; days: number | null }) {
  const { t, i18n } = useTranslation('insights');
  const contextual = reviewBadges.use();
  const [params, setParams] = useSearchParams();
  const [sort, setSort] = useState('most');
  const [badges, setBadges] = useState(false);
  const selected = GRADES.find(key => key === params.get('grade') && (contextual || !isBadge(key)));
  const choose = (grade?: Grade) => {
    const next = new URLSearchParams(params);
    next.delete('offset');
    next.delete('example');
    if (grade) {
      next.set('grade', grade);
      if (days) next.set('days', String(days));
    } else {
      next.delete('grade');
      next.delete('days');
    }
    setParams(next, { replace: true, preventScrollReset: true });
  };
  const query = `api/insights/moves?standard=${contextual ? 0 : 1}&days=${days ?? 0}`;
  const { page, failed, retry } = useExamples(days ? query : '', data);
  const grades = days ? page?.counts : contextual ? data.grades : data.standardGrades ?? data.grades;
  const total = GRADES.reduce((sum, key) => sum + (grades?.[key] ?? 0), 0);
  const coverage = days ? undefined : data.gradeCoverage;
  const entries = GRADES.filter(key => grades?.[key]);
  const hasBadges = contextual && entries.some(isBadge);
  const list = entries.filter(key => !badges || !hasBadges || isBadge(key)).map(key => ({
    key, name: t(`quality.${key}`), count: grades![key]!,
  })).sort((a, b) => (sort === 'most' ? b.count - a.count : sort === 'rare' ? a.count - b.count : 0)
    || a.name.localeCompare(b.name, i18n.language));
  if (!total && !selected) return days && failed ? <button type="button" onClick={retry}>{t('status.retry')}</button> : null;
  return <section className="coach-moves" aria-labelledby="coach-moves-title">
    <div className="move-tools">
      <h2 id="coach-moves-title">{t('quality.title')}</h2>
      <span>{t('quality.note', { moves: formatNumber(total) })}</span>
      {hasBadges && <button type="button" aria-pressed={badges} onClick={() => setBadges(!badges)}>{t('browse.badges')}</button>}
      <select aria-label={t('browse.sort')} value={sort} onChange={event => setSort(event.target.value)}>
        <option value="most">{t('browse.most')}</option>
        <option value="rare">{t('browse.rare')}</option>
        <option value="name">{t('browse.name')}</option>
      </select>
    </div>
    {coverage && coverage.current < coverage.total && <p className="coach-stat-empty">
      {t('quality.updating', { current: formatNumber(coverage.current), total: formatNumber(coverage.total) })}</p>}
    <ol className="coach-moves-legend">
      {list.map(({ key, name, count }) => {
        const percent = count / total * 100;
        const share = percent < 0.1 ? '<0.1%' : percent.toFixed(1) + '%';
        return <li key={key}>
          <button type="button" aria-haspopup="dialog" aria-label={`${name} ${formatNumber(count)}, ${share}`} onClick={() => choose(key)}>
            <img src={gradeIcon(key)} width="26" height="26" alt="" />
            <span>{name}</span><b>{formatNumber(count)}</b>
            <small>{share}</small><i aria-hidden="true">›</i>
          </button>
        </li>;
      })}
    </ol>
    {selected && <Examples key={selected + query} grade={selected} archive={data} query={query} close={() => choose()} />}
  </section>;
}
