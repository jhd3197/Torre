// A short, reversible exercise. Its variations never touch the saved game, awards,
// or the bot's history. A different first move is judged separately at fixed depth.
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { judgeMove, usePosition } from '../../hooks/useChess';
import { usePlanning } from '../../hooks/usePlanning';
import { primeMoveSound, useSounds } from '../../hooks/useSounds';
import { describeEval, scoreLabel } from '../../lib/format';
import { whyItFails } from '../../lib/whyItFails';
import type { Color, EngineLine, Move } from '../../types';
import { ChessBoard } from '../ChessBoard';
import { sanText } from '../../lib/notation';

export interface ReviewPoint {
  fen: string; san: string; played: string; line: EngineLine; answer?: EngineLine;
}

function variation(uci: string[], moves: string[]): Move[] {
  return uci.slice(0, moves.length).map((move, i) => ({ uci: move, san: moves[i] }));
}

interface Attempt {
  moves: Move[];
  kind: 'best' | 'played' | 'alternative' | 'miss';
  feedback: string;
}

export function TurningPoint({ point, color, name, onBack }: {
  point: ReviewPoint; color: Color; name: string; onBack: () => void;
}) {
  const { t } = useTranslation('play');
  const { t: lessons } = useTranslation('lessons');
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  // Two plies at a time. Only the engine's reply is supplied between decisions.
  const [offset, setOffset] = useState(0);
  const [step, setStep] = useState(0);
  const [hint, setHint] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const back = useRef<HTMLButtonElement>(null);
  const request = useRef<AbortController | null>(null);
  const line = variation(point.line.uci, point.line.moves);
  const prefix = line.slice(0, offset);
  const shown = prefix.concat(attempt?.moves.slice(0, step) ?? []);
  const { board, current, error } = usePosition(point.fen, shown);
  const plan = usePlanning(board);
  const sounds = useSounds();
  useEffect(() => {
    back.current?.focus();
    return () => request.current?.abort();
  }, []);

  const best = line.slice(offset);
  const played = [{ san: point.san, uci: point.played },
    ...(point.answer ? variation(point.answer.uci, point.answer.moves) : [])];
  const original = t('turning.played', { san: point.san });
  const why = point.answer ? t('turning.reply', { move: point.answer.moves[0], evaluation: describeEval(point.answer) }) : original;
  const moveNumber = String(Number(point.fen.split(' ')[5]) + offset / 2) + (color === 'black' ? '...' : '.');

  function show(next: Attempt | null) {
    setAttempt(next);
    setStep(next ? 1 : 0);
    setHint(false);
    setFailed(false);
    plan.clear();
  }

  async function tryMove(uci: string) {
    if (!current || !board || pending || attempt) return;
    primeMoveSound();
    sounds.drop(board.pieces, uci);
    if (uci === best[0].uci) {
      show({ kind: 'best', moves: best, feedback: t('turning.correct', { move: best[0].san }) });
      sounds.correct();
    } else if (!offset && uci === point.played) {
      show({ kind: 'played', moves: played, feedback: why });
    } else {
      setPending(uci);
      setFailed(false);
      const abort = new AbortController();
      request.current = abort;
      try {
        const result = await judgeMove(point.fen, prefix, uci, best[0].uci, abort.signal);
        if (abort.signal.aborted) return;
        const good = result.verdict === 'good';
        const moves = variation(result.uci, result.line);
        show({ kind: good ? 'alternative' : 'miss', moves: moves[0]?.uci === uci ? moves : [{ uci, san: uci }],
          feedback: good ? t('turning.alternative') : whyItFails(lessons, result, name) });
        if (good) sounds.correct();
      } catch {
        if (!abort.signal.aborted) setFailed(true);
      } finally {
        if (!abort.signal.aborted) setPending(null);
      }
    }
  }

  return <section className="turning-point" aria-labelledby="turning-title">
    <header>
      <button type="button" ref={back} className="text-button" onClick={onBack}>‹ {t('turning.back')}</button>
      <h2 id="turning-title">{t('turning.title')} · {moveNumber} {offset ? '?' : sanText(point.san)}</h2>
    </header>
    <div className="turning-board">
      <ChessBoard board={board} planning={plan} flipped={color === 'black'}
        movable={attempt ? false : color} busy={!current || !!pending} onMove={tryMove}
        placing={pending} lastMove={current ? shown.at(-1)?.uci : null}
        bestMove={hint && !pending ? best[0].uci : null} />
    </div>
    <div className="turning-notes">
      <p role="status" data-kind={attempt?.kind}>
        {error || failed ? t('turning.failure') : pending ? t('turning.thinking') : attempt?.feedback
          ?? (offset ? t('turning.continue', { move: prefix[offset - 1].san }) : t('turning.find', { san: point.san }))}
      </p>
      {attempt && <div className="turning-line" aria-label={t('turning.line')} role="group">
        <button type="button" aria-pressed={step === 0} onClick={() => setStep(0)}>{t('turning.before')}</button>
        {attempt.moves.map((move, i) => (
          <button type="button" key={i} aria-pressed={step === i + 1} onClick={() => {
            setStep(i + 1);
            if (step !== i + 1) sounds.move(move.san);
          }}>{sanText(move.san)}</button>
        ))}
      </div>}
      {attempt && !offset && point.answer && <p className="turning-score">{t('turning.evaluation', {
        before: scoreLabel(point.line), after: scoreLabel(point.answer), san: point.san,
      })}</p>}
      <div className="turning-actions">
        {attempt?.kind === 'best' && best.length >= 3 && <button type="button" className="button primary"
          onClick={() => { sounds.move(best[1].san); setOffset(offset + 2); show(null); }}>{t('turning.next')}</button>}
        {attempt
          ? <button type="button" className="button" onClick={() => show(null)}>{t('turning.again')}</button>
          : <button type="button" className="button" aria-pressed={hint} disabled={!!pending} onClick={() => setHint(!hint)}>{t('turning.hint')}</button>}
        {offset > 0 && <button type="button" className="button" disabled={!!pending}
          onClick={() => { setOffset(0); show(null); }}>{t('turning.restart')}</button>}
        {!offset && attempt?.kind !== 'played' && <button type="button" className="button" disabled={!!pending}
          onClick={() => show({ kind: 'played', moves: played, feedback: why })}>{original}</button>}
        {attempt?.kind !== 'best' && <button type="button" className="button" disabled={!!pending}
          onClick={() => show({ kind: 'best', moves: best, feedback: describeEval(point.line) })}>{t('turning.show')}</button>}
      </div>
    </div>
  </section>;
}
