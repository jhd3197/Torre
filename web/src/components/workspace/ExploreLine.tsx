// A line played out on the board from a reviewed position: the move the engine preferred, the replies it
// expects and what each one does. It stands where the verdict was until you go back to the game.
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { startPly } from '../../lib/format';
import { sanText } from '../../lib/notation';
import type { MoveIdea } from '../../lib/moveIdeas';
import type { Move } from '../../types';

export interface ExploredLine {
  moves: Move[];
  /** The engine's score for its first move, as the side that plays it sees it, and the move played instead. */
  score?: string;
  instead?: { san: string; score: string };
}

export function ExploreLine({ initialFen, before, base, line, at, onGo, onMore, onLeave }: {
  initialFen: string;
  /** The game's moves; the line starts after the first `base` of them. */
  before: Move[];
  base: number;
  line: ExploredLine;
  /** How many of the line's moves are on the board. */
  at: number;
  onGo: (ply: number) => void;
  /** Carry the line on with the engine's next moves, once it has them. */
  onMore?: () => void;
  onLeave: () => void;
}) {
  const { t } = useTranslation('board');
  const { moves, score, instead } = line;
  const panel = useRef<HTMLDivElement>(null);
  // The button that opened the line is gone, so the keyboard lands here.
  useEffect(() => panel.current?.focus({ preventScroll: true }), []);

  // chess.js reads the moves; it loads the first time a line is opened.
  const [ideas, setIdeas] = useState<(MoveIdea | null)[]>([]);
  useEffect(() => {
    let live = true;
    import('../../lib/moveIdeas').then(({ moveIdeas }) => {
      if (live) setIdeas(moveIdeas(initialFen, before.slice(0, base).map(m => m.uci), moves.map(m => m.uci)));
    }, () => {});
    return () => { live = false; };
  }, [initialFen, before, base, moves]);
  const piece = (name?: string) => name && t(`pieces.${name}`);

  const first = startPly(initialFen) + base;
  const number = (i: number) => `${Math.floor((first + i) / 2) + 1}${(first + i) % 2 ? '…' : '.'}`;
  // The score belongs to the line's first move: trying another one there leaves it behind.
  const [opened] = useState(moves[0]?.uci);
  const scored = score && moves[0]?.uci === opened;

  return (
    <div className="move-verdict explore-line" ref={panel} tabIndex={-1} role="group" aria-label={t('explore.line')}>
      <strong>{t('explore.heading', { move: `${number(0)} ${sanText(moves[0]?.san ?? '')}` })}</strong>
      {scored && <p>{instead ? t('explore.scoreInstead', { score, san: instead.san, other: instead.score }) : t('explore.score', { score })}</p>}
      <p>{t('explore.hint')}</p>
      <ol>
        {moves.map((move, i) => {
          const idea = ideas[i];
          return (
            <li key={`${i}-${move.uci}`}>
              <button type="button" aria-current={at === i + 1 ? 'step' : undefined} onClick={() => onGo(base + i + 1)}>
                <span>{number(i)}</span><b>{sanText(move.san)}</b>
                <small>{idea && t(`explore.idea.${idea.key}`, { ...idea, piece: piece(idea.piece), other: piece(idea.other) })}</small>
              </button>
            </li>
          );
        })}
      </ol>
      <div className="explore-line__actions">
        <button type="button" className="button primary" onClick={onLeave}>{t('explore.back')}</button>
        {onMore && <button type="button" className="button" onClick={onMore}>{t('explore.more')}</button>}
      </div>
    </div>
  );
}
