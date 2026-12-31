import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usePosition } from '../../hooks/useChess';
import { usePlanning } from '../../hooks/usePlanning';
import { useSounds } from '../../hooks/useSounds';
import { useNarration } from '../../hooks/useNarration';
import { api } from '../../lib/api';
import { finishMove, rememberMove } from '../../lib/returnMove';
import type { PlaySave } from '../../lib/storage';
import type { Move } from '../../types';
import { ChessBoard } from '../ChessBoard';

export interface Moment {
  goal: 'defend' | 'finish';
  fen: string;
  played: string;
  choices: Record<string, string>;
  answers: string[];
  replies: Record<string, Move>;
}

// Separate from the full engine report so a long game or an unavailable engine never blocks practice.
const cache = new WeakMap<PlaySave, { moment: Moment | null }>();

/** The turn where mate was on the board, if the finished game had one. Asked for while `on`. */
export function useMoment(game: PlaySave, on: boolean): Moment | null {
  const [moment, setMoment] = useState<Moment | null>(null);
  useEffect(() => {
    const saved = cache.get(game);
    setMoment(saved?.moment ?? null);
    if (!on || saved || !game.moves.length) return;
    const request = new AbortController();
    api<{ moment: Moment | null }>('api/played/moment', {
      initialFen: game.initialFen, moves: game.moves.map(m => m.uci), playerColor: game.playerColor,
    }, request.signal).then(result => {
      if (request.signal.aborted) return;
      cache.set(game, result);
      if (result.moment) rememberMove(game);
      else finishMove(game);
      setMoment(result.moment);
    }).catch(() => { /* Optional on older servers. */ });
    return () => request.abort();
  }, [game, on]);
  return moment;
}

// A sandbox for one decision. No game writes, hints or solution views affect the original score.
export function SecondChance({ moment, onBack, onSolved }: { moment: Moment; onBack: () => void; onSolved?: () => void }) {
  const { t } = useTranslation('play');
  const { speak, stop } = useNarration();
  const sounds = useSounds('lesson');
  const back = useRef<HTMLButtonElement>(null);
  const [line, setLine] = useState<Move[]>([]);
  const [hint, setHint] = useState(false);
  const { board, current, error } = usePosition(moment.fen, line);
  const planning = usePlanning(board);
  const title = t(`turning.${moment.goal}`);
  const played = moment.choices[moment.played];
  const prompt = moment.goal === 'defend'
    ? t('turning.threat', { move: played, reply: moment.replies[moment.played].san })
    : t('turning.chance', { move: played });
  const solved = line.length > 0 && moment.answers.includes(line[0].uci);
  const feedback = !line.length ? prompt : solved ? t(moment.goal === 'defend' ? 'turning.saved' : 'turning.mated')
    : line[1] ? t('turning.allows', { move: line[0].san, reply: line[1].san }) : t('turning.another');
  useEffect(() => { back.current?.focus(); }, []);
  useEffect(() => { speak({ narration: line.length ? feedback : title }); }, [speak, line, feedback, title]);

  function tryMove(uci: string) {
    if (line.length || !current || !moment.choices[uci]) return;
    const reply = moment.replies[uci];
    setLine([{ uci, san: moment.choices[uci] }, ...(reply ? [reply] : [])]);
    setHint(false);
    if (moment.answers.includes(uci)) {
      onSolved?.();
      sounds.correct();
    } else sounds.wrong();
  }

  return <section className="turning-point" aria-labelledby="moment-title">
    <header>
      <button type="button" ref={back} className="text-button" onClick={onBack}>{t('turning.back')}</button>
      <h2 id="moment-title">{title}</h2>
    </header>
    <div className="turning-board">
      <ChessBoard board={board} planning={planning} flipped={moment.fen.split(' ')[1] === 'b'}
        movable={line.length || !current ? false : 'turn'} busy={!current} onMove={tryMove}
        lastMove={line.at(-1)?.uci ?? null} bestMove={hint ? moment.answers[0] : null} />
    </div>
    <div className="turning-notes">
      <p role="status" data-kind={line.length ? solved ? 'best' : 'miss' : undefined}>{error ?? feedback}</p>
      <div className="turning-actions">
        {line.length ? <button type="button" className="button" onClick={() => { stop(); setLine([]); }}>{t('turning.again')}</button>
          : <button type="button" className="button" aria-pressed={hint} onClick={() => setHint(!hint)}>{t('turning.hint')}</button>}
        <button type="button" className="text-button" onClick={() => speak({ narration: feedback })}>{t('turning.listen')}</button>
      </div>
    </div>
  </section>;
}
