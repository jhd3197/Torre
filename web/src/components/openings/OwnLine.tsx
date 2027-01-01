// /openings/own: a line of the player's own, played for both sides on the board or pasted as text.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { ChessBoard } from '../ChessBoard';
import { PuzzleFrame } from '../puzzles/PuzzleStage';
import { usePosition } from '../../hooks/useChess';
import { useNarration } from '../../hooks/useNarration';
import { usePageTitle } from '../../hooks/usePageTitle';
import { usePlanning } from '../../hooks/usePlanning';
import { useSounds } from '../../hooks/useSounds';
import { api } from '../../lib/api';
import { START_FEN } from '../../lib/format';
import { sanText } from '../../lib/notation';
import { isMine, numbered, played, readLine, withNumber, type OpeningDeck } from '../../lib/openingCourse';
import { openingPath } from '../../lib/routes';
import { useToast } from '../../state/AppData';
import type { Color, Move } from '../../types';
import { LessonFooter } from '../../pages/LessonsPage/LessonChrome';
import { TeacherRow } from '../../pages/LessonsPage/TeacherRow';

export function OwnLine({ onDeck }: { onDeck: (deck: OpeningDeck) => void }) {
  const { t } = useTranslation('openings');
  const navigate = useNavigate(), toast = useToast();
  const sounds = useSounds(), coach = useNarration();
  const [color, setColor] = useState<Color>('white');
  const [moves, setMoves] = useState<Move[]>([]);
  const [broken, setBroken] = useState(false);
  const [busy, setBusy] = useState(false);
  const { board, current } = usePosition(START_FEN, moves);
  const planning = usePlanning(board);
  const mine = moves.some((_, ply) => isMine(color, ply));
  usePageTitle({ title: t('own.new') });

  function play(uci: string) {
    const line = played(moves, uci);
    if (!line) return;
    sounds.move(line.at(-1)!.san);
    setBroken(false);
    setMoves(line);
  }
  function paste(text: string) {
    const read = readLine(text);
    setBroken(!read.whole);
    if (read.moves.length) setMoves(read.moves);
  }
  async function save() {
    setBusy(true);
    try {
      const { next } = await api<{ next: OpeningDeck }>('api/openings/lines', { color, line: numbered(moves.map(move => move.san)) });
      onDeck(next);
      toast(t('own.saved'));
      navigate(openingPath());
    } catch (e) { toast((e as Error).message); setBusy(false); }
  }

  return (
    <PuzzleFrame title={t('own.new')} exit={{ label: t('learn.exit'), to: openingPath() }}>
      <div className="lesson-stage">
        <div className="lesson-board">
          <ChessBoard board={board} flipped={color === 'black'} planning={planning} movable={current ? 'turn' : false} onMove={play} lastMove={moves.at(-1)?.uci ?? null} />
        </div>
        <aside className="lesson-aside own-line">
          <TeacherRow pose="host" speaking={coach.speaking} onListen={text => coach.speak({ narration: text })}>{t('own.how')}</TeacherRow>
          <fieldset>
            <legend>{t('own.side')}</legend>
            {(['white', 'black'] as const).map(side => <label key={side}><input type="radio" name="own-side" checked={color === side} onChange={() => setColor(side)} />{t(`color.${side}`)}</label>)}
          </fieldset>
          <ol className="line-moves" aria-label={t('learn.moves')}>
            {moves.map((one, i) => <li key={i} className={isMine(color, i) ? 'mine' : undefined}>{i % 2 ? sanText(one.san) : withNumber(sanText(one.san), i)}</li>)}
          </ol>
          <details className="own-paste">
            <summary>{t('own.paste')}</summary>
            <input aria-label={t('own.paste')} autoComplete="off" spellCheck={false} placeholder="1. e4 e5 2. Nf3" aria-invalid={broken || undefined} onChange={event => paste(event.target.value)} />
            {broken && <p role="alert">{t('own.broken')}</p>}
          </details>
        </aside>
      </div>
      <LessonFooter primary={{ label: t('own.save'), onClick: () => void save(), disabled: !mine || busy }}
        secondary={[{ label: t('own.undo'), onClick: () => setMoves(moves.slice(0, -1)), disabled: !moves.length }]} />
    </PuzzleFrame>
  );
}
