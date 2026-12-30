// /train: the moves from your own games that could have been better, five at a time. The board leads; beside it Rooky
// says what you played, and after your answer why another move is better (drills.py, drill_row.py).
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router-dom';
import { AnalysisBanner } from '../components/AnalysisBanner';
import { ChessBoard } from '../components/ChessBoard';
import { PageTools } from '../components/PageTools';
import { Mascot } from '../components/Reward';
import { DemoBoard, Ground } from '../components/weakness/Ground';
import { runName, runOf, runQuery, type Run } from '../components/mistakes/row';
import { RowEnd } from '../components/mistakes/RowEnd';
import { Solve } from '../components/mistakes/Solve';
import { usePageTitle } from '../hooks/usePageTitle';
import { usePhone } from '../hooks/usePhone';
import { usePlanning } from '../hooks/usePlanning';
import { api } from '../lib/api';
import { relativeTime } from '../lib/format';
import { useToast } from '../state/AppData';
import type { DrillDeck } from '../types';
import '../styles/_mistakes.scss';

export function TrainPage() {
  const { t } = useTranslation('train');
  const [params] = useSearchParams();
  const run = runOf(params), query = runQuery(run);
  useEffect(() => { document.body.dataset.page = 'train'; }, []);
  return <section id="train" className="coach-hub train-room" aria-label={t('page.label')}><Row key={query} run={run} query={query} /></section>;
}

function Row({ run, query }: { run: Run; query: string }) {
  const { t } = useTranslation('train');
  const toast = useToast();
  const phone = usePhone();
  const [deck, setDeck] = useState<DrillDeck | null>(null);
  const [error, setError] = useState(false);
  const [solved, setSolved] = useState(false); // a position of this row was solved in this visit
  const load = useCallback((signal?: AbortSignal) => api<DrillDeck>(query ? `api/drills?${query}` : 'api/drills', undefined, signal)
    .then(data => { setDeck(data); setError(false); }, () => { if (!signal?.aborted) setError(true); }), [query]);
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);
  const more = () => api<DrillDeck>('api/drills/more', run).then(setDeck).catch(e => toast((e as Error).message));

  const name = runName(run, deck, t);
  usePageTitle(name ? { title: name } : null);
  const solving = !!deck?.card;
  return <>
    {name && !(phone && solving) && <PageTools><strong className="run-name">{name}</strong></PageTools>}
    {!deck ? <Waiting error={error} retry={() => void load()} />
      : deck.card ? <Solve key={`${deck.card.id} ${deck.row.map(place => place.status).join()}`} deck={deck} run={run} onNext={next => { setSolved(true); setDeck(next); }} />
      : deck.row.length ? <RowEnd deck={deck} run={run} fresh={solved} onMore={more} />
      : <Nothing deck={deck} run={run} />}
  </>;
}

/** The empty board keeps the room the positions will take. */
function Waiting({ error, retry }: { error: boolean; retry: () => void }) {
  const { t } = useTranslation('train');
  const planning = usePlanning(null);
  return (
    <Ground className="is-solving" board={<DemoBoard caption={<span />}><ChessBoard board={null} flipped={false} planning={planning} movable={false} /></DemoBoard>}>
      <div className="ground-notice" role={error ? 'alert' : 'status'}>
        <Mascot pose={error ? 'confused' : 'magnify'} size={150} />
        <p>{t(error ? 'failed' : 'loading')}</p>
        {error && <button type="button" className="button primary" onClick={retry}>{t('retry')}</button>}
      </div>
    </Ground>
  );
}

/** Nothing to ask: no game had a slip yet, or everything is fixed for now. */
function Nothing({ deck, run }: { deck: DrillDeck; run: Run }) {
  const { t } = useTranslation('train');
  const none = !deck.total, kind = run.only ? 'lessons' : run.skill || run.phase ? 'kind' : 'games';
  const later = !none && kind !== 'kind' && deck.next_due ? t('rest.next', { when: relativeTime(deck.next_due) }) : null;
  return (
    <Ground className="is-finish">
      <h2>{t(`${none ? 'empty' : 'rest'}.${kind}.title`)}</h2>
      {none ? <p>{t(`empty.${kind}.text`)}</p> : later && <p>{later}</p>}
      <div className="finish-team"><Mascot pose={none ? 'magnify' : 'thumbs-up'} size={200} /></div>
      <div className="ground-actions">
        {run.only ? <Link className="button primary" to="/lessons">{t('empty.openLessons')}</Link>
          : <Link className="button primary" to="/play/bots">{t('end.play')}</Link>}
        {none && !run.only ? <Link className="button" to="/import">{t('empty.import')}</Link> : <Link className="button" to="/coach">{t('end.coach')}</Link>}
      </div>
      {none && !run.only && <div data-analysis-runner=""><AnalysisBanner /></div>}
    </Ground>
  );
}
