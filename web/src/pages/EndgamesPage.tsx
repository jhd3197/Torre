// /endgames: classic endings to play out against Stockfish (endgames.py). The next one stands in front, all of them
// are boards below; /endgames/:id plays one. The server judges every move and keeps what was completed.
import '../styles/_lesson-screen.scss';
import '../styles/_puzzles.scss';
import '../styles/_board-scene.scss';
import '../styles/_endgames.scss';
import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import { Chess } from 'chess.js';
import { useTranslation } from 'react-i18next';
import { Navigate, useParams, Link } from 'react-router-dom';
import { BoardScene, Squares } from '../components/BoardScene';
import { ChessBoard } from '../components/ChessBoard';
import { Confetti } from '../components/Confetti';
import { Glyph } from '../components/Glyph';
import { MiniBoard } from '../components/MiniBoard';
import { PuzzleFrame } from '../components/puzzles/PuzzleStage';
import { PawnButton } from '../components/StartButton';
import { Stuck } from '../components/Stuck';
import { usePosition } from '../hooks/useChess';
import { useNarration } from '../hooks/useNarration';
import { usePageTitle } from '../hooks/usePageTitle';
import { usePlanning } from '../hooks/usePlanning';
import { useSounds } from '../hooks/useSounds';
import { api } from '../lib/api';
import { sanText } from '../lib/notation';
import { withNumber } from '../lib/openingCourse';
import { endgamePath } from '../lib/routes';
import { useGameData, useToast } from '../state/AppData';
import type { Color, Move } from '../types';
import { LessonFooter } from './LessonsPage/LessonChrome';
import { TeacherRow } from './LessonsPage/TeacherRow';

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

const LAST_MOVES = 12;

export function EndgamesPage() {
  const { t } = useTranslation('endgames');
  const { id } = useParams();
  const [catalog, setCatalog] = useState<EndgameCatalog | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { document.body.dataset.page = 'endgames'; }, []);
  const load = useCallback(async () => {
    setError(null);
    try { setCatalog(await api<EndgameCatalog>('api/endgames')); } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  let body;
  if (error) body = <Stuck action={{ label: t('tryAgain'), onClick: load }}>{error}</Stuck>;
  else if (!catalog) body = <div className="endgame-room waiting" role="status" aria-label={t('loading')}><div className="scene-stage"><div className="board-scene endgames" /></div></div>;
  else if (id) {
    const { positions } = catalog, index = positions.findIndex(position => position.id === id);
    const others = [...positions.slice(index + 1), ...positions.slice(0, index)];
    body = index < 0 ? <Navigate to={endgamePath()} replace />
      : <EndgamePlay key={id} position={positions[index]} next={others.find(one => !one.completed)} onRecorded={load} />;
  } else body = <EndgameRoom catalog={catalog} />;
  return <section id="endgames" className="puzzles endgames" aria-label={t('page.label')}>{body}</section>;
}

const task = (t: ReturnType<typeof useTranslation<'endgames'>>['t'], { goal, color, moves }: Endgame) => t(`task.${goal}.${color}`, { count: moves });

function EndgameRoom({ catalog }: { catalog: EndgameCatalog }) {
  const { t } = useTranslation('endgames');
  const { positions, completed, total } = catalog;
  const open = positions.filter(position => !position.completed);
  // One that was tried comes before a new one; when all are done the first is offered again.
  const next = open.find(position => position.attempts > 0) ?? open[0];
  const front = next ?? positions[0];
  if (!front) return null;
  return (
    <div className="endgame-room">
      <div className="scene-stage">
        <BoardScene place="endgames" title={next ? next.title : t('allDone')}
          board={<Link className="framed" to={endgamePath(front.id)} aria-label={front.title}><MiniBoard fen={front.fen} flipped={front.color === 'black'} /></Link>}
          figure={<Winter />}>
          <p>{next ? task(t, next) : t('again')}</p>
          <Squares known={completed} total={total} label={t('progress', { done: completed, total })} />
          <div className="scene-go"><PawnButton to={endgamePath(front.id)}>{t('play')}</PawnButton></div>
        </BoardScene>
      </div>
      {GROUPS.map(group => {
        const mine = positions.filter(position => position.group === group);
        return mine.length > 0 && (
          <section key={group} className="endgame-group" aria-labelledby={`endgames-${group}`}>
            <h2 id={`endgames-${group}`}>{t(`groups.${group}`)}</h2>
            <ul>
              {mine.map(position => {
                const status = position.completed ? t('status.done', { count: position.best ?? position.moves }) : position.attempts ? t('status.tried', { count: position.attempts }) : '';
                return (
                  <li key={position.id}>
                    <Link to={endgamePath(position.id)} data-tip={`${task(t, position)} ${status}`.trim()}>
                      <span className="framed"><MiniBoard fen={position.fen} flipped={position.color === 'black'} />{position.completed && <Glyph name="check" />}</span>
                      <strong>{position.title}</strong>
                      <small>{t(`short.${position.goal}`)}{position.completed && <span className="sr-only">, {status}</span>}</small>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

/** What stands beside the board: the endgames are the snowy land of the Story map. */
function Winter() {
  return (
    <div className="scene-figure winter" aria-hidden="true">
      <img className="pine" src="art/story/endgames/pine.webp" alt="" width="224" height="224" />
      <img className="cabin" src="art/story/endgames/cabin.webp" alt="" width="320" height="320" />
      <img className="snowman" src="art/story/endgames/snowman.webp" alt="" width="224" height="224" />
    </div>
  );
}

function EndgamePlay({ position, next, onRecorded }: { position: Endgame; next?: Endgame; onRecorded: () => void }) {
  const { t } = useTranslation('endgames');
  const { t: tLesson } = useTranslation('lessons');
  const toast = useToast();
  const { engineAvailable } = useGameData();
  const sounds = useSounds(), coach = useNarration();
  const [moves, setMoves] = useState<Move[]>([]);
  const [result, setResult] = useState<EndgameMove | null>(null);
  const [busy, setBusy] = useState(false);
  const { board, current } = usePosition(position.fen, moves);
  const planning = usePlanning(board);
  usePageTitle({ title: position.title });
  const over = !!result && result.status !== 'playing', won = result?.status === 'success';

  async function play(uci: string) {
    if (busy || over || !current) return;
    coach.stop();
    const before = moves;
    const chess = new Chess(position.fen);
    for (const move of before) chess.move(move.uci);
    const played = [...before, { uci, san: chess.move(uci).san }];
    sounds.move(played.at(-1)!.san);
    setMoves(played);
    setBusy(true);
    try {
      const answer = await api<EndgameMove>('api/endgames/move', { id: position.id, moves: played.map(m => m.uci) });
      setResult(answer);
      if (answer.reply) setMoves([...played, { uci: answer.reply, san: answer.reply_san ?? '' }]);
      if (answer.status === 'success') sounds.complete();
      else if (answer.status === 'failed') sounds.wrong();
      else if (answer.reply_san) sounds.move(answer.reply_san);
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
  const left = t(position.goal === 'win' ? 'left.win' : 'left.draw', { count: position.moves - used });
  // Black begins some of them, and only the latest moves are shown.
  const first = position.color === 'black' ? 1 : 0, from = Math.max(0, moves.length - LAST_MOVES);
  const again = { label: t('actions.retry'), onClick: retry }, all = { label: t('actions.all'), to: endgamePath() };

  return (
    <PuzzleFrame title={position.title} exit={{ label: t('actions.all'), to: endgamePath() }}
      middle={<div className="lesson-bars" role="img" aria-label={left} data-tip={left}><span className="moves-used" style={{ '--used': used / position.moves } as CSSProperties} /></div>}>
      <div className="lesson-stage">
        <div className="lesson-board">
          <ChessBoard board={board} flipped={position.color === 'black'} planning={planning} lastMove={moves.at(-1)?.uci ?? null}
            movable={over || busy || !current || !engineAvailable ? false : position.color} onMove={play} busy={busy} />
        </div>
        <aside className="lesson-aside" aria-live="polite">
          {over && result
            ? <TeacherRow pose={won ? 'trophy' : 'sad'} tone={won ? 'good' : 'bad'} speaking={coach.speaking} onListen={text => coach.speak({ narration: text })}>
              {t(`result.${result.status}.${result.reason}`, { count: used })}
            </TeacherRow>
            : <TeacherRow pose={moves.length ? 'thinking' : 'pointer'} tag={t(`goal.${position.goal}.${position.color}`)} speaking={coach.speaking} onListen={text => coach.speak({ narration: text })}>
              {position.explain}
            </TeacherRow>}
          {!engineAvailable ? <p className="endgame-left">{t('noEngine')}</p> : !over && <p className="endgame-left">{left}</p>}
          <ol className="line-moves" aria-label={t('moves')}>
            {moves.slice(from).map((move, i) => {
              const ply = from + i + first, white = ply % 2 === 0;
              return <li key={from + i} className={(from + i) % 2 ? undefined : 'mine'}>{white || !i ? withNumber(sanText(move.san), ply) : sanText(move.san)}</li>;
            })}
          </ol>
          <img key={used} className={used ? 'line-figure hop' : 'line-figure'} src="art/story/endgames/snowman.webp" alt="" width="224" height="224" />
        </aside>
      </div>
      {won && <Confetti />}
      <LessonFooter tone={won ? 'correct' : over ? 'wrong' : 'neutral'}
        primary={won ? next ? { label: t('actions.next'), to: endgamePath(next.id) } : all : over ? used > 1 ? { label: t('lastMove'), onClick: rewind } : again : { label: tLesson('play.makeMove'), disabled: true }}
        secondary={won || (over ? used > 1 : moves.length > 0) ? [{ ...again, disabled: busy }] : []} />
    </PuzzleFrame>
  );
}
