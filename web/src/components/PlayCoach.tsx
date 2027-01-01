// Rooky can play against you or help you against somebody else. On your turn it reads the
// position once and speaks up on its own when something big is there (a mate for you, a threat of
// its own worth seeing); the rest is on request, a rung at a time: the idea, then the piece, then
// the move, and what it threatens. The word before a mistake comes from the play page, which
// checks each move before it is played. Everything said is shown too; the quiet coach only shows.
// Moves are given in words ("knight takes on e4"), which need no letters to know and are recorded.
import { useEffect, useEffectEvent, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { Mascot } from './Reward';
import { coachHint, type CoachHint, type CoachMove } from '../hooks/useChess';
import { moveWords } from '../lib/commentary';
import type { LessonMark, Move } from '../types';

export interface CoachMarks { highlight?: string[]; arrow?: string | null; annotations?: LessonMark[] }

/** A move as it is said inside a sentence. */
export const moveSaid = (san: string) => moveWords(san)[0] ?? san;
const isMate = (motifs: string[]) => motifs.some(m => m.startsWith('mateIn') || m === 'backRankMate');

/** The first rung: what kind of move to look for, from the tactics the best move carries. */
export function nudgeFor(t: TFunction<'play'>, best: CoachMove | null, assisting = false) {
  const motifs = best?.motifs ?? [];
  if (isMate(motifs)) return t('coach.nudge.mate');
  if (motifs.includes('fork')) return t('coach.nudge.fork');
  if (motifs.includes('hangingPiece')) return t('coach.nudge.free');
  if (motifs.includes('promotion')) return t('coach.nudge.promotion');
  return t('coach.nudge.general', { context: assisting ? 'helper' : undefined });
}

/** What the coach threatens, in a sentence. */
export function threatLine(t: TFunction<'play'>, threat: CoachHint['threat'], bot: string, assisting = false) {
  const context = assisting ? 'helper' : undefined;
  if (!threat) return t('coach.threat.none', { bot, context });
  if (isMate(threat.motifs)) return t('coach.threat.mate', { bot, context, san: moveSaid(threat.san) });
  if (threat.motifs.includes('fork')) return t('coach.threat.fork', { bot, context, san: moveSaid(threat.san) });
  return t('coach.threat.material', { bot, context, san: moveSaid(threat.san) });
}

/** What Rooky says unasked when your turn comes: a threat worth stopping first, then a big chance. */
export function unaskedLine(t: TFunction<'play'>, hint: CoachHint, bot: string, assisting = false): string | null {
  const threat = hint.threat;
  if (threat && (isMate(threat.motifs) || threat.gain >= 3)) return t('coach.unasked.threat', { bot, context: assisting ? 'helper' : undefined });
  const motifs = hint.best?.motifs ?? [];
  if (isMate(motifs)) return t('coach.unasked.mate');
  if (motifs.includes('hangingPiece') || motifs.includes('fork')) return t('coach.unasked.chance');
  return null;
}

// Keep the position read and hint progress in PlayPage. Rotating a phone can move
// the coach between separate panels, without restarting analysis or narration.
export function useCoachTurn({ initialFen, moves, yourTurn, botName, assisting, speak, onHint }: {
  initialFen: string; moves: Move[]; yourTurn: boolean; botName: string; assisting: boolean;
  /** Says a line, or a move's recorded parts. `unasked` is what Rooky says by himself. */
  speak: (line: string | string[], unasked?: boolean) => void;
  onHint: () => void;
}) {
  const { t } = useTranslation('play');
  const [hint, setHint] = useState<CoachHint | null>(null);
  const [rung, setRung] = useState(0);
  const [threat, setThreat] = useState(false);
  const [unasked, setUnasked] = useState<string | null>(null);
  const count = moves.length;
  const say = useEffectEvent(speak);

  // Your turn: read the position once (it serves every rung), and speak up when it matters.
  useEffect(() => {
    setHint(null); setRung(0); setThreat(false); setUnasked(null);
    if (!yourTurn) return;
    const controller = new AbortController();
    coachHint(initialFen, moves, controller.signal).then(found => {
      setHint(found);
      const line = count === 0 ? t(assisting ? 'view.yourMove' : 'coach.hello') : unaskedLine(t, found, botName, assisting);
      setUnasked(line);
      if (line) say(line, true);
    }, () => { /* the coach stays quiet when the engine is away */ });
    return () => controller.abort();
    // `moves` changes with `count`; reading it again would refetch on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, yourTurn, initialFen, botName, assisting]);

  const best = hint?.best ?? null;
  const rungLine = (n: number) => n === 1 ? nudgeFor(t, best, assisting) : n === 2 && best ? t('coach.piece', { piece: t(`coach.pieces.${best.piece}`) })
    : n === 3 && best ? t('coach.move', { san: moveWords(best.san).join(', ') || best.san }) : '';
  const lines = [unasked, ...[1, 2, 3].filter(n => rung >= n).map(rungLine), threat && hint ? threatLine(t, hint.threat, botName, assisting) : null]
    .filter(Boolean) as string[];

  /** One more rung of the hint. */
  function climb() {
    if (!hint) return;
    onHint();
    if (assisting) setThreat(false);
    const next = rung + 1;
    setRung(next);
    speak(next === 3 && best ? moveWords(best.san) : rungLine(next));
  }
  function toggleThreat() {
    if (!hint) return;
    if (!threat) {
      onHint();
      speak(hint.threat ? moveWords(hint.threat.san) : threatLine(t, null, botName, assisting));
    }
    setThreat(on => !on);
  }

  const shownThreat = threat ? hint?.threat : null;
  const marks: CoachMarks = yourTurn ? {
    highlight: best && rung === 2 ? [best.uci.slice(0, 2)] : [],
    arrow: best && rung >= 3 ? best.uci : null,
    annotations: shownThreat ? [{ from: shownThreat.uci.slice(0, 2), to: shownThreat.uci.slice(2, 4), threat: true }] : [],
  } : {};
  return { marks, lines, yourTurn, assisting, botName, count, unasked, rung, threat, threatened: !!hint?.threat,
    canHint: yourTurn && !!best && rung < 3, canThreat: yourTurn && !!hint, climb, toggleThreat };
}

const LONG = 56; // characters: about two lines on a phone
/** His words. A phone sets a long sentence smaller, so that all of it can be read. */
function Words({ text, atTable, children }: { text: string; atTable?: boolean; children?: ReactNode }) {
  return <p className={atTable ? undefined : 'coach-bubble'} data-long={text.length > LONG || undefined}>{text}{children}</p>;
}

/** What Rooky says about the position, and what you can ask him. `inBar` leaves the asking to the
 *  phone's action bar, where a thumb reaches it. */
export function PlayCoach({ coach, atTable, inBar }: {
  coach: ReturnType<typeof useCoachTurn>; atTable?: boolean; inBar?: boolean;
}) {
  const { t } = useTranslation('play');
  const { lines, yourTurn, assisting, botName, count, unasked, rung, threat, threatened } = coach;
  if (!yourTurn) return (
    <div className="play-coach waiting" data-helper={assisting || undefined} data-table={atTable || undefined} aria-live="polite">
      <div className="play-coach-head"><Mascot pose="thinking" size={44} /><Words atTable={atTable} text={assisting ? t('view.predict', { bot: botName }) : t('coach.myMove', { bot: botName })} /></div>
    </div>
  );
  const threatLabel = threat ? t('coach.hideThreat') : t('coach.threatButton', { context: assisting ? 'helper' : undefined, bot: botName });
  return (
    <div className="play-coach" data-helper={assisting || undefined} data-table={atTable || undefined} aria-live="polite">
      <div className="play-coach-head">
        <Mascot pose={threat && threatened ? 'alarm' : unasked && !rung ? 'point' : rung ? 'pointer' : 'thinking'} size={44} />
        <Words atTable={atTable} text={atTable && !rung && !threat && (!count || !unasked)
          ? t('view.yourMove') : lines.at(-1) ?? t(assisting ? 'view.yourMove' : 'coach.ready')} />
      </div>
      {!inBar && lines.length > 1 && <ul className="play-coach-lines">{lines.slice(0, -1).map(line => <li key={line}>{line}</li>)}</ul>}
      {!inBar && <div className="play-coach-actions">
        {rung < 3 && (
          <button type="button" className="button" disabled={!coach.canHint} onClick={coach.climb}>
            {rung === 0 ? t('coach.hint') : rung === 1 ? t('coach.whichPiece') : t('coach.showMove')}
          </button>
        )}
        <button type="button" className="button" disabled={!coach.canThreat} aria-label={atTable ? threatLabel : undefined} aria-pressed={threat} onClick={coach.toggleThreat}>
          {atTable ? t('view.threat') : threatLabel}
        </button>
      </div>}
    </div>
  );
}
