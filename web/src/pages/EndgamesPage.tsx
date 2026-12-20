// /endgames — theoretical endgames played out against Stockfish (endgames.py);
// /endgames/:id plays one. The server judges every move and keeps completions.
import { useCallback, useEffect, useState } from 'react';
import '../styles/_practice-browser.scss';
import { MiniBoard } from '../components/MiniBoard';
import { Chess } from 'chess.js';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChessBoard } from '../components/ChessBoard';
import { usePosition } from '../hooks/useChess';
import { usePlanning } from '../hooks/usePlanning';
import { api } from '../lib/api';
import { endgamePath } from '../lib/routes';
import { useGameData, useToast } from '../state/AppData';
import type { Color, Move } from '../types';
import { sanText } from '../lib/notation';

export interface Endgame {
  id: string;
  group: 'mates' | 'pawns' | 'pieces' | 'rooks';
  goal: 'win' | 'draw';
  moves: number;
  fen: string;
  color: Color;
  title: string;
  explain: string;
  attempts: number;
  completed: string | null;
  best: number | null;
}

export interface EndgameCatalog { positions: Endgame[]; completed: number; total: number }

export type EndgameReason = 'mate' | 'converted' | 'held' | 'drawn' | 'limit' | 'mated' | 'lost' | 'slipped';

export interface EndgameMove {
  status: 'playing' | 'success' | 'failed';
  reason: EndgameReason | null;
  reply: string | null;
  reply_san: string | null;
  used: number;
  progress: { attempts: number; completed?: string; best?: number };
}

const GROUPS: Endgame['group'][] = ['mates', 'pawns', 'pieces', 'rooks'];

export function EndgamesPage() {
  const { t } = useTranslation('endgames');
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const skill = GROUPS.find(key => key === params.get('skill'));
  const unfinished = params.has('unfinished');
  const select = (name: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(name, value);
    else next.delete(name);
    setParams(next, { replace: true, preventScrollReset: true });
  };
  const [catalog, setCatalog] = useState<EndgameCatalog | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { document.body.dataset.page = 'train'; }, []);

  const load = useCallback(async () => {
    setError(null);
    try { setCatalog(await api<EndgameCatalog>('api/endgames')); } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  let content;
  if (error) content = <p className="train-empty" role="alert">{error} <button type="button" className="text-button" onClick={load}>{t('tryAgain')}</button></p>;
  else if (!catalog) content = <p className="train-empty" role="status">{t('loading')}</p>;
  else if (id) {
    const index = catalog.positions.findIndex(p => p.id === id);
    content = index < 0
      ? <p className="train-empty" role="alert">{t('notFound')} <Link className="text-button" to={{ pathname: endgamePath(), search: params.toString() }}>{t('actions.all')}</Link></p>
      : <EndgamePlay key={id} position={catalog.positions[index]} next={[...catalog.positions.slice(index + 1), ...catalog.positions.slice(0, index)]
        .find(item => !item.completed && (!skill || item.group === skill)) ?? (skill || unfinished ? undefined : catalog.positions[index + 1])} onRecorded={load} />;
  } else {
    const visible = catalog.positions.filter(p => (!skill || p.group === skill) && (!unfinished || !p.completed));
    const pending = visible.filter(p => !p.completed);
    const next = pending.find(p => p.attempts > 0) ?? pending[0];
    content = <>
      <p className="train-detail">{t('intro', { completed: catalog.completed, total: catalog.total })}</p>
      <div className="practice-tools">
        <select aria-label={t('skill')} value={skill ?? ''} onChange={event => select('skill', event.target.value)}>
          <option value="">{t('allSkills')}</option>
          {GROUPS.filter(group => catalog.positions.some(p => p.group === group)).map(group =>
            <option key={group} value={group}>{t(`groups.${group}`)}</option>)}
        </select>
        <button type="button" aria-pressed={unfinished} onClick={() => select('unfinished', unfinished ? '' : '1')}>
          {t('unfinished')} · {pending.length}
        </button>
        {next && <Link className="practice-next" to={{ pathname: endgamePath(next.id), search: params.toString() }}>{t('continueDrill')} · {next.title}</Link>}
      </div>
      {!visible.length && <p role="status">{t('empty')} <button type="button" className="text-button" onClick={() => setParams({}, { replace: true })}>{t('showAll')}</button></p>}
      {GROUPS.map(group => {
        const positions = visible.filter(p => p.group === group);
        return positions.length > 0 && (
          <section key={group} className="lesson-group" aria-labelledby={`endgames-${group}`}>
            <h2 id={`endgames-${group}`}>{t(`groups.${group}`)}</h2>
            <div className="lesson-cards">
              {positions.map(p => (
                <Link key={p.id} className={`lesson-card${p.completed ? ' completed' : ''}`} to={{ pathname: endgamePath(p.id), search: params.toString() }}>
                  <MiniBoard fen={p.fen} flipped={p.color === 'black'} />
                  <h3>{p.title}</h3>
                  <span className="lesson-meta">{t(`goal.${p.goal}.${p.color}`)} · {t(p.goal === 'win' ? 'meta.win' : 'meta.draw', { count: p.moves })}</span>
                  <span className="lesson-status">{p.completed ? t('status.done', { count: p.best ?? p.moves }) : p.attempts ? t('status.tried', { count: p.attempts }) : t('status.new')}</span>
                </Link>
              ))}
            </div>
          </section>
        );
      })}
    </>;
  }

  return (
    <section id="endgames" className="train" aria-label={t('page.label')}>
      <nav className="train-actions" aria-label={t('page.modes')}>
        <Link className="text-button" to="/train">{t('page.drills')}</Link>
        <Link className="text-button" to="/openings">{t('page.openings')}</Link>
      </nav>
      {content}
    </section>
  );
}

function EndgamePlay({ position, next, onRecorded }: { position: Endgame; next?: Endgame; onRecorded: () => void }) {
  const { t } = useTranslation('endgames');
  const toast = useToast();
  const [params] = useSearchParams();
  const { engineAvailable } = useGameData();
  const [moves, setMoves] = useState<Move[]>([]);
  const [result, setResult] = useState<EndgameMove | null>(null);
  const [busy, setBusy] = useState(false);
  const { board, current } = usePosition(position.fen, moves);
  const planning = usePlanning(board);
  const over = !!result && result.status !== 'playing';

  async function play(uci: string) {
    if (busy || over || !current) return;
    const before = moves;
    const chess = new Chess(position.fen);
    for (const move of before) chess.move(move.uci);
    const played = [...before, { uci, san: chess.move(uci).san }];
    setMoves(played);
    setBusy(true);
    try {
      const answer = await api<EndgameMove>('api/endgames/move', { id: position.id, moves: played.map(m => m.uci) });
      setResult(answer);
      if (answer.reply) setMoves([...played, { uci: answer.reply, san: answer.reply_san ?? '' }]);
      if (answer.status === 'success' || (before.length === 0)) onRecorded();
    } catch (e) {
      setMoves(before);
      toast((e as Error).message);
    } finally { setBusy(false); }
  }

  const retry = () => { setMoves([]); setResult(null); };
  const used = result?.used ?? Math.floor(moves.length / 2);
  const rewind = () => {
    setMoves(moves.slice(0, result?.reply ? -2 : -1));
    setResult(null);
  };
  const last = moves.at(-1)?.uci ?? null;

  return (
    <div className="train-layout">
      <div className="train-board-column">
        <ChessBoard board={board} flipped={position.color === 'black'} planning={planning} lastMove={last}
          movable={over || busy || !current || !engineAvailable ? false : position.color} onMove={play} busy={busy} />
      </div>
      <aside className="train-panel" aria-live="polite">
        <p className="train-source">{t(`groups.${position.group}`)}{position.completed ? ` · ${t('status.done', { count: position.best ?? position.moves })}` : ''}</p>
        <h2>{position.title}</h2>
        <p className="train-prompt"><strong>{t(`goal.${position.goal}.${position.color}`)}.</strong> {position.explain}</p>
        {!engineAvailable && <p className="train-detail">{t('noEngine')}</p>}
        {over && result ? (
          <p className={`train-verdict ${result.status === 'success' ? 'correct' : 'missed'}`}>
            {t(`result.${result.status}.${result.reason}`, { count: used })}
          </p>
        ) : (
          <p className="train-detail">{t(position.goal === 'win' ? 'left.win' : 'left.draw', { count: position.moves - used })}</p>
        )}
        {result && <p className="train-detail">{t('played')} · <b>{sanText(moves.at(result.reply ? -2 : -1)?.san ?? '')}</b>
          {result.reply_san && <> · {t('reply', { move: result.reply_san })}</>}</p>}
        <div className="train-actions">
          {result?.status === 'failed' && used > 1 && <button type="button" className="button primary" onClick={rewind}>{t('lastMove')}</button>}
          {(over || moves.length > 0) && <button disabled={busy} className={`button${over && (used === 1 || result?.status === 'success') ? ' primary' : ''}`} type="button" onClick={retry}>{t('actions.retry')}</button>}
          {over && next && <Link className="text-button" to={{ pathname: endgamePath(next.id), search: params.toString() }}>{t('actions.next')}</Link>}
          <Link className="text-button" to={{ pathname: endgamePath(), search: params.toString() }}>{t('actions.all')}</Link>
        </div>
      </aside>
    </div>
  );
}
