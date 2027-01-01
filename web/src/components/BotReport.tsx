// The after-game card on how the game was really played (bot_report.py): accuracy by phase for you
// and the bot, the rating it was set to, and how its deliberate slips turned out. A bot
// never changes strength mid-game; this shows it, so a lucky move is not mistaken for a stronger bot.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { api } from '../lib/api';
import { gradeIcon, type Grade } from '../lib/grades';
import { lessonPath } from '../lib/routes';
import { PHASES, type Phase, type PlaySave } from '../lib/storage';
import type { Judgment } from '../types';
import type { ReviewPoint } from './bots/TurningPoint';

/** One side's phase: `grade` is null with too few moves to judge (bot_report.phase_grade), `rating`
 *  null under 8 moves (game_rating). */
interface SideRow {
  moves: number; accuracy: number; inaccuracy: number; mistake: number; blunder: number;
  grade?: Grade | null; rating?: number | null;
}
export interface BotReportData {
  phases: Record<Phase, { you: SideRow | null; bot: SideRow | null }>;
  overall: { you: SideRow | null; bot: SideRow | null };
  slips: { ply: number; san: string; phase: Phase; class: string | null }[];
  luckySlips: number;
  ratings: Partial<Record<Phase, number[]>>;
  /** The ply of each phase's first move, null for a phase the game never reached. */
  starts?: Record<Phase, number | null>;
  /** How strongly you and the bot played the whole game, in rating points; null when too short to say. */
  rating?: { you: number | null; bot: number | null };
  /** Your costliest mistake and the position before it, to play again from there. */
  retry: ({ ply: number; san: string; class: Judgment; fen: string } & Partial<ReviewPoint>) | null;
  /** How many moves of each grade, and the evaluations, White's view (older servers send neither). */
  grades?: Record<'you' | 'bot', Partial<Record<Grade, number>>>;
  evals?: [number | null, number | null][];
}

// A trip to the interactive retry and back must not request the whole game again.
const reports = new WeakMap<PlaySave, BotReportData>();

/** The finished game's report, asked for once per game while `on`: undefined while the engine is at
 *  it, null when there is none (too short, or no engine). */
export function useBotReport(game: PlaySave, on: boolean): BotReportData | null | undefined {
  const [report, setReport] = useState<BotReportData | null | undefined>(() => reports.get(game));
  const key = `${game.initialFen} ${game.moves.map(m => m.uci).join(' ')}`;

  useEffect(() => {
    if (!on) return;
    if (game.moves.length < 2) { setReport(null); return; }
    const cached = reports.get(game);
    setReport(cached);
    if (cached) return;
    let live = true;
    api<BotReportData>('api/played/report', {
      initialFen: game.initialFen, moves: game.moves.map(m => m.uci), playerColor: game.playerColor, notes: game.botNotes ?? [], elo: game.elo,
    }).then(data => { if (live) { reports.set(game, data); setReport(data); } }, () => { if (live) setReport(null); });
    return () => { live = false; };
    // The key is the game itself; the save object changes identity on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, on]);
  return report;
}

/** The costliest mistake as a position to solve, when the report kept the engine's line for it. */
export function reviewPoint(report: BotReportData | null | undefined): (ReviewPoint & { class: Judgment }) | null {
  const retry = report?.retry;
  return retry?.line?.uci?.[0] && retry.line.moves?.[0] && retry.played ? { ...retry, line: retry.line, played: retry.played } : null;
}

/** The details, folded away under the result: phase by phase, and what the bot was set to. */
export function BotReport({ report, botName, onRetry, open }: { report: BotReportData; botName: string; onRetry?: (fen: string) => void; open?: boolean }) {
  const { t } = useTranslation('play');
  const ratings = PHASES.map(phase => report.ratings[phase]?.join(' / ') ?? null);
  const set = ratings.filter(Boolean);
  const steady = new Set(set).size <= 1;
  const retry = report.retry;
  return (
    <details className="bot-report" open={open}>
      <summary><h3>{t('report.title')}</h3></summary>
      <PhaseTable phases={report.phases} other={botName} ratings={set.length ? ratings : undefined} />
      {set.length > 0 && <p>{steady
        ? t('report.steady', { name: botName, elo: set[0] })
        : t('report.byPhase', { name: botName })}</p>}
      {report.slips.length > 0 && <p>{t('report.slips', { name: botName, count: report.slips.length })}{' '}
        {report.luckySlips > 0 ? t('report.lucky', { count: report.luckySlips }) : t('report.unlucky')}</p>}
      {retry && onRetry && (
        <button type="button" className="button" onClick={() => onRetry(retry.fen)}>
          {t('report.retry', { san: retry.san, move: `${retry.fen.split(' ')[5]}${retry.fen.split(' ')[1] === 'b' ? '...' : '.'}` })}
        </button>
      )}
    </details>
  );
}

/** The phase report card: a grade per phase for you and the other side, for the phases the game
 *  reached, each with its accuracy and slips in a tooltip; with the bot's set rating per phase when
 *  given (index by PHASES). With `starts` and `onGo`, a phase's name jumps to its first move. */
export function PhaseTable({ phases, other, ratings, starts, onGo }: {
  phases: BotReportData['phases']; other: string; ratings?: (string | null)[];
  starts?: BotReportData['starts'] | null; onGo?: (ply: number) => void;
}) {
  const { t } = useTranslation('play');
  const played = PHASES.filter(phase => phases[phase].you || phases[phase].bot);
  const cell = (row: SideRow | null) => {
    if (!row) return <td>–</td>;
    const slips = (['inaccuracy', 'mistake', 'blunder'] as const).filter(kind => row[kind])
      .map(kind => t(`report.slipCount.${kind}`, { count: row[kind] }));
    const tip = [t('report.accuracyTip', { percent: Math.round(row.accuracy) }), ...slips].join(' · ');
    if (!row.grade) return <td title={`${tip} · ${t('report.tooFew')}`}>–</td>;
    return (
      <td title={tip} className={`phase-grade move-${row.grade}`}>
        <img src={gradeIcon(row.grade)} alt="" width="18" height="18" />
        <span>{t(`games:game.gradeTable.${row.grade}`)}</span>
        {row.rating != null && <small>~{row.rating}</small>}
      </td>
    );
  };
  return (
    <table className="phase-table">
      <thead><tr><th>{t('report.phase')}</th><th>{t('report.you')}</th><th>{other}</th>{ratings && <th>{t('report.setTo')}</th>}</tr></thead>
      <tbody>
        {played.map(phase => {
          const start = starts?.[phase];
          return (
            <tr key={phase}>
              <th scope="row">{start && onGo
                ? <button type="button" className="text-button" onClick={() => onGo(start)}>{t(`report.phases.${phase}`)}</button>
                : t(`report.phases.${phase}`)}</th>
              {cell(phases[phase].you)}
              {cell(phases[phase].bot)}
              {ratings && <td>{ratings[PHASES.indexOf(phase)] ?? '–'}</td>}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Why a game was drawn, for players who think the bot cheated them out of a win. */
export function DrawRule({ termination, move, onNavigate }: { termination: string; move?: string; onNavigate?: () => void }) {
  const { t } = useTranslation('play');
  const key = termination.replace(/ (\w)/g, (_, c: string) => c.toUpperCase());
  const known = ['stalemate', 'insufficientMaterial', 'threefoldRepetition', 'fivefoldRepetition', 'fiftyMoves', 'seventyfiveMoves'];
  if (!known.includes(key)) return null;
  const rule = move && key === 'threefoldRepetition' ? 'repetitionClaim'
    : move && key === 'fiftyMoves' ? 'fiftyClaim' : key;
  return (
    <p className="result-rule">{t(`drawRule.${rule}`, { move })}{' '}
      <Link className="text-button" to={lessonPath(key === 'stalemate' ? 'stalemate' : 'draws')} onClick={onNavigate}>{t('drawRule.lesson')}</Link>
    </p>
  );
}
