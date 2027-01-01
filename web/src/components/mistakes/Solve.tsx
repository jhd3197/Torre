// One position from your own games: your move is on the board as an arrow, and you look for a better one. The answer
// says why in a sentence or two, and both moves can be shown on the board.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { ChessBoard } from '../ChessBoard';
import { ExplainMove } from '../CoachExplain';
import { PageTools } from '../PageTools';
import type { MascotPose } from '../Reward';
import { RookSpeaker } from '../RookSpeaker';
import { DemoBoard, Ground } from '../weakness/Ground';
import { usePosition } from '../../hooks/useChess';
import { usePhone } from '../../hooks/usePhone';
import { usePlanning } from '../../hooks/usePlanning';
import { useSounds } from '../../hooks/useSounds';
import { api } from '../../lib/api';
import { gradeIcon, type Grade } from '../../lib/grades';
import { sanText } from '../../lib/notation';
import { replayBoards } from '../../lib/replayBoard';
import { gamePath, lessonPath } from '../../lib/routes';
import { motionReduced } from '../../lib/settings';
import { useGameData, useToast } from '../../state/AppData';
import type { DrillAnswer, DrillDeck, LessonMark, Move } from '../../types';
import { ChanceBar } from './ChanceBar';
import { askWords, betterWords, playedWords, sideOf, tellingReply, type Run } from './row';
import { RowLine } from './RowLine';

const NO_MOVES: Move[] = [];
const LOOK = 1100; // ms a move that fails stays on the board before the better one takes its place
const REPLY = 800; // ms before the answer to your old move is drawn

/** The answer, and the move it is about. */
type Tried = DrillAnswer & { move: string };

const threat = (uci: string): LessonMark => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), threat: true });

export function Solve({ deck, run, onNext }: { deck: DrillDeck; run: Run; onNext: (next: DrillDeck) => void }) {
  const { t } = useTranslation('train');
  const toast = useToast();
  const sounds = useSounds();
  const phone = usePhone();
  const location = useLocation();
  const { engineAvailable } = useGameData();
  const card = deck.card!, side = sideOf(card), lesson = card.source === 'lesson';
  const [answer, setAnswer] = useState<Tried | null>(null);
  const [busy, setBusy] = useState(false);
  // What the board shows from the position on: nothing, the move just tried, the better one, or the one from the game.
  const [shown, setShown] = useState<'position' | 'tried' | 'better' | 'played'>('position');
  const [line, setLine] = useState<Move[]>(NO_MOVES);
  const [replied, setReplied] = useState(false);
  const next = useRef<HTMLButtonElement>(null);

  const { board, error } = usePosition(card.fen, NO_MOVES);
  const after = useMemo(() => (line.length ? replayBoards(line, null, null, card.fen).at(-1)! : null), [line, card.fen]);
  const position = after ?? board;
  const planning = usePlanning(position);

  const show = (what: 'better' | 'played', from = answer) => {
    if (!from) return;
    setShown(what);
    setReplied(false);
    setLine(what === 'played' ? [{ uci: card.played_uci!, san: card.played! }]
      : [from.correct ? { uci: from.move, san: from.san } : { uci: from.best, san: from.best_san }]);
  };

  async function play(uci: string) {
    if (answer || busy) return;
    setBusy(true);
    setShown('tried');
    setLine([{ uci, san: uci }]);
    try {
      const result: Tried = { ...await api<DrillAnswer>('api/drills/answer', { id: card.id, move: uci, ...run }), move: uci };
      if (result.correct) sounds.correct(); else sounds.wrong();
      setAnswer(result);
      if (result.correct) show('better', result);
    } catch (e) {
      setShown('position');
      setLine(NO_MOVES);
      toast((e as Error).message);
    } finally { setBusy(false); }
  }

  // A move that fails is on the board for a moment. Then the better one is played.
  useEffect(() => {
    if (!answer) return;
    next.current?.focus({ preventScroll: true });
    if (answer.correct) return;
    const timer = setTimeout(() => show('better', answer), motionReduced() ? 0 : LOOK);
    return () => clearTimeout(timer);
  }, [answer]); // eslint-disable-line react-hooks/exhaustive-deps
  const reply = shown === 'played' && answer ? tellingReply(answer) : null;
  useEffect(() => {
    if (!reply) return;
    const timer = setTimeout(() => setReplied(true), motionReduced() ? 0 : REPLY);
    return () => clearTimeout(timer);
  }, [reply]);

  const landed = line.at(-1)?.uci ?? null;
  const grade: Grade | null = shown === 'played' ? card.class ?? null
    : shown === 'better' ? (answer?.correct && answer.verdict === 'good' ? 'good' : 'best')
    : shown === 'tried' && answer && !answer.correct ? (answer.verdict === 'line' ? 'miss' : answer.verdict as Grade) : null;
  const before = card.win_before, now = shown === 'better' ? (answer?.verdict === 'mate' ? 100 : answer?.correct ? answer.win ?? before : before)
    : shown === 'tried' ? answer?.win ?? card.win_after : card.win_after;

  const again = deck.row.find(place => place.id === card.id)?.status === 'missed';
  const words = !answer ? shown === 'tried' ? [t('said.checking')] : askWords(card, again, t)
    : shown === 'tried' ? [t('said.no')] : shown === 'played' ? playedWords(card, answer, t) : betterWords(card, answer, t);
  const pose: MascotPose = !answer ? shown === 'tried' ? 'magnify' : 'point-board' : answer.correct ? 'clap' : shown === 'tried' ? 'thinking' : 'idea';
  const row = <RowLine row={answer?.next.row ?? deck.row} now={card.id} faces={phone} />;
  const place = lesson ? card.lesson_title : card.opponent ? t('moment', { move: card.move_number, opponent: card.opponent }) : t('momentNoName', { move: card.move_number });

  return (
    <Ground className="is-solving"
      board={
        <DemoBoard live caption={<>
          {/* The review shows the answer, so the way there opens after it. */}
          {!lesson && answer ? <Link to={gamePath(card.game_id!, card.ply)} state={{ fromCoach: true, returnTo: location.pathname + location.search }}>{place}</Link> : <span>{place}</span>}
          {before != null && now != null && <ChanceBar before={before} now={now} />}
        </>}>
          <ChessBoard board={position} flipped={side === 'black'} planning={planning} busy={busy} onMove={play}
            movable={answer || line.length || !engineAvailable ? false : 'turn'} lastMove={landed}
            annotations={shown === 'position' && !line.length && card.played_uci ? [threat(card.played_uci)] : reply && replied ? [threat(reply)] : []}
            gradeMark={grade && landed ? { square: landed.slice(2, 4), grade } : null} />
        </DemoBoard>
      }
      line={phone ? <PageTools>{row}</PageTools> : row}>
      <RookSpeaker lines={words} pose={pose} size={150} />
      {(error || !engineAvailable) && <p className="solve-note" role="status">{error ?? t('noEngine')}</p>}
      <div className="solve-answer">
        {!answer && card.played_uci && engineAvailable && (
          // Giving up counts as playing the same move again.
          <button type="button" className="button" disabled={busy} onClick={() => void play(card.played_uci!)}>{t('show')}</button>
        )}
        {answer && !lesson && card.played_uci && (
          <div className="solve-moves" role="group" aria-label={t('moves.label')}>
            {([['better', 'best', answer.correct ? answer.san : answer.best_san], ['played', card.class ?? 'miss', card.played!]] as const).map(([what, icon, san]) => (
              <button key={what} type="button" aria-pressed={shown === what} data-tip={t(`moves.${what}`)} onClick={() => show(what)}>
                <img src={gradeIcon(icon)} alt="" width="24" height="24" /><span className="sr-only">{t(`moves.${what}`)}</span> {sanText(san)}
              </button>
            ))}
          </div>
        )}
        {answer && <div className="ground-actions">
          <button ref={next} type="button" className="button primary" onClick={() => onNext(answer.next)}>{t(answer.next.card ? 'next' : 'finish')}</button>
          {lesson && card.lesson && <Link className="button" to={lessonPath(card.lesson)}>{t('lesson')}</Link>}
        </div>}
        {answer?.played && <ExplainMove fen={card.fen} move={answer.played} />}
      </div>
    </Ground>
  );
}
