// The row of positions on /train (drill_row.py). Its address says which one: the day's own row, the exercises of
// finished lessons, one weakness, or one part of the game.
import type { TFunction } from 'i18next';
import type { Color, DrillAnswer, DrillCard, DrillDeck } from '../../types';

export interface Run { only?: 'lessons'; skill?: string; phase?: 'opening' | 'middlegame' | 'endgame' }
type T = TFunction<'train'>;

const PHASES = ['opening', 'middlegame', 'endgame'] as const;

export function runOf(params: URLSearchParams): Run {
  const skill = params.get('skill'), phase = PHASES.find(name => name === params.get('phase'));
  return params.get('only') === 'lessons' ? { only: 'lessons' } : skill ? { skill } : phase ? { phase } : {};
}

export const runQuery = (run: Run) => new URLSearchParams(Object.entries(run) as [string, string][]).toString();

/** The name of a run. The day's own row needs none: the menu says where you are. */
export const runName = (run: Run, deck: DrillDeck | null, t: T): string | null =>
  run.only ? t('name.lessons') : run.phase ? t(`name.${run.phase}`) : deck?.title ?? null;

export const isFixed = (status: DrillDeck['row'][number]['status']) => status === 'right' || status === 'fixed';
export const sideOf = (card: DrillCard): Color => (card.fen.split(' ')[1] === 'b' ? 'black' : 'white');

/** A pawn says little about why a move is good, so only pieces are named. */
const piece = (letter: string | null | undefined, t: T) => (letter && letter !== 'p' ? t(`piece.${letter}`) : null);

/** What the position asks. */
export function askWords(card: DrillCard, again: boolean, t: T): string[] {
  if (card.source === 'lesson') return [t('ask.lesson', { title: card.lesson_title ?? card.lesson }), t('ask.findLesson')];
  if (card.mate) return [t('ask.mate', { count: card.mate }), t('ask.findMate', { count: card.mate })];
  return [t(again ? 'ask.again' : 'ask.played', { move: card.played }), t('ask.find')];
}

/** What the move from the game cost: a piece, or your chances. */
function cost(card: DrillCard, { played, why }: DrillAnswer, t: T): string[] {
  const wins = piece(why?.reply_wins, t);
  if (why?.reply_san && wins) return [t('said.replyWins', { played, reply: why.reply_san, piece: wins })];
  if (card.win_before == null || card.win_after == null) return [];
  return [t('said.drop', { played, before: Math.round(card.win_before), now: Math.round(card.win_after) })];
}

/** Why the better move is better, and what to do next time, or else what the old move cost. */
export function betterWords(card: DrillCard, answer: DrillAnswer, t: T): string[] {
  const { san: move, best_san: best, why } = answer, wins = piece(why?.best_wins, t);
  const first = answer.verdict === 'mate' ? t('said.mate')
    : answer.correct ? (answer.verdict === 'best' ? wins ? t('said.bestWins', { move, piece: wins }) : t('said.best', { move })
      : card.source === 'lesson' ? t('said.goodLesson') : t('said.good', { best }))
    : wins ? t('said.wasWins', { best, piece: wins }) : card.mate ? t('said.wasMate', { best }) : t('said.was', { best });
  // The advice for a tactic you allowed describes the opponent's move, so it stands with the old move only.
  const advice = why?.rule && (why.kind === 'missed' || why.skill === 'hanging-piece') ? [why.rule] : cost(card, answer, t);
  return [first, ...advice];
}

/** The opponent's answer that shows it: it wins a piece, or it is what the move allowed. */
export const tellingReply = ({ why }: DrillAnswer) =>
  (why?.reply && ((why.reply_wins && why.reply_wins !== 'p') || why.kind === 'allowed') ? why.reply : null);

/** What was wrong with the move from the game. */
export function playedWords(card: DrillCard, answer: DrillAnswer, t: T): string[] {
  const { line, reply_san: reply, reply_wins: wins } = answer.why ?? {}, lost = cost(card, answer, t);
  if (line && !(reply && piece(wins, t))) return [line];
  return lost.length || !reply ? lost : [t('said.reply', { played: answer.played, reply })];
}
