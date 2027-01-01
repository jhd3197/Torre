// A match of your own on the stage: while it is played, and with its winner.
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Cast, type Act } from './Cast';
import { Duel, type DuelSide } from './Duel';
import { playerFigure, resultFigure } from './players';
import { Bubble, SpeechLine, useSmallStage, type Speech } from './Speech';
import { StageBoard } from './StageBoard';
import { endingOf, GamesTable, gradeOfNote, half, LiveMoves, pointsFor, progressText, Scoreboard, Tally } from './Tables';
import { Theatre } from './Theatre';
import { Confetti } from '../Confetti';
import { Mascot } from '../Reward';
import { useLiveComment } from '../../hooks/useLiveComment';
import { dollars } from '../../lib/format';
import { sanText } from '../../lib/notation';
import { arenaGamePath } from '../../lib/routes';
import { reviewBadges } from '../../lib/settings';
import { whiteShare } from '../../lib/arenaShows';
import type { ArenaMatch, ArenaMoveNote, ArenaPlayer, Color, Grade } from '../../types';

const SLIPS: Grade[] = ['miss', 'mistake', 'blunder'];
const SHINES: Grade[] = ['brilliant', 'great'];

/** White's part of the winning chances after the last move, from the judge. */
function shareOf({ board, judge }: NonNullable<ArenaMatch['current']>): number {
  if (board.result) return board.result === '1-0' ? 100 : board.result === '0-1' ? 0 : 50;
  if (!judge) return 50;
  return whiteShare(judge.mate !== null ? `m${judge.mate}` : judge.cp);
}

/** Impossible moves a side tried in the game in play. */
const triedIn = (notes: ArenaMoveNote[], side: Color) =>
  notes.reduce((sum, note, ply) => sum + (ply % 2 === (side === 'white' ? 0 : 1) ? note.ai?.impossible?.length ?? 0 : 0), 0);

export function LiveMatch({ match, running, onStop }: { match: ArenaMatch; running: boolean; onStop: () => void }) {
  const { t } = useTranslation('arena');
  const { current } = match;
  // One game needs no counting; a longer match shows which game it is and the score between the two.
  const series = match.settings.games > 1;
  const deck = (line: ReactNode) => (
    <div className="hall-deck own-deck">
      {line}
      {series && current && <div className="own-game"><p role="status">{progressText(match, running, t)}</p><Scoreboard match={match} /></div>}
      {running && <button type="button" className="button own-stop" onClick={onStop}>{t('stop')}</button>}
    </div>
  );
  if (!current) return (
    <section className="arena-hall live arriving" aria-label={t('own.live')}>
      <Theatre closed="shut" front={deck(
        <div className="hall-line">
          <Mascot pose="wave" size={84} />
          {match.players.some(player => player.masterId) && <p>{t('score.preparing')}</p>}
        </div>,
      )}>
        <Duel sides={match.players.map((player): DuelSide => ({ name: player.name, figure: playerFigure(player) })) as [DuelSide, DuelSide]}>
          <h1>{t('own.soon')}</h1>
        </Duel>
      </Theatre>
    </section>
  );

  return <LiveStage match={match} current={current} running={running} deck={deck} />;
}

/** The game in play. */
function LiveStage({ match, current, running, deck }: { match: ArenaMatch; current: NonNullable<ArenaMatch['current']>; running: boolean; deck: (line: ReactNode) => ReactNode }) {
  const { t } = useTranslation(['arena', 'board']);
  const small = useSmallStage();
  const badges = reviewBadges.use();
  const ply = current.moves.length, move = current.moves.at(-1), note = current.notes.at(-1);
  const mover: Color = ply % 2 ? 'white' : 'black';
  const at = (side: Color) => match.players[side === 'white' ? current.white : 1 - current.white];
  const grades = current.notes.map(each => gradeOfNote(each, badges));
  const grade = grades.at(-1) ?? null;
  const comment = useLiveComment(current, grades, !note?.book ? ''
    : t('book.line', { name: at(mover).name, count: note.book.count, total: note.book.total }));
  const said = comment && current.moves[comment.ply - 1];
  const result = current.board.result;
  const winner = result === '1-0' ? 'white' : result === '0-1' ? 'black' : null;
  const finished = result ? match.games.find(game => game.number === current.number) : undefined;
  const speech: Speech | null = !note?.ai || result ? null
    : note.ai.rescued ? { side: mover, text: t('show.randomNote') }
    : note.ai.reason ? { side: mover, text: note.ai.reason, own: true } : null;
  const act: Act = !move ? null : result ? (winner === mover ? 'win' : null) : grade && SLIPS.includes(grade) ? 'slip' : grade && SHINES.includes(grade) ? 'shine' : 'move';

  /** The line under a name: what the player is doing or what it is, and what a language model has cost so far. An engine's
   *  name already holds its rating. */
  const plate = (player: ArenaPlayer, side: Color) => {
    if (!player.ai) return <span>{player.elo && !player.name.endsWith(String(player.elo)) ? t('setup.rating', { elo: player.elo }) : t('show.engine')}</span>;
    const tries = triedIn(current.notes, side), cost = match.cost?.[match.players.indexOf(player)];
    const thinking = running && !result && current.board.turn === side;
    return (
      <span className={tries && !thinking ? 'cast-tries' : undefined}>
        {thinking ? t('ai.thinking') : tries ? t('show.impossible', { count: tries }) : t('show.model')}{cost ? ` · ${dollars(cost)}` : ''}
      </span>
    );
  };
  const cast = (side: Color) => (
    <Cast side={side} name={at(side).name} figure={playerFigure(at(side))} act={mover === side ? act : null} beat={ply} wreath={winner === side} note={plate(at(side), side)}>
      {!small && speech?.side === side && <Bubble speech={speech} />}
    </Cast>
  );
  return (
    <>
    <section className="arena-hall live" aria-label={t('own.live')} data-light={speech?.side ?? winner ?? undefined}>
      <h1 className="sr-only">{t('own.live')}</h1>
      <Theatre closed={null} stir={result ? ply : null} front={(
        deck(small && speech ? <SpeechLine speech={speech} face={playerFigure(at(speech.side))} /> : (
          <div className="hall-line">
            <Mascot pose={winner ? 'cheer' : 'neutral'} size={84} />
            <p aria-live="polite">
              {finished ? <strong>{t(winner ? 'show.won' : 'show.drawn', { name: winner && at(winner).name, ending: endingOf(finished.termination, t) })}</strong>
                : said ? <><b>{Math.ceil(comment.ply / 2)}{comment.ply % 2 ? '.' : '…'} {sanText(said.san)}</b> {comment.text}</> : null}
            </p>
          </div>
        ))
      )}>
        <div className="stage-floor">
          {cast('white')}
          <StageBoard share={shareOf(current)} board={current.board} lastMove={current.lastMove}
            label={move ? t('show.boardAfter', { move: `${Math.ceil(ply / 2)}${ply % 2 ? '.' : '…'} ${move.san}` }) : t('show.boardStart')}
            gradeMark={move && grade && (SLIPS.includes(grade) || SHINES.includes(grade)) ? { square: move.uci.slice(2, 4), grade } : null} />
          {cast('black')}
        </div>
      </Theatre>
    </section>
    <details className="made own-numbers">
      <summary>{t('own.numbers')}</summary>
      <div className="own-tables">
        <LiveMoves current={current} />
        <Tally match={match} />
        <GamesTable match={match} />
      </div>
    </details>
    </>
  );
}

/** A finished match: the winner with a wreath, the score between them, then how each side played, and the games. */
export function MatchResult({ match, canRematch, left, onRematch, onNew, onLive }: {
  match: ArenaMatch;
  canRematch: boolean;
  /** Matches with an AI model that are left this month, after one with an AI model on a host that counts them. */
  left?: number;
  onRematch: () => void;
  onNew: () => void;
  /** Back to the match that is being played while an older one is looked at. */
  onLive?: () => void;
}) {
  const { t } = useTranslation('arena');
  const [a, b] = match.score;
  const winner = a === b ? null : a > b ? 0 : 1;
  const count = (player: 0 | 1, points: string) => match.games.filter(game => pointsFor(game, player) === points).length;
  // One game that was played to its end needs no sentence about the match, only how it ended.
  const only = match.settings.games === 1 && match.games.length === 1 && match.games[0].result !== '*' ? match.games[0] : null;
  return (
    <>
    <section className="arena-hall result" aria-labelledby="arena-winner">
      <Theatre closed={null} stir={match.id} front={<>
        <div className="hall-deck own-deck">
          <div className="hall-line">
            <Mascot pose={winner === null ? 'relieved' : 'cheer'} size={84} />
            <p role="status">
              {only ? `${endingOf(only.termination, t)}.` : progressText(match, false, t)}
              {left !== undefined && <small>{left ? t('own.left', { count: left }) : t('own.leftNone')}</small>}
            </p>
          </div>
          {only?.moves?.length ? <Link className="button" to={arenaGamePath(match.id, only.number)}>{t('games.replay')}</Link> : null}
          {onLive ? <button type="button" className="button primary" onClick={onLive}>{t('close')}</button> : <>
            <button type="button" className="button" onClick={onNew}>{t('result.newMatch')}</button>
            <button type="button" className="button primary" disabled={!canRematch} onClick={onRematch}>{t('result.rematch')}</button>
          </>}
        </div>
      </>}>
        <Duel sides={match.players.map((player, index): DuelSide => ({
          name: player.name, figure: resultFigure(player, winner === null ? null : winner === index), winner: winner === index,
          tried: match.impossible?.[index] ? t('show.impossible', { count: match.impossible[index] }) : undefined,
        })) as [DuelSide, DuelSide]}>
          <h1 id="arena-winner">{winner === null ? t('result.draw') : t('result.wins', { name: match.players[winner].name })}</h1>
          <p className="duel-score" role="img" aria-label={`${t('score.label')}: ${match.players[0].name} ${half(a)}, ${match.players[1].name} ${half(b)}`}><b>{half(a)}</b><i>–</i><b>{half(b)}</b></p>
        </Duel>
        {winner !== null && <Confetti />}
      </Theatre>
    </section>
    {!only && <GamesTable match={match} />}
    {match.games.length > 0 && (
      <details className="made own-numbers">
        <summary>{t('tally.label')}</summary>
        <Tally match={match} rows={match.games.length > 1 && <>
          <tr><th scope="row">{t('tally.wins')}</th><td>{count(0, '1')}</td><td>{count(1, '1')}</td></tr>
          <tr><th scope="row">{t('tally.draws')}</th><td>{count(0, '½')}</td><td>{count(1, '½')}</td></tr>
        </>} />
        {match.cost && match.cost[0] + match.cost[1] > 0 && (
          <p>{t('ai.spent', { first: match.players[0].name, a: dollars(match.cost[0]), second: match.players[1].name, b: dollars(match.cost[1]) })}</p>
        )}
      </details>
    )}
    </>
  );
}
