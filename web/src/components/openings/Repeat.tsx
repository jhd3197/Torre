// /openings/repeat: the moves that are due, one position each; ?new=1 also asks the new ones from the player's own
// games and lines. What went wrong is asked once more at the end, which the schedule does not count twice.
import { useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { ChessBoard } from '../ChessBoard';
import { PuzzleFrame } from '../puzzles/PuzzleStage';
import { Mascot, type MascotPose } from '../Reward';
import { Tally, XpMark } from '../XpMark';
import { Place } from '../story/Place';
import { usePosition } from '../../hooks/useChess';
import { useNarration } from '../../hooks/useNarration';
import { usePageTitle } from '../../hooks/usePageTitle';
import { usePlanning } from '../../hooks/usePlanning';
import { refreshProfile } from '../../hooks/useProfile';
import { useSounds } from '../../hooks/useSounds';
import { api } from '../../lib/api';
import { relativeTime, START_FEN } from '../../lib/format';
import { sanText } from '../../lib/notation';
import { courseOf, readLine, reasonFor, withNumber, type OpeningAnswer, type OpeningCard, type OpeningDeck } from '../../lib/openingCourse';
import { openingFamilyArt } from '../../lib/art';
import { OPENING_STORIES } from '../../data/openings';
import { openingName } from '../../lib/openingNames';
import { openingPath } from '../../lib/routes';
import { useToast } from '../../state/AppData';
import type { Move } from '../../types';
import { LessonFooter } from '../../pages/LessonsPage/LessonChrome';
import { TeacherRow, type BubbleTone } from '../../pages/LessonsPage/TeacherRow';

const NONE: Move[] = [];
/** How long the position stands before the opponent's last move comes. */
const LAST_MS = 500;
const MOST_BARS = 24;

interface Asked { card: OpeningCard; best: string; best_san: string }

export function Repeat({ deck, onDeck }: { deck: OpeningDeck; onDeck: (deck: OpeningDeck) => void }) {
  const { t } = useTranslation('openings');
  const [params] = useSearchParams();
  const fresh = params.get('new') === '1';
  const waiting = deck.due + (fresh ? deck.new : 0);
  // The number asked today is fixed when the screen opens; the deck itself moves on with every answer.
  const [total] = useState(waiting);
  const [again, setAgain] = useState<Asked[]>([]);
  // How each move went the first time; one that was missed may come back from the server within the same sitting.
  const [first, setFirst] = useState<Record<string, boolean>>({});
  const [answer, setAnswer] = useState<{ correct: boolean; best: string; best_san: string; now?: OpeningAnswer } | null>(null);
  const [turn, setTurn] = useState(0);
  const [xp, setXp] = useState(0);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const sounds = useSounds(), coach = useNarration();
  usePageTitle({ title: t('repeat.title') });

  // The answered card stays on the board until "Next".
  const [held, setHeld] = useState<{ card: OpeningCard; repeat?: Asked } | null>(null);
  const coming = waiting > 0 && deck.card ? { card: deck.card } : again.length ? { card: again[0].card, repeat: again[0] } : null;
  const at = held ?? coming;
  const card = at?.card;
  const { moves, whole } = useMemo(() => readLine((card?.line ?? []).join(' ')), [card]);
  const lined = whole && moves.length > 0;
  const [landed, setLanded] = useState(false);
  const id = card?.id;
  useEffect(() => {
    setLanded(false);
    const timer = setTimeout(() => setLanded(true), LAST_MS);
    return () => clearTimeout(timer);
  }, [id, turn]);
  const shownMoves = useMemo(() => lined ? (landed ? moves : moves.slice(0, -1)) : NONE, [lined, landed, moves]);
  const { board, current, error } = usePosition(lined ? START_FEN : card?.fen ?? START_FEN, shownMoves, !!card);
  const planning = usePlanning(board);
  const last = lined ? moves.at(-1)! : null;
  const knock = useEffectEvent(() => { if (landed && last) sounds.move(last.san); });
  useEffect(() => knock(), [landed]);

  async function play(uci: string) {
    if (!at || !card || answer || busy) return;
    coach.stop();
    if (at.repeat) {
      const correct = uci === at.repeat.best;
      if (correct) sounds.correct(); else sounds.wrong();
      setHeld(at);
      setAnswer({ correct, best: at.repeat.best, best_san: at.repeat.best_san });
      return;
    }
    setBusy(true);
    try {
      const said = await api<OpeningAnswer>('api/openings/answer', { id: card.id, move: uci });
      if (said.correct) sounds.correct(); else sounds.wrong();
      setHeld(at);
      setAnswer({ correct: said.correct, best: said.best, best_san: said.best_san, now: said });
      setFirst(so => card.id in so ? so : { ...so, [card.id]: said.correct });
      setAgain(list => {
        const others = list.filter(one => one.card.id !== card.id);
        return said.correct ? others : [...others, { card, best: said.best, best_san: said.best_san }];
      });
      if (said.xp) { setXp(sum => sum + said.xp!); refreshProfile(); }
      onDeck(said.next);
    } catch (e) { toast((e as Error).message); }
    finally { setBusy(false); }
  }
  function next() {
    coach.stop();
    // A repeat that went wrong again goes to the end once more.
    if (held?.repeat) setAgain(list => answer?.correct ? list.slice(1) : [...list.slice(1), list[0]]);
    setHeld(null);
    setAnswer(null);
    setTurn(turn + 1);
  }

  const over = !at, asked = Object.keys(first).length, right = Object.values(first).filter(Boolean).length;
  const finish = useRef(false);
  useEffect(() => {
    if (over && !finish.current && asked) { finish.current = true; sounds.complete(); }
  }, [over, asked, sounds]);

  const opening = card && courseOf(card.color, card.line, deck.lines);
  const named = opening ? OPENING_STORIES[opening].name : card?.opening ? openingName(card.opening) : t('repeat.title');
  const why = card && answer && reasonFor(card.color, [...card.line, answer.best_san]);
  const strong = { strong: <strong /> };
  function say(): { pose: MascotPose; tone?: BubbleTone; tag?: ReactNode; text: ReactNode } {
    if (error) return { pose: 'confused', tone: 'bad', text: error };
    if (!answer) return {
      pose: 'thinking', tag: at?.repeat ? t('repeat.again') : undefined,
      text: last ? <Trans t={t} i18nKey="learn.ask" values={{ move: withNumber(last.san, moves.length - 1) }} components={strong} /> : t('learn.askFirst'),
    };
    const mine = answer.now?.played ?? [];
    const more = <>
      {why}
      {answer.now?.corrected && ` ${t('repeat.corrected')}`}
      {!why && mine.length > 0 && ` ${t('repeat.games', { moves: mine.map(one => `${sanText(one.san)} ×${one.count}`).join(', ') })}`}
    </>;
    return answer.correct
      ? { pose: 'thumbs-up', tone: 'good', tag: t('learn.good'), text: <>{more} {answer.now && t('repeat.returns', { when: relativeTime(answer.now.next_review) })}</> }
      : { pose: 'confused', tone: 'bad', tag: t('learn.notThis'), text: <><Trans t={t} i18nKey="repeat.best" values={{ move: answer.best_san }} components={strong} /> {more}</> };
  }

  let body;
  if (over) {
    body = (
      <>
        <Place category="openings" className="lesson-done opening-done">
          <Mascot pose={!asked ? 'sleepy' : right === asked ? 'trophy' : 'happy'} size={150} />
          <h2>{t(asked ? 'repeat.done' : 'repeat.nothing')}</h2>
          {asked > 0 && <p className="done-sub">{t('repeat.score', { right, count: asked })}</p>}
          {xp > 0 && <Tally icon={<XpMark size={34} />} label={t('learn.xp', { count: xp })}>+{xp}</Tally>}
          {deck.next_due && <p className="done-review">{t('room.back', { when: relativeTime(deck.next_due) })}</p>}
        </Place>
        <LessonFooter tone="correct" primary={{ label: t('repeat.leave'), to: openingPath() }} />
      </>
    );
  } else {
    const said = say();
    const ready = !!card && current && (landed || !lined);
    body = (
      <>
        <div className="lesson-stage">
          <div className="lesson-board">
            <ChessBoard board={board} flipped={card!.color === 'black'} planning={planning} movable={ready && !answer ? card!.color : false} onMove={uci => void play(uci)} busy={busy}
              lastMove={landed && last ? last.uci : null} bestMove={answer && !answer.correct ? answer.best : null}
              highlight={answer?.correct ? [answer.best.slice(0, 2), answer.best.slice(2, 4)] : []} />
          </div>
          <aside className="lesson-aside" aria-live="polite">
            <TeacherRow pose={said.pose} tone={said.tone} tag={said.tag} speaking={coach.speaking} onListen={text => coach.speak({ narration: text })}>{said.text}</TeacherRow>
            <ol className="line-moves" aria-label={t('learn.moves')}>
              {card!.line.map((san, i) => <li key={i}>{i % 2 ? sanText(san) : withNumber(sanText(san), i)}</li>)}
            </ol>
            {opening && <img key={turn} className="line-figure" src={openingFamilyArt(opening)} alt="" width="192" height="192" />}
          </aside>
        </div>
        <LessonFooter tone={!answer ? 'neutral' : answer.correct ? 'correct' : 'wrong'}
          primary={answer ? { label: t('learn.next'), onClick: next } : { label: t('repeat.move'), disabled: true }} />
      </>
    );
  }
  const bars = Math.min(total, MOST_BARS);
  return (
    <PuzzleFrame title={over ? t('repeat.title') : named} exit={{ label: t('learn.exit'), to: openingPath() }}
      middle={total > 0 && <div className="lesson-bars" role="img" aria-label={t('repeat.progress', { done: Math.min(asked, total), total })}>
        {Array.from({ length: bars }, (_, i) => <span key={i} className={i < asked / total * bars ? 'done' : ''} />)}
      </div>}
      end={xp > 0 && <Tally icon={<XpMark size={22} />} label={t('learn.xp', { count: xp })}>+{xp}</Tally>}>
      {body}
    </PuzzleFrame>
  );
}
