import { useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Dialog } from './Dialog';
import { ExampleBoard, positionLabel, type Position } from './ExampleBoard';
import { api } from '../lib/api';
import { GRADES, gradeIcon, isBadge } from '../lib/grades';
import { gamePath } from '../lib/routes';
import { displayDate, formatNumber } from '../lib/format';
import { reviewBadges } from '../lib/settings';
import type { Grade, InsightsData } from '../types';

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

const notation = (item: Example) => item.number ? `${item.number}${item.color === 'white' ? '.' : '…'} ${item.san}` : item.san;

function PositionReview({ item, grade }: { item: Example; grade: Grade }) {
  const { t } = useTranslation('insights');
  const location = useLocation();
  const [step, setStep] = useState<Step | number>('played');
  const position = typeof step === 'number' ? item.timeline?.[step] : item[step];
  const cursor = typeof step === 'number' ? step : item.ply + (step === 'before' ? -1 : step === 'actual' || step === 'reply' ? 1 : 0);
  const reviewPly = typeof step === 'number' ? cursor : item.ply;
  const selectPly = (ply: number) => setStep(ply === item.ply ? 'played' : ply === item.ply - 1 ? 'before' : ply === item.ply + 1 ? 'actual' : ply);
  const reason = item.reason === 'offer' && item.taken ? 'accepted' : item.reason;
  const same = !!item.actual && item.actual.uci === item.reply?.uci;
  const steps: Step[] = ['before', 'played', 'actual', 'reply', 'best'];
  return <div className="example-position">
    {position && <ExampleBoard opponent={item.opponent} position={position} flipped={item.color === 'black'} timeline={item.timeline}
      cursor={cursor} marked={item.ply} select={selectPly} />}
    <div className="example-facts">
      <h3>{notation(item)} <span>· {item.opponent}</span></h3>
      <p>{displayDate(item.date)} · {t(`colors.${item.color}`)}</p>
      {reason && <p className="example-why">{t(`browse.${reason}`, {
        san: item.san, square: item.played?.uci?.slice(2, 4), reply: item.reply?.san,
        piece: item.piece && t(`board:pieces.${item.piece}`), actual: item.actual?.san,
      })}</p>}
      {grade === 'tunnel-visioned' && item.reply && <p className="example-why">{t('browse.tunnel', {
        san: item.san, reply: item.reply.san, square: item.reply.uci?.slice(2, 4),
      })}</p>}
      <div className="example-steps">
        {steps.map(key => item[key] && !(key === 'reply' && same) && (
          <button type="button" key={key} aria-pressed={step === key} onClick={() => setStep(key)}>
            <span>{t(`browse.${key === 'actual' && same ? 'matched' : key}`)}</span> <b>{key !== 'before' && item[key]?.san}</b>
            <small aria-hidden="true">{positionLabel(item[key])}</small>
          </button>
        ))}
      </div>
      <Link className="button primary" to={gamePath(item.id, reviewPly)} state={{ fromCoach: reviewPly === item.ply, returnTo: location.pathname + location.search }}>
        {reviewPly === item.ply ? t('browse.review', { move: notation(item) }) : t('replay')} →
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
      <img src={gradeIcon(grade)} width="42" height="42" alt="" />
      <div><h2>{t(`quality.${grade}`)} {page && <small>{formatNumber(page.total)}</small>}</h2>
        <p>{t(`board:grades.${grade}.message`)}</p></div>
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
                <button type="button" aria-label={t('browse.prev')} disabled={!offset} onClick={() => turn(-page.limit)}>‹</button>
                <button type="button" aria-label={t('browse.next')} disabled={offset + page.limit >= page.total} onClick={() => turn(page.limit)}>›</button>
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
