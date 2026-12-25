import { useTranslation } from 'react-i18next';
import { ChessBoard, type ChessBoardProps } from '../../components/ChessBoard';
import { lessonHighlights } from '../../lib/settings';
import type { BoardState } from '../../types';
import { namedSquares } from './text';

/** The king controls its neighbours, even the ones it cannot legally step onto.
 * The server's legal list also accounts for captures and lines opened by moving the king. */
function kingSteps(board: BoardState) {
  const steps: Record<string, 'open' | 'blocked'> = {};
  if (!board.check && board.termination !== 'stalemate') return steps;
  const king = board.check ?? Object.keys(board.pieces).find(s => board.pieces[s] === (board.turn === 'white' ? 'K' : 'k'));
  if (king) {
    for (const [square, control] of Object.entries(board.control)) {
      if (control[board.turn].includes(king)) steps[square] = board.legal.includes(king + square) ? 'open' : 'blocked';
    }
  }
  return steps;
}

/** Optional lights supplement the lesson's own diagrams and any hints the player requested. */
export function LessonBoard({ cue, showEscapes, ...props }: ChessBoardProps & {
  cue?: string | string[] | null;
  showEscapes?: boolean;
}) {
  const { t } = useTranslation('lessons');
  const enabled = lessonHighlights.use();
  const { board, annotations } = props;
  if (!enabled || !board) return <ChessBoard {...props} />;

  const named = Array.isArray(cue) ? cue : namedSquares(cue ?? '');
  const lit = named.length ? named : annotations?.map(mark => mark.to) ?? [];
  const steps = showEscapes ? kingSteps(board) : {};
  const open = Object.keys(steps).filter(square => steps[square] === 'open');
  const blocked = Object.keys(steps).filter(square => steps[square] === 'blocked');
  return (
    <>
      <ChessBoard {...props} squareOverlay={square => {
        const light = lit.includes(square);
        if (!light && !steps[square]) return null;
        const label = !steps[square] && !board.pieces[square] && !props.movable && !props.nextMove &&
          !annotations?.some(mark => mark.to === square);
        return (
          <span aria-hidden="true" className={`lesson-light${light ? ' lit' : ''}`} data-escape={steps[square]}>
            {label && <b>{square}</b>}
          </span>
        );
      }} />
      {(open.length > 0 || blocked.length > 0) && (
        <div className="king-steps">
          <strong>{board.termination === 'stalemate' ? t('view.stalemate')
            : board.termination === 'checkmate' ? t('view.checkmate') : t('view.inCheck')}</strong>
          {open.length > 0 && <span data-escape="open">{t('view.kingCanMove')} <b>{open.join(', ')}</b></span>}
          {blocked.length > 0 && <span data-escape="blocked">{t('view.kingBlocked')} <b>{blocked.join(', ')}</b></span>}
        </div>
      )}
    </>
  );
}
