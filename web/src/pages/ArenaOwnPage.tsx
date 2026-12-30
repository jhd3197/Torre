// /arena/own — a match of your own: two players of your choice, played while you watch. Engines, models that play like
// people, legends (a master's own opening moves, then Stockfish at their peak) and language models (through Prompture's
// chess harness, which only ever plays legal moves) can all stand on the stage.
import '../styles/_arena-show.scss';
import '../styles/_arena.scss';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArenaLadder } from '../components/ArenaLadder';
import { Choose } from '../components/arena/Choose';
import { LiveMatch, MatchResult } from '../components/arena/Match';
import { aiModel, describeSeat, firstSeats, playerFigure, seatOf, specOf, type Roster, type Seat } from '../components/arena/players';
import { EmptyStage } from '../components/arena/Show';
import { half } from '../components/arena/Tables';
import { useMasters, type MastersList } from '../hooks/useMasters';
import { usePoll } from '../hooks/usePoll';
import type { AiPolicy } from '../lib/ai';
import { api } from '../lib/api';
import { dollars } from '../lib/format';
import { isHosted } from '../lib/studio';
import { useEngines } from '../state/AppData';
import type { ArenaAiProvider, ArenaAllowance, ArenaMatch, ArenaSettings, ArenaStatus, ArenaSummary } from '../types';

/** A watched match shows each move as it lands; the first check after a start comes a little sooner. */
const ARENA_POLL_MS = 500;
const ARENA_FIRST_POLL_MS = 400;

export function ArenaOwnPage() {
  const { t } = useTranslation('arena');
  const { engines, loaded: enginesLoaded } = useEngines();
  const { masters, missing, loaded: mastersLoaded, replace: replaceMasters } = useMasters();
  const [status, setStatus] = useState<ArenaStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [seats, setSeats] = useState<[Seat, Seat]>([{ key: '', elo: 0 }, { key: '', elo: 0 }]);
  const [settings, setSettings] = useState<ArenaSettings>({ games: 1, movetime: 0.3, openings: 'start', pace: 'watch', costCap: 20 });
  const [starting, setStarting] = useState(false);
  const [params, setParams] = useSearchParams();
  // Only reopen a match from this player's recent list. Changing views never starts a match.
  const matchId = status?.recent.find(row => row.id === params.get('match'))?.id;
  const [history, setHistory] = useState<ArenaMatch | null>(null);
  const opened = matchId && history?.id === matchId ? history : null;
  const closeMatch = () => { if (params.has('match')) setParams({}, { replace: true }); };
  // After a match, its result stays up until you ask for a new one.
  const [choosing, setChoosing] = useState(false);
  const { schedule, cancel, signal } = usePoll();

  const running = !!status?.running;
  const match = opened ?? status?.match ?? null;
  // Three screens: choosing two players, watching them, and the result.
  const stage = running && !opened ? 'live' : !match || choosing ? 'choose' : match.current ? 'live' : 'result';

  // The AI models on offer, by provider (Prompture's catalogue), asked for before and after each match: a host may
  // count them. Nobody until it answers. On your own computer a featured pair stands in when it cannot.
  const [ai, setAi] = useState<Pick<Roster, 'ai' | 'aiPolicy' | 'allowance'>>({ ai: [], aiPolicy: 'own' });
  const between = stage !== 'live';
  useEffect(() => {
    if (!between) return;
    const controller = new AbortController();
    api<{ providers: ArenaAiProvider[]; policy: AiPolicy; allowance?: ArenaAllowance }>('api/arena/models', undefined, controller.signal)
      .then(({ providers, policy, allowance }) => setAi({ ai: providers, aiPolicy: policy, allowance }))
      .catch(() => { if (!controller.signal.aborted && !isHosted()) setAi(known => (known.ai?.length ? known : { ai: null, aiPolicy: 'own' })); });
    return () => controller.abort();
  }, [between]);
  const roster: Roster = useMemo(() => {
    const installed = engines.filter(engine => engine.installed);
    const models = installed.flatMap(engine => (engine.models ?? []).filter(model => model.installed).map(model => ({ engine, model })));
    return { engines: installed, models, masters, ...ai };
  }, [engines, masters, ai]);

  const loaded = enginesLoaded && mastersLoaded;
  useEffect(() => {
    if (loaded && !seats[0].key) setSeats(firstSeats(masters));
  }, [loaded, masters, seats]);

  const refresh = useCallback(async () => {
    cancel();
    const live = signal();
    try {
      const next = await api<ArenaStatus>('api/arena', undefined, live);
      if (live.aborted) return;
      setStatus(next);
      if (next.running) schedule(refresh, ARENA_POLL_MS);
    } catch (problem) { if (!live.aborted) setError((problem as Error).message); }
  }, [cancel, schedule, signal]);

  useEffect(() => { void refresh(); }, [refresh]);

  async function start(sides = seats, chosen = settings) {
    setStarting(true);
    setError(null);
    closeMatch();
    try {
      // The spending cap only means something with an AI player at the board that your own key pays for.
      const { costCap, ...rest } = chosen;
      const spends = ai.aiPolicy === 'own' && sides.some(seat => aiModel(seat.key));
      setStatus(await api<ArenaStatus>('api/arena/start', { players: sides.map(specOf), ...rest, ...(spends ? { costCap: costCap || null } : {}) }));
      setChoosing(false);
      window.scrollTo?.({ top: 0 });
      schedule(refresh, ARENA_FIRST_POLL_MS);
    } catch (problem) {
      setError((problem as Error).message);
      setChoosing(true);
    } finally {
      setStarting(false);
    }
  }

  /** The same two players again, set the same way. */
  function rematch({ players, settings: { games, movetime, openings, pace, sprt, costCap } }: ArenaMatch) {
    const sides = players.map(seatOf) as [Seat, Seat];
    const same: ArenaSettings = { games, movetime, openings, pace, costCap, ...(sprt ? { sprt: true } : {}) };
    setSeats(sides);
    setSettings(same);
    void start(sides, same);
  }

  async function stop() {
    try { setStatus(await api<ArenaStatus>('api/arena/stop', {})); } catch (problem) { setError((problem as Error).message); }
  }

  useEffect(() => {
    if (!matchId) return;
    setChoosing(false);
    setError(null);
    const controller = new AbortController();
    api<ArenaMatch>(`api/arena/matches/${encodeURIComponent(matchId)}`, undefined, controller.signal)
      .then(match => { if (!controller.signal.aborted) { setHistory(match); window.scrollTo?.({ top: 0 }); } })
      .catch(problem => { if (!controller.signal.aborted) setError((problem as Error).message); });
    return () => controller.abort();
  }, [matchId]);

  const left = match?.players.some(player => player.ai) ? ai.allowance?.left : undefined;

  return (
    <div className="arena-watch arena-own" data-stage={stage}>
      {stage === 'choose' && (loaded && status ? (
        <Choose roster={roster} seats={seats} onSeats={setSeats} settings={settings} onSettings={setSettings} starting={starting} error={error} onStart={() => void start()}
          back={match && <button type="button" className="button" onClick={() => setChoosing(false)}>{t('result.back')}</button>}>
          <MoreLegends missing={missing} onAdded={replaceMasters} />
          {!isHosted() && <p><Link className="button" to="/settings/engines">{t('enginesLink')}</Link></p>}
        </Choose>
      ) : <EmptyStage title={t('own.who')} failed={!!error} onRetry={() => { setError(null); void refresh(); }} />)}
      {stage === 'live' && match && <LiveMatch match={match} running={running} onStop={() => void stop()} />}
      {stage === 'result' && match && (
        <MatchResult match={match} left={left} onLive={running ? closeMatch : undefined} onNew={() => { closeMatch(); setChoosing(true); }} onRematch={() => rematch(match)}
          canRematch={!starting && left !== 0 && match.players.every(player => describeSeat(seatOf(player), roster, t).kind !== null)} />
      )}
      {status && <Past rows={status.recent} openId={opened?.id} onOpen={id => setParams({ match: id }, { replace: true })} />}
      {stage !== 'live' && <ArenaLadder refresh={status?.recent[0]?.id} />}
    </div>
  );
}

/** Your matches so far: a tap opens the result, with every game to replay. */
function Past({ rows, openId, onOpen }: { rows: ArenaSummary[]; openId?: string; onOpen: (id: string) => void }) {
  const { t, i18n } = useTranslation('arena');
  if (!rows.length) return null;
  const day = (stamp: string) => {
    const played = new Date(`${stamp.replace(' ', 'T')}Z`);
    return Number.isNaN(played.getTime()) ? stamp : played.toLocaleDateString(i18n.language, { day: 'numeric', month: 'short', year: 'numeric' });
  };
  return (
    <section className="arena-recent" aria-labelledby="arena-recent-title">
      <h2 id="arena-recent-title">{t('own.past')}</h2>
      <ul>
        {rows.map(row => {
          const [a, b] = row.players, spent = row.cost ? row.cost[0] + row.cost[1] : 0;
          return (
            <li key={row.id}>
              <button type="button" onClick={() => onOpen(row.id)} aria-pressed={openId === row.id}>
                <img src={playerFigure(a)} alt="" width="360" height="480" loading="lazy" />
                <span className={row.score[0] > row.score[1] ? 'won' : undefined}>{a.name}</span>
                <span className="recent-score">
                  <b>{half(row.score[0])}–{half(row.score[1])}</b>
                  <small>{[day(row.date), row.games_played !== 1 && t('recent.games', { count: row.games_played }),
                    row.capped ? t('recent.capped') : row.stopped && t('recent.stopped'), spent > 0 && dollars(spent), row.early && row.sprt?.verdict && t('recent.sprt')].filter(Boolean).join(' · ')}</small>
                </span>
                <span className={row.score[1] > row.score[0] ? 'won' : undefined}>{b.name}</span>
                <img src={playerFigure(b)} alt="" width="360" height="480" loading="lazy" />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The champions download_masters.py knows that are not on disk yet: one click fetches their games. */
function MoreLegends({ missing, onAdded }: { missing: { id: string; name: string }[]; onAdded: (data: MastersList) => void }) {
  const { t } = useTranslation('arena');
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  if (!missing.length) return null;
  async function add(id: string) {
    setBusy(id);
    setProblem(null);
    try { onAdded(await api('api/masters/download', { id })); } catch (error) { setProblem((error as Error).message); } finally { setBusy(null); }
  }
  return (
    <details className="arena-more-legends">
      <summary>{t('legends.more', { count: missing.length })}</summary>
      <p>{t('legends.source')}</p>
      <div>
        {missing.map(master => (
          <button key={master.id} type="button" className="button" disabled={!!busy} onClick={() => void add(master.id)}>
            {busy === master.id ? t('legends.downloading') : master.name}
          </button>
        ))}
      </div>
      {problem && <p role="alert">{problem}</p>}
    </details>
  );
}
