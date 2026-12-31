// How a game went, at a glance: how it ended, both players' strength side by side, your moves by
// grade, and the moves worth another look. The result after a game and the review's Summary tab
// show the same pieces, so the second opens where the first left off.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Glyph } from './Glyph';
import { Mascot } from './Reward';
import { BadgeHelp } from './BadgeHelp';
import { PlayerFace } from './PlayerFace';
import { GRADES, gradeIcon, type Grade } from '../lib/grades';
import type { Outcome } from '../lib/commentary';

/** How the game ended, in one line: who won, the score, and why it stopped. */
export function ResultBanner({ outcome, result, winner, ending }: {
  outcome: Outcome | null;
  /** The PGN result ("1-0"). */
  result: string;
  /** The winner's name when the game does not know your side. */
  winner: string | null;
  ending: string;
}) {
  const { t } = useTranslation('games');
  const score = result.replace('1/2', '½').replace('1/2', '½').replace('-', '–');
  const title = outcome ? t(`summary.${outcome}`) : winner ? t('summary.winner', { name: winner }) : result === '1/2-1/2' ? t('summary.drew') : t('summary.unfinished');
  return (
    <div className={`result-banner${outcome ? ` result-${outcome}` : ''}`} id="result-banner">
      <strong>{title}{result !== '*' && <span> · {score}</span>}</strong>
      {ending && <span>{ending}</span>}
    </div>
  );
}

/** One player's game. `rating`: the strength they played at, null when the game is too short to
 *  say, undefined when there is no estimate at all (not analysed). */
export interface Side { name: string; accuracy: number | null; you: boolean; rating?: number | null; picture?: string }

function Picture({ side }: { side: Side }) {
  const picture = side.picture ? <img src={side.picture} alt="" width="30" height="30" /> : null;
  return side.you && picture ? <PlayerFace className="player-face" size={30}>{picture}</PlayerFace> : picture;
}

/** Both players side by side: how strongly each played this game, then how accurately. `waiting`
 *  keeps their places while the engine is still at it. */
export function Versus({ sides, waiting = false }: { sides: Side[]; waiting?: boolean }) {
  const { t } = useTranslation('games');
  const rated = waiting || sides.some(side => side.rating != null);
  if (!rated && !sides.some(side => side.accuracy != null)) return null;
  const percent = (value: number | null) => (value == null ? '–' : <>{Math.round(value)}<small>%</small></>);
  return (
    <div className="versus" aria-busy={waiting || undefined}>
      {sides.map(side => (
        <div key={side.name} className={`versus-side${side.you ? ' yours' : ''}`}>
          <span className="versus-name"><Picture side={side} /><span>{side.name}</span></span>
          <span className="versus-what">{t(rated ? 'summary.strength' : 'summary.accuracy')}</span>
          <b title={rated ? t(side.rating == null ? 'summary.ratingShort' : 'summary.ratingNote') : undefined}>
            {waiting ? <i className="versus-wait" /> : rated ? <>{side.rating ?? '–'}{side.rating != null && <small>Elo</small>}</> : percent(side.accuracy)}
          </b>
          {rated && <span className="versus-accuracy">{waiting ? <i className="versus-wait" />
            : side.accuracy != null && t('play:report.accuracyTip', { percent: Math.round(side.accuracy) })}</span>}
        </div>
      ))}
    </div>
  );
}

/** The moves that tell the game: the strong ones and the slips. The quiet ones stay in the review. */
const TOLD: Grade[] = ['brilliant', 'great', 'best', 'inaccuracy', 'miss', 'mistake', 'blunder'];

/** Your moves in one row, each grade's coin with how many there were. */
export function MoveTally({ counts }: { counts: Partial<Record<Grade, number>> }) {
  const { t } = useTranslation('games');
  const shown = TOLD.filter(grade => counts[grade]);
  if (!shown.length) return null;
  return (
    <ul className="move-tally" aria-label={t('summary.yourMoves')}>
      {shown.map(grade => (
        <li key={grade} className={`move-${grade}`} title={t(`game.gradeTable.${grade}`)}>
          <img src={gradeIcon(grade)} alt="" width="22" height="22" />
          <b>{counts[grade]}</b>
          <span className="sr-only">{t(`game.gradeTable.${grade}`)}</span>
        </li>
      ))}
    </ul>
  );
}

/** Your moves by grade in one card; only the grades that came up. */
export function GradeChips({ counts, title, onGrade }: { counts: Record<Grade, number>; title: string; onGrade?: (grade: Grade) => void }) {
  const { t } = useTranslation('games');
  const shown = GRADES.filter(grade => counts[grade] > 0);
  if (!shown.length) return null;
  return (
    <section className="summary-block" aria-labelledby="grade-chips-title">
      <h3 id="grade-chips-title">{title}</h3>
      <ul className="grade-chips">
        {shown.map(grade => (
          <li key={grade} className={`move-${grade}`}>
            <BadgeHelp grade={grade} onReview={onGrade}>
              <img src={gradeIcon(grade)} alt="" width="24" height="24" />
              {t('summary.chip', { count: counts[grade], grade: t(`game.gradeTable.${grade}`) })}
            </BadgeHelp>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** One move worth another look: its grade's coin, what it is, and where it opens. */
export function KeyMove({ grade, title, detail, current, onOpen }: {
  grade: Grade; title: string; detail: string; current?: boolean; onOpen: () => void;
}) {
  return (
    <button type="button" className={`key-moment move-${grade}`} aria-current={current ? 'step' : undefined} onClick={onOpen}>
      <img src={gradeIcon(grade)} alt="" width="28" height="28" />
      <span><strong>{title}</strong><small>{detail}</small></span>
    </button>
  );
}

export interface Moment { ply: number; target: number; title: string; grade: Grade; detail: string }

/** A bot review opens the verdict on the move itself and can expand to every move you played.
 *  The archive's practice links start one ply earlier, to let you find the better move. */
export function WorthALook({ moments, cursor, onGo, note, allMoves }: {
  moments: Moment[]; cursor: number; onGo: (ply: number) => void; note?: string; allMoves?: Moment[];
}) {
  const { t } = useTranslation('games');
  const [expanded, setExpanded] = useState(false);
  if (!moments.length) return null;
  return (
    <section className="summary-block key-moments" aria-labelledby="key-moments-title">
      <h3 id="key-moments-title">{t(allMoves ? 'summary.yourMoves' : 'game.keyMoments')}</h3>
      <ol>
        {(expanded && allMoves ? allMoves : moments).map(moment => (
          <li key={moment.ply}>
            <KeyMove grade={moment.grade} title={moment.title} detail={moment.detail} current={cursor === moment.target} onOpen={() => onGo(moment.target)} />
          </li>
        ))}
      </ol>
      {allMoves && allMoves.length > moments.length && (
        <button type="button" className="text-button review-expand" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? t('summary.highlights') : t('summary.showMoves', { count: allMoves.length })}
        </button>
      )}
      {note && <p className="key-moments-note">{note}</p>}
    </section>
  );
}

/** A single screen. The move buttons open the board, the coach opens the full review. */
export function ReviewOverview({ sides, ending, highlights, insight, onMove, openAI }: {
  sides: (Side & { won: boolean })[];
  ending: string;
  highlights: Moment[];
  insight: string | null;
  onMove: (ply: number) => void;
  openAI: () => void;
}) {
  const { t } = useTranslation('games');
  const rated = sides.some(side => side.rating != null);
  const scored = sides.some(side => side.accuracy != null);
  return (
    <section className="review-overview">
      <div className="review-score">
        {sides.map((side, i) => (
          <div key={i} className="review-side" data-winner={side.won || undefined}>
            <div className="review-face"><Picture side={side} /></div>
            <strong title={side.name}>{side.name}</strong>
            {side.won && <span className="review-winner"><Glyph name="trophy" size={18} />{t('summary.winBadge')}</span>}
            {scored && <div className="review-accuracy">
              <b>{side.accuracy == null ? '–' : Math.round(side.accuracy) + '%'}</b>
              <span>{t('summary.accuracy')}</span>
            </div>}
            {rated && <small title={t(side.rating == null ? 'summary.ratingShort' : 'summary.ratingNote')}>
              {t('summary.strength')} <b>{side.rating == null ? '–' : side.rating + ' Elo'}</b>
            </small>}
          </div>
        ))}
      </div>
      <div className="review-ending">{ending}</div>
      {highlights.length > 0 && <div className="review-picks">
        <h3>{t('summary.turns')}</h3>
        {highlights.map(m => <button type="button" key={m.ply} onClick={() => onMove(m.ply)}>
          <img src={gradeIcon(m.grade)} alt="" width="31" height="31" />
          <span><strong>{m.title}</strong><small>{m.detail}</small></span>
          <span aria-hidden="true">›</span>
        </button>)}
      </div>}
      <button type="button" className="review-teaser" onClick={openAI}>
        <Mascot pose="magnify" size={76} />
        <span><strong>{t('summary.aiReview')}</strong>{insight && <span>{insight}</span>}</span>
        <span aria-hidden="true">›</span>
      </button>
    </section>
  );
}
