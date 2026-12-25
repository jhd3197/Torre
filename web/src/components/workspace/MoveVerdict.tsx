// The review's verdict on the move just played: its grade, the engine's top choices from the position
// before it, and where the move played ranks among them ("3 better moves were there"). Hovering a row
// shows the position before the move with that row's move drawn on it; clicking it plays its line out.
import { useEffect, useState, type ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { cachedBoard, reviewedResult, useEngine } from '../../hooks/useChess';
import { useGameData } from '../../state/AppData';
import { autoAnalysis } from '../../lib/settings';
import { Mascot, type MascotPose } from '../Reward';
import { BadgeHelp } from '../BadgeHelp';
import { CursorRook } from '../CursorRook';
import { api } from '../../lib/api';
import { GRADE_INFO, gradeIcon, gradeOf, isBadge } from '../../lib/grades';
import { describeEval, scoreLabel, startPly } from '../../lib/format';
import { VerdictText } from './VerdictText';
import type { ExploredLine } from './ExploreLine';
import type { AnalyzedMove, Color, EngineLine, Move } from '../../types';
import { sanText } from '../../lib/notation';

const ROWS = 4; // the engine's top three and the move played: the verdict keeps this height on every move

/** Hidden rows that hold the verdict's height when it has fewer than ROWS to show. */
const blanks = (count: number) => Array.from({ length: Math.max(0, count) }, (_, i) => (
  <li key={`blank-${i}`} aria-hidden="true">
    <button type="button" className="blank" tabIndex={-1} disabled><span>&nbsp;</span><b>&nbsp;</b><em /></button>
  </li>
));

/** The verdict's place while there is no reviewed move to show (the start, or a move not reviewed yet). */
/** `pose` shows that still pose; without one, the rook that watches the cursor stands there. */
export function EmptyVerdict({ title, hint, pose }: { title: string; hint: string; pose?: MascotPose }) {
  return (
    <div className="move-verdict verdict-idle" role="status">
      <div className="verdict-head">
        <div><strong>{title}</strong><p>{hint}</p></div>
      </div>
      {/* The rook stands where the picks will be, so the verdict keeps its height. */}
      <div className="verdict-idle-stage">
        <ol className="verdict-picks">{blanks(ROWS)}</ol>
        {pose ? <Mascot pose={pose} size={140} /> : <CursorRook size={150} />}
      </div>
    </div>
  );
}

/** A line's score for the side that moved: higher is better for them, mates beyond any centipawns. */
const forMover = (line: EngineLine, white: boolean) =>
  (line.mate != null ? Math.sign(line.mate) * (100000 - Math.abs(line.mate)) : line.cp) * (white ? 1 : -1);

/** A score as the side that moved sees it (the engine reports White's view): +1.90 is good for them. */
const moverLabel = (line: EngineLine, white: boolean) =>
  scoreLabel(white ? line : { ...line, cp: -line.cp, mate: line.mate == null ? null : -line.mate });

export function MoveVerdict({ initialFen, moves, cursor, judged, bestUci, engineId, onGo, onPreview, onExplore, voice, you, action, note, focused, onReviewNext }: {
  initialFen: string;
  moves: Move[];
  cursor: number;
  judged: AnalyzedMove;
  /** Stockfish's choice in the position before this move. */
  bestUci?: string | null;
  /** The engine whose review lines to rank the move against. */
  engineId?: string;
  onGo: (ply: number) => void;
  /** Show the position before the move with this move (a UCI) on it; null puts the board back. */
  onPreview?: (uci: string | null) => void;
  /** Play a line out on the board, from the position before the move. */
  onExplore?: (line: ExploredLine) => void;
  /** Whether the coach says each move out loud, and the switch for it. */
  voice?: { on: boolean; onToggle: () => void };
  /** Your side: the move played is labelled "You" on your moves and "Played" on theirs. */
  you?: Color;
  /** A small button beside the grade (the game page's "Share this move"). */
  action?: ReactNode;
  /** A line under the grade (the game page's celebration of a brilliant move). */
  note?: ReactNode;
  focused?: boolean;
  onReviewNext?: () => void;
}) {
  const { t } = useTranslation('board');
  const grade = gradeOf(judged);
  const slipped = !!judged.class;
  const [bestSan, setBestSan] = useState<string | null>(null);

  const ply = startPly(initialFen) + cursor - 1;
  const number = `${Math.floor(ply / 2) + 1}${ply % 2 ? '…' : '.'}`;
  const moverWhite = ply % 2 === 0;
  const playedLabel = !you || (you === 'white') === moverWhite ? t('verdict.you') : t('verdict.played');
  const played = moves[cursor - 1];
  // The review's top lines before the move, and its score after it, ranked for the side that moved.
  const compare = focused || isBadge(grade);
  const { engineAvailable } = useGameData();
  const auto = autoAnalysis.use();
  const previous = reviewedResult(initialFen, moves, cursor - 1, engineId);
  const search = useEngine(initialFen, moves.slice(0, cursor - 1), compare && !previous && auto && engineAvailable, 150, engineId);
  const picks = (previous ?? search.result)?.lines.slice(0, 3) ?? [];
  const replies = reviewedResult(initialFen, moves, cursor, engineId)?.lines ?? [];
  const after = replies[0];
  const rank = picks.findIndex(line => line.uci[0] === played?.uci);
  const actual = picks[rank] ?? (after && {
    ...after, moves: [played.san, ...after.moves], uci: [played.uci, ...after.uci],
  });
  const alternatives = picks.filter(line => line.uci[0] && line.uci[0] !== played?.uci);
  const bait = judged.trap && replies.find(line => line.moves[0] === judged.trap?.bait);
  const comparison = [
    { label: t('reviewLine.played'), line: actual },
    ...alternatives.slice(0, bait ? 1 : 2).map(line => ({ label: t('reviewLine.instead'), line })),
  ];
  if (bait && played) comparison.push({ label: t('reviewLine.bait'), line: {
    ...bait, moves: [played.san, ...bait.moves], uci: [played.uci, ...bait.uci],
  } });
  const outcomes = new Set(comparison.flatMap(({ line }) => line ? [describeEval(line)] : []));
  const better = rank >= 0 ? rank : after ? picks.filter(line => forMover(line, moverWhite) > forMover(after, moverWhite)).length : picks.length;
  const mateReply = after?.moves[0];
  const preferred = picks.length ? (focused && slipped && rank !== 0 ? picks[0].moves[0] : null) : bestSan;
  const explore = (line: EngineLine) => onExplore?.({
    moves: line.uci.map((uci, i) => ({ uci, san: line.moves[i] })), score: moverLabel(line, moverWhite),
    instead: played && after && line.uci[0] !== played.uci ? { san: played.san, score: moverLabel(after, moverWhite) } : undefined,
  });
  // The button beside the count opens the engine's first choice, when that is not the move played.
  const top = picks[0]?.uci[0] ? picks[0] : null;
  const exploreTop = !onExplore ? null
    : top ? (rank === 0 ? null : { san: top.moves[0], open: () => explore(top) })
    : slipped && bestSan && bestUci ? { san: bestSan, open: () => onExplore({ moves: [{ uci: bestUci, san: bestSan }] }) } : null;
  const context = {
    grade, picks, moverWhite, played, judged,
    before: cachedBoard(initialFen, moves, cursor - 1), after: cachedBoard(initialFen, moves, cursor),
    previous: cursor > 1 ? moves[cursor - 2] : undefined, earlier: cursor > 1 ? cachedBoard(initialFen, moves, cursor - 2) : undefined,
  };

  // Without review lines, name the better move from the saved best move instead.
  useEffect(() => {
    setBestSan(null);
    if (!slipped || !bestUci || picks.length) return;
    const controller = new AbortController();
    const line = [...moves.slice(0, cursor - 1).map(m => m.uci), bestUci];
    api<{ moves: Move[] }>('api/line', { initialFen, moves: line }, controller.signal)
      .then(result => {
        if (!controller.signal.aborted && result?.moves.length === line.length) setBestSan(result.moves.at(-1)!.san);
      }, () => {});
    return () => controller.abort();
  }, [initialFen, moves, cursor, bestUci, slipped, picks.length]);

  return (
    <div tabIndex={-1} data-comparing={compare || undefined} className={`move-verdict grade-${grade}${judged.badge && judged.class ? ` grade-${judged.class}` : ''}`} role="status" aria-live="polite">
      <div className="verdict-head">
        <BadgeHelp key={`${grade}-${cursor}`} grade={grade}>
          <img src={gradeIcon(grade)} alt="" width="36" height="36" />
        </BadgeHelp>
        <div>
          <VerdictText number={number} san={judged.san} context={context} mateReply={played && slipped ? mateReply : undefined} />
          {judged.novel && grade !== 'novel' && (
            <p><BadgeHelp grade="novel"><img src={gradeIcon('novel')} alt="" width="16" height="16" /></BadgeHelp> {GRADE_INFO.novel.message}</p>
          )}
          {(picks.length > 0 || slipped) && (
            <p className="verdict-better">
              {preferred
                ? <><Trans t={t} i18nKey="verdict.preferred" values={{ san: preferred }} components={{ b: <b /> }} />{' '}</>
                : picks.length > 0 && <>{rank >= 0 ? t('verdict.pick', { rank: rank + 1 }) : t('verdict.better', { count: better })}{' '}</>}
              {slipped && <button type="button" className="text-button" aria-label={t('verdict.showBefore')} title={t('verdict.showBefore')}
                onClick={() => onGo(cursor - 1)}>{t('verdict.seeBefore')}</button>}
              {exploreTop && <>{slipped && ' · '}<button type="button" className="text-button verdict-explore" title={t('explore.title')}
                onClick={exploreTop.open}>{t('explore.open', { san: exploreTop.san })}</button></>}
            </p>
          )}
        </div>
        {voice && (
          <button type="button" className="icon-button verdict-voice" aria-pressed={voice.on} onClick={voice.onToggle}
            title={t(voice.on ? 'verdict.voiceOff' : 'verdict.voiceOn')} aria-label={t(voice.on ? 'verdict.voiceOff' : 'verdict.voiceOn')}>
            <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 9h4l5-4v14l-5-4H3z" />
              <path d={voice.on ? 'M16 9a5 5 0 0 1 0 6M19 6a9 9 0 0 1 0 12' : 'm16 10 5 5m0-5-5 5'} />
            </svg>
          </button>
        )}
        {action}
      </div>
      {note}
      {compare && played ? (
        <div className="review-lines">
          <div className="review-lines__head">
            <span>{t(moverWhite ? 'reviewLine.white' : 'reviewLine.black')}</span>
            {onReviewNext && <button type="button" className="text-button" onClick={onReviewNext}>
              {t('reviewLine.next', { grade: t(`games:game.gradeTable.${grade}`) })} ›
            </button>}
          </div>
          {comparison.map(({ line, label }) => line && (
            <div className="review-lines__row" key={line.uci.join('-')}>
              <span>{label}</span>
              <div>
                {line.moves.slice(0, 4).map((san, j) => j ? <span key={j}>{sanText(san)}</span> : (
                  <button type="button" key={j} title={t('explore.title')} onClick={() => explore(line)}
                    onMouseEnter={() => onPreview?.(line.uci[0])} onMouseLeave={() => onPreview?.(null)}
                    onFocus={() => onPreview?.(line.uci[0])} onBlur={() => onPreview?.(null)}>{sanText(san)}</button>
                ))}
              </div>
              <b>{moverLabel(line, moverWhite)}</b>
              {outcomes.size > 1 && <small>{describeEval(line)}</small>}
            </div>
          ))}
          {outcomes.size === 1 && <small>{[...outcomes][0]}</small>}
          {!alternatives.length && <p>{t(judged.forced ? 'verdict.why.forced'
            : search.status === 'pending' ? 'reviewLine.loading' : 'reviewLine.unavailable')}</p>}
        </div>
      ) : <ol className="verdict-picks" onMouseLeave={() => onPreview?.(null)}>
        {picks.map((line, i) => (
          <li key={line.uci[0]}>
            <button type="button" className={i === rank ? 'played' : undefined} title={t('explore.title')} onClick={() => explore(line)}
              onMouseEnter={() => onPreview?.(line.uci[0])} onFocus={() => onPreview?.(line.uci[0])} onBlur={() => onPreview?.(null)}>
              <span>{i === rank ? playedLabel : i + 1}</span><b>{sanText(line.moves[0] ?? '')}</b><em>{moverLabel(line, moverWhite)}</em>
            </button>
          </li>
        ))}
        {rank < 0 && played && (
          <li>
            <button type="button" className={`played${after && better ? ' worse' : ''}`} title={t('explore.title')} onClick={() => actual && explore(actual)}
              onMouseEnter={() => onPreview?.(played.uci)} onFocus={() => onPreview?.(played.uci)} onBlur={() => onPreview?.(null)}>
              <span>{playedLabel}</span><b>{sanText(played.san)}</b><em>{after ? moverLabel(after, moverWhite) : ''}</em>
            </button>
          </li>
        )}
        {blanks(ROWS - picks.length - (rank < 0 && played ? 1 : 0))}
      </ol>}
    </div>
  );
}
