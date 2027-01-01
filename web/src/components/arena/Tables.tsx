// The numbers of a match of your own: the score, each side's graded moves, the games with their replays, and the moves.
import { useMemo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { MoveList } from '../workspace/MoveList';
import { START_FEN } from '../../lib/format';
import { emptyGrades, GRADES, gradeIcon, gradeOf, isBadge } from '../../lib/grades';
import { openingName } from '../../lib/openingNames';
import { arenaGamePath } from '../../lib/routes';
import { reviewBadges } from '../../lib/settings';
import type { AnalyzedMove, ArenaGame, ArenaMatch, ArenaMoveNote, ArenaTally, Grade } from '../../types';

type Translate = (key: string, options?: Record<string, unknown>) => string;
type Current = NonNullable<ArenaMatch['current']>;

/** A game's opening: a named book line ("Ruy Lopez (C84)") or one of the varied set's own names. */
export function openingLabel(game: { opening: string | null; openingName?: string; eco?: string }, t: Translate) {
  if (game.openingName) return game.eco ? `${openingName(game.openingName)} (${game.eco})` : openingName(game.openingName);
  return game.opening ? t(`openings.${game.opening}`) : '';
}

/** How a game ended, in words; an ending the page does not know stays as the server wrote it. */
export const endingOf = (termination: string, t: Translate) => t(`endings.${termination.replace(/ /g, '_')}`, { defaultValue: termination });

/** A result from the first player's point of view: 1, ½ or 0 (– for a game the cost cap cut short). */
export function pointsFor(game: ArenaGame, player: 0 | 1): string {
  if (game.result === '*') return '–';
  if (game.result === '1/2-1/2') return '½';
  return (game.white === player) === (game.result === '1-0') ? '1' : '0';
}

export const half = (score: number) => (Number.isInteger(score) ? String(score) : `${Math.floor(score) || ''}½`);

/** The match status line: the game in play, or how the match ended, then the Elo gap and the SPRT. */
export function progressText(match: ArenaMatch, running: boolean, t: Translate): string {
  const current = match.current, played = match.games.length, [a] = match.players;
  const main = running && current ? t('score.game', { number: current.number, total: match.settings.games }) + (current.opening ? ` · ${openingLabel(current, t)}` : '')
    : match.error ? t('score.failed', { error: match.error })
    : t(match.capped ? 'score.capped' : match.stopped ? 'score.stopped' : 'score.finished', { count: played });
  const gap = played > 0 && match.elo_diff !== undefined && match.elo_diff !== null && !running
    ? ` · ${t('eloGap', { name: match.players[match.elo_diff >= 0 ? 0 : 1].name, elo: Math.abs(match.elo_diff) })}` : '';
  const sprt = match.sprt ? ` · ${t(match.sprt.verdict ? `sprt.${match.sprt.verdict}` : 'sprt.open', { name: a.name, llr: match.sprt.llr.toFixed(2), lower: match.sprt.lower.toFixed(2), upper: match.sprt.upper.toFixed(2), elo1: match.sprt.elo1 })}` : '';
  return main + gap + sprt;
}

/** The two players and the score, read left to right as they were chosen. */
export function Scoreboard({ match }: { match: ArenaMatch }) {
  const { t } = useTranslation('arena');
  const [a, b] = match.players;
  return (
    <div className="arena-score" aria-label={t('score.label')} role="group">
      <span>{a.name}</span>
      <b>{half(match.score[0])}</b><i>–</i><b>{half(match.score[1])}</b>
      <span>{b.name}</span>
    </div>
  );
}

/** The judge's grade for a move of the game in play. */
export function gradeOfNote(note: ArenaMoveNote | undefined, badges: boolean): Grade | null {
  if (!note?.grade) return null;
  return gradeOf({ ...note.grade, badge: badges ? note.grade.badge : undefined, accuracy: note.grade.accuracy ?? 0, ply: 0, san: '' });
}

/** The live game's graded moves so far, per player, to add to the finished games' tally. */
function liveTally(current: Current, badges: boolean): [ArenaTally, ArenaTally] {
  const tally: [Record<Grade, number>, Record<Grade, number>] = [emptyGrades(), emptyGrades()];
  current.notes.forEach((note, ply) => {
    const grade = gradeOfNote(note, badges);
    const mover = ply % 2 === 0 ? current.white : (1 - current.white) as 0 | 1;
    if (grade) tally[mover][grade]++;
  });
  return tally;
}

/** Each player's graded moves side by side, with the grade icons; the game in play counts too. */
export function Tally({ match, rows }: { match: ArenaMatch; rows?: ReactNode }) {
  const { t } = useTranslation('arena');
  const badges = reviewBadges.use();
  const grades = badges ? match.grades : match.standardGrades ?? match.grades;
  const extra = match.current ? liveTally(match.current, badges) : undefined;
  const totals = grades ?? extra;
  if (!totals && !rows) return null;
  const sum = (player: 0 | 1, key: Grade) => {
    if ((grades && grades[player][key] == null) || (!grades && match.games.length)) return null;
    return (grades?.[player][key] ?? 0) + (extra?.[player][key] ?? 0);
  };
  return (
    <table className="arena-tally" aria-label={t('tally.label')}>
      <thead><tr><td /><th scope="col">{match.players[0].name}</th><th scope="col">{match.players[1].name}</th></tr></thead>
      <tbody>
        {rows}
        {totals && GRADES.filter(key => !isBadge(key) || sum(0, key) || sum(1, key)).map(key => (
          <tr key={key} className={`move-${key}`}>
            <th scope="row" title={t(`board:grades.${key}.message`)}><img src={gradeIcon(key)} alt="" width="18" height="18" />{t(`tally.${key}`)}</th>
            {([0, 1] as const).map(player => <td key={player} className={sum(player, key) === 0 ? 'zero' : undefined}>{sum(player, key) ?? '–'}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The games played so far, each with a replay link. */
export function GamesTable({ match }: { match: ArenaMatch }) {
  const { t } = useTranslation('arena');
  if (!match.games.length) return null;
  const from = (game: ArenaGame, player: 0 | 1) => (game.book[player] ? <small> · {t('games.book', { count: game.book[player] })}</small> : null);
  return (
    <table className="arena-games">
      <thead><tr><th>#</th><th>{t('games.white')}</th><th>{t('games.black')}</th><th>{t('games.result')}</th><th>{t('games.moves')}</th><th>{t('games.ending')}</th><td /></tr></thead>
      <tbody>
        {match.games.map(game => (
          <tr key={game.number}>
            <td>{game.number}</td>
            <td>{match.players[game.white].name}{from(game, game.white)}</td>
            <td>{match.players[1 - game.white].name}{from(game, (1 - game.white) as 0 | 1)}</td>
            <td><b>{game.result.replace(/1\/2/g, '½')}</b></td>
            <td>{Math.ceil(game.plies / 2)}</td>
            <td>{endingOf(game.termination, t)}{game.opening ? <small> · {openingLabel(game, t)}</small> : null}</td>
            <td>{game.moves?.length ? <Link to={arenaGamePath(match.id, game.number)}
              aria-label={match.games.length > 1 ? `${t('games.replay')} ${game.number}` : undefined}>{t('games.replay')}</Link> : null}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The moves of the game in play, with the judge's marks. */
export function LiveMoves({ current }: { current: Current }) {
  const badges = reviewBadges.use();
  const judgments = useMemo(() => new Map<number, AnalyzedMove>(current.notes.flatMap((note, ply) => (note.grade
    ? [[ply + 1, { ...note.grade, badge: badges ? note.grade.badge : undefined, ply: ply + 1, san: current.moves[ply].san, accuracy: note.grade.accuracy ?? 0 }] as const]
    : []))), [current, badges]);
  return <MoveList initialFen={START_FEN} moves={current.moves} cursor={current.moves.length} onSelect={() => {}} judgments={judgments} />;
}
