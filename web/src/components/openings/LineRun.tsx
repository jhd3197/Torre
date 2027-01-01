// One line played on the big board: with an arrow and the reason for each move, or from memory. The opponent's
// moves come by themselves. Learning an opening strings these together.
import { useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { ChessBoard } from '../ChessBoard';
import type { MascotPose } from '../Reward';
import { fetchPosition, usePosition } from '../../hooks/useChess';
import { useNarration } from '../../hooks/useNarration';
import { usePlanning } from '../../hooks/usePlanning';
import { useSounds } from '../../hooks/useSounds';
import { START_FEN } from '../../lib/format';
import { sanText } from '../../lib/notation';
import { isMine, withNumber, type CourseLine } from '../../lib/openingCourse';
import type { Color } from '../../types';
import { LessonFooter, type FooterAction } from '../../pages/LessonsPage/LessonChrome';
import { TeacherRow, type BubbleTone } from '../../pages/LessonsPage/TeacherRow';

const ANSWER_MS = 620, FIRST_MS = 950;

interface Said { pose: MascotPose; tone?: BubbleTone; tag?: ReactNode; text: ReactNode }

export function LineRun({ side, line, figure, reason, guided, tag, end, onOver }: {
  side: Color;
  line: CourseLine;
  /** The opening's picture, beside the board on a wide screen. */
  figure: string;
  reason: (ply: number) => string;
  /** With arrows and reasons; otherwise from memory. */
  guided: boolean;
  /** Heads the first thing Rooky says. */
  tag?: ReactNode;
  /** What is said and done once the line is on the board. */
  end: Said & { next: FooterAction; also?: FooterAction[] };
  /** The line was played to its end: at which plies the player went wrong or asked for help. */
  onOver: (missed: number[]) => void;
}) {
  const { t } = useTranslation('openings');
  const { t: tLesson } = useTranslation('lessons');
  const sounds = useSounds(), coach = useNarration();
  const { moves, from } = line;
  const [ply, setPly] = useState(from);
  const [wrong, setWrong] = useState<string | null>(null);
  const [help, setHelp] = useState(0);
  const missed = useRef(new Set<number>());
  const own = moves.slice(from, ply).filter((_, i) => isMine(side, from + i)).length;
  const { board, current, error } = usePosition(START_FEN, useMemo(() => moves.slice(0, ply), [moves, ply]));
  const planning = usePlanning(board);
  const over = ply >= moves.length, mine = !over && isMine(side, ply), expected = moves[ply];

  const done = useEffectEvent(() => { if (!guided) sounds.complete(); onOver([...missed.current]); });
  useEffect(() => { if (over) done(); }, [over]);
  // The next positions are asked for early, so no move waits for the server.
  useEffect(() => {
    for (const ahead of [1, 2]) {
      if (ply + ahead <= moves.length) void fetchPosition(START_FEN, moves.slice(0, ply + ahead).map(move => move.uci)).catch(() => { /* asked for again when it is its turn */ });
    }
  }, [moves, ply]);
  const advance = useEffectEvent(() => { sounds.move(moves[ply].san); setPly(ply + 1); });
  useEffect(() => {
    if (over || mine || !current) return;
    const timer = setTimeout(() => advance(), ply === from ? FIRST_MS : ANSWER_MS);
    return () => clearTimeout(timer);
  }, [over, mine, current, ply, from]);

  function play(uci: string) {
    if (!mine || !current) return;
    coach.stop();
    if (uci !== expected.uci) {
      sounds.wrong();
      missed.current.add(ply);
      setWrong(uci);
      return;
    }
    sounds.move(expected.san);
    setWrong(null);
    setHelp(0);
    setPly(ply + 1);
  }
  function ask() {
    missed.current.add(ply);
    setWrong(null);
    setHelp(help + 1);
  }

  const show = mine && (guided || !!wrong || help > 1);
  const move = expected && <Trans t={t} i18nKey="learn.play" values={{ move: expected.san }} components={{ strong: <strong /> }} />;
  const last = moves[ply - 1];
  function say(): Said {
    if (error) return { pose: 'confused', tone: 'bad', text: error };
    if (over) return end;
    if (!mine) return { pose: 'neutral', tag: ply === from ? tag : undefined, text: ply === from ? t('learn.watch') : t('learn.good') };
    if (wrong) return { pose: 'confused', tone: 'bad', tag: t('learn.notThis'), text: <>{move} {reason(ply)}</> };
    if (help > 1) return { pose: 'pointer', tone: 'hint', text: <>{move} {reason(ply)}</> };
    if (help) return { pose: 'idea', tone: 'hint', text: reason(ply) };
    if (guided) return { pose: 'pointer', tag: ply <= from + 1 ? tag : undefined, text: <>{move} {reason(ply)}</> };
    return {
      pose: 'thinking', tag: ply <= from + 1 ? tag : undefined,
      text: last ? <Trans t={t} i18nKey="learn.ask" values={{ move: withNumber(last.san, ply - 1) }} components={{ strong: <strong /> }} /> : t('learn.askFirst'),
    };
  }
  const said = say();
  return (
    <>
      <div className="lesson-stage">
        <div className="lesson-board">
          <ChessBoard board={board} flipped={side === 'black'} planning={planning} movable={mine && current ? side : false} onMove={play}
            lastMove={last?.uci ?? null} bestMove={show ? expected.uci : null}
            annotations={help === 1 && mine ? [{ from: expected.uci.slice(0, 2), to: expected.uci.slice(0, 2) }] : []} />
        </div>
        <aside className="lesson-aside" aria-live="polite">
          <TeacherRow pose={said.pose} tone={said.tone} tag={said.tag} speaking={coach.speaking} onListen={text => coach.speak({ narration: text })}>
            {said.text}
          </TeacherRow>
          <ol className="line-moves" aria-label={t('learn.moves')}>
            {moves.slice(0, ply).map((one, i) => <li key={i} className={isMine(side, i) ? 'mine' : undefined}>{i % 2 ? sanText(one.san) : withNumber(sanText(one.san), i)}</li>)}
          </ol>
          <img key={own} className={own ? 'line-figure hop' : 'line-figure'} src={figure} alt="" width="192" height="192" />
        </aside>
      </div>
      <LessonFooter tone={over ? 'correct' : 'neutral'} primary={over ? end.next : { label: tLesson('play.makeMove'), disabled: true }} secondary={over ? end.also : []}
        hint={over || guided ? undefined : {
          label: t(help ? 'learn.show' : 'learn.hint'), word: t(help ? 'learn.show' : 'learn.hint'), used: help, total: 2, onClick: ask, disabled: !mine || !current || !!wrong || help > 1,
        }} />
    </>
  );
}
