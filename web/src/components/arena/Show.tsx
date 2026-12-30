// A recorded match on the stage: it plays by itself, both players stand beside the board and say what they were
// thinking, and Rooky comments from the front.
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { TFunction } from 'i18next';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Cast, type Act } from './Cast';
import { MOMENT_ART } from './moments';
import { Bubble, SpeechLine, useSmallStage, type Speech } from './Speech';
import { StageBoard } from './StageBoard';
import { Theatre } from './Theatre';
import { Timeline } from './Timeline';
import { Confetti } from '../Confetti';
import { Mascot, type MascotPose } from '../Reward';
import { useShow, type Playback } from '../../hooks/useShow';
import { modelMaker, showFigure } from '../../data/bots';
import { commentText, markWatched, whiteShare, type MomentKind, type Show, type ShowCard, type ShowPlayer } from '../../lib/arenaShows';
import { sanText } from '../../lib/notation';
import { pieceSrc, usePieceSet } from '../../lib/pieces';
import { arenaShowPath } from '../../lib/routes';
import { motionReduced } from '../../lib/settings';
import { Glyph } from '../Glyph';
import type { Color, Grade, Impossible, LessonMark } from '../../types';

/** Grades worth a badge on the board while a match runs. */
const BADGES: Grade[] = ['brilliant', 'great', 'miss', 'mistake', 'blunder'];
const POSE: Record<MomentKind, MascotPose> = {
  random: 'shrug', promotion: 'starry', impossible: 'confused', blunder: 'facepalm', brilliant: 'starry', great: 'clap', mate: 'cheer', draw: 'relieved',
};

const useInView = (ref: { current: Element | null }) => {
  const [seen, setSeen] = useState(true);
  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => setSeen(entry.isIntersecting), { threshold: 0.3 });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [ref]);
  return seen;
};

/** The piece runs at the square it cannot reach and comes back; one that is there already shakes. */
function refuse(board: HTMLElement | null, { from, to }: Impossible) {
  const piece = from && board?.querySelector<HTMLElement>(`[data-square="${from}"] img`);
  if (!piece || !piece.animate || motionReduced()) return;
  const square = piece.parentElement!.offsetWidth;
  const right = to ? (to.charCodeAt(0) - from.charCodeAt(0)) * square * 0.6 : 0;
  const up = to ? (Number(from[1]) - Number(to[1])) * square * 0.6 : 0;
  piece.animate(right || up
    ? [{ transform: 'none', zIndex: 5 }, { transform: `translate(${right}px,${up}px)`, zIndex: 5, offset: 0.45 }, { transform: 'none', zIndex: 5 }]
    : [{ transform: 'none' }, { transform: 'rotate(-14deg)' }, { transform: 'rotate(14deg)' }, { transform: 'none' }],
  { duration: 560, easing: 'cubic-bezier(.3,.7,.3,1)' });
}

/** A captured piece that a model moved all the same comes back as a ghost. */
const LETTERS = { pawn: 'P', knight: 'N', bishop: 'B', rook: 'R', queen: 'Q', king: 'K' } as const;

const sideOf = (ply: number): Color => (ply % 2 ? 'white' : 'black');

function actOf(side: Color, play: Playback): Act {
  const { beat, ply, moment, reel: { show } } = play;
  if (beat.kind === 'open') return null;
  if (beat.kind === 'try') return sideOf(beat.ply) === side ? 'balk' : null;
  if (play.ended) return show.result === (side === 'white' ? '1-0' : '0-1') ? 'win' : null;
  if (sideOf(ply) !== side) return null;
  if (moment === 'brilliant' || moment === 'great' || moment === 'promotion') return 'shine';
  return moment ? 'slip' : 'move';
}

function speechOf({ beat, ply, attempt, quote, moment }: Playback, t: TFunction<['arena', 'board']>): Speech | null {
  if (beat.kind === 'open') return null;
  const side = sideOf(beat.kind === 'try' ? beat.ply : ply);
  if (attempt) {
    const piece = attempt.piece ? t(`arena:show.pieces.${attempt.piece}`) : '';
    return { side, refused: sanText(attempt.move), text: t(`arena:show.why.${attempt.why === 'gone' && !piece ? 'empty' : attempt.why}`, { piece }) };
  }
  if (moment === 'random') return { side, text: t('arena:show.randomNote') };
  return quote ? { side, text: quote, own: true } : null;
}

export function ShowStage({ show, title, next }: { show: Show; title: string; next?: ShowCard }) {
  const { t, i18n } = useTranslation(['arena', 'board']);
  const boardRef = useRef<HTMLDivElement>(null);
  const play = useShow(show, useInView(boardRef));
  const { reel, beat, at, ply, attempt, lines, ended, playing, moment, tried } = play;
  const small = useSmallStage();
  const speech = speechOf(play, t);
  const [white, black] = show.players;
  const board = reel.boards[ply], move = ply ? reel.moves[ply - 1] : null;
  const pieces = usePieceSet();
  const ghost = attempt?.why === 'gone' && attempt.piece && (board.turn === 'white' ? LETTERS[attempt.piece] : LETTERS[attempt.piece].toLowerCase());
  const grade = show.grades[ply];
  const winner = ended ? (show.result === '1-0' ? 'white' : show.result === '0-1' ? 'black' : null) : null;
  const marks: LessonMark[] = attempt?.to ? [{ from: attempt.from ?? attempt.to, to: attempt.to, threat: true }] : [];
  const ending = t(`arena:endings.${show.end.replace(/ /g, '_')}`);
  const opening = beat.kind === 'open';
  const piece = move?.san.match(/=([QRBN])/)?.[1];
  const momentName = moment && t(`arena:show.moments.${moment}`, { piece: piece ? t(`arena:show.pieces.${{ Q: 'queen', R: 'rook', B: 'bishop', N: 'knight' }[piece]}`) : '' });

  useEffect(() => { if (ended) markWatched(show.slug); }, [ended, show.slug]);
  useEffect(() => { if (attempt) refuse(boardRef.current, attempt); }, [attempt]);

  const onKey = (event: KeyboardEvent) => {
    if ((event.target as HTMLElement).closest('button, a, input, summary')) return;
    if (event.key === ' ') { event.preventDefault(); play.toggle(); }
  };
  /** Who made it, until it has something of its own to show: how often it tried what cannot be played. */
  const noteOn = (player: ShowPlayer, tries: number) => {
    if (tries) return <span className="cast-tries">{t('arena:show.impossible', { count: tries })}</span>;
    const maker = player.model && modelMaker(player.model);
    return <span>{!player.model ? t('arena:show.engine') : maker && !player.name.startsWith(maker) ? maker : t('arena:show.model')}</span>;
  };
  const cast = (side: Color) => {
    const index = side === 'white' ? 0 : 1, player = show.players[index];
    return (
      <Cast side={side} name={player.version ?? player.name} figure={showFigure(player)} act={actOf(side, play)} beat={at} wreath={winner === side}
        note={noteOn(player, tried[index])}>
        {!small && speech?.side === side && <Bubble speech={speech} />}
      </Cast>
    );
  };

  return (
    <section className="arena-hall" aria-label={title} data-light={speech?.side ?? winner ?? undefined} onKeyDown={onKey}>
      <Theatre closed={opening ? (playing ? 'opening' : 'shut') : null} stir={moment ? ply : null} front={<>
        {small && speech && !ended ? <SpeechLine speech={speech} face={showFigure(speech.side === 'white' ? white : black)} /> : (
          <div className="hall-line">
            <Mascot pose={moment ? POSE[moment] : opening || !playing ? 'wave' : 'neutral'} size={84} />
            <p>
              {ended ? <strong>{winner ? t('arena:show.won', { name: (winner === 'white' ? white : black).name, ending }) : t('arena:show.drawn', { ending })}</strong>
                : opening ? t('arena:show.versus', { white: white.name, black: black.name })
                : <>{move && <b>{Math.ceil(ply / 2)}{ply % 2 ? '.' : '…'} {sanText(move.san)}</b>} {commentText(reel, ply, lines)}</>}
            </p>
          </div>
        )}
        <div className="hall-deck">
          <button type="button" className="deck-play" aria-label={t(ended ? 'arena:show.again' : playing ? 'arena:show.pause' : 'arena:show.play')} onClick={play.toggle}>
            <Glyph name={ended ? 'again' : playing ? 'pause' : 'play'} size={36} />
          </button>
          <Timeline show={show} ply={ply} onSeek={play.seek} />
          {ended && next ? <Link className="button deck-next" to={arenaShowPath(next.slug)}>{t('arena:show.nextMatch')}</Link>
            : <button type="button" className="button deck-next" disabled={!play.hasMoment} onClick={play.jump}>{t('arena:show.nextMoment')}</button>}
          <button type="button" className="deck-small" aria-pressed={play.fast} aria-label={t('arena:show.fast')} onClick={() => play.setFast(on => !on)}>2×</button>
          <button type="button" className="deck-small" aria-pressed={play.sound} aria-label={t('arena:show.sound')} onClick={() => play.setSound(!play.sound)}>
            <Glyph name={play.sound ? 'sound' : 'mute'} size={26} />
          </button>
        </div>
      </>}>
        <div className="stage-floor">
          {cast('white')}
          <StageBoard share={whiteShare(show.evals[ply])} boardRef={boardRef} board={board} lastMove={move?.uci} annotations={marks}
            label={move ? t('arena:show.boardAfter', { move: `${Math.ceil(ply / 2)}${ply % 2 ? '.' : '…'} ${move.san}` }) : t('arena:show.boardStart')}
            squareOverlay={square => ghost && square === attempt.to && <img className="hall-ghost" src={pieceSrc(ghost, pieces)} alt="" />}
            gradeMark={beat.kind === 'move' && move && BADGES.includes(grade) ? { square: move.uci.slice(2, 4), grade } : null}>
            {momentName && (
              <div className={`hall-moment ${sideOf(ply)}`} key={ply}>
                <img src={MOMENT_ART[moment]} alt="" width="512" height="512" />
                <strong>{momentName}</strong>
              </div>
            )}
          </StageBoard>
          {cast('black')}
          {winner && <Confetti />}
        </div>
        {opening && <Title title={title} date={new Intl.DateTimeFormat(i18n.language, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(show.date))} leaving={playing}
          faces={small ? show.players.map(showFigure) : []} />}
      </Theatre>
      <p className="sr-only" aria-live="polite">{momentName && move ? `${momentName}: ${move.san}` : ''}</p>
    </section>
  );
}

/** The name of the match on the curtain. Where the players stand too small beside the board, they stand here first. */
const Title = ({ title, date, leaving, faces }: { title: string; date: string; leaving: boolean; faces: string[] }) => (
  <div className="hall-title" data-leaving={leaving ? '' : undefined}>
    <strong>{title}</strong>
    <span>{date}</span>
    {faces.length > 0 && <p>{faces.map((face, i) => <img key={i} src={face} alt="" width="360" height="480" />)}</p>}
  </div>
);

/** The stage with its curtain shut, while a match is fetched or when it did not come. */
export function EmptyStage({ title, failed, onRetry }: { title: string; failed: boolean; onRetry: () => void }) {
  const { t } = useTranslation('arena');
  return (
    <section className="arena-hall" aria-label={title} aria-busy={!failed}>
      <Theatre closed="shut" front={(
        <div className="hall-line">
          <Mascot pose={failed ? 'sheepish' : 'wave'} size={84} />
          <p role="status">{t(failed ? 'show.failed' : 'show.loading')}</p>
          {failed && <button type="button" className="button" onClick={onRetry}>{t('show.retry')}</button>}
        </div>
      )}>
        <div className="stage-floor" />
        <div className="hall-title"><strong>{title}</strong></div>
      </Theatre>
    </section>
  );
}
