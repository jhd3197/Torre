// The board on the stage. It is there to be watched, not touched, and the swing above it shows who is ahead.
import type { ComponentProps, ReactNode, Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { ChessBoard } from '../ChessBoard';
import { usePlanning } from '../../hooks/usePlanning';

type Drawn = Pick<ComponentProps<typeof ChessBoard>, 'board' | 'lastMove' | 'annotations' | 'squareOverlay' | 'gradeMark'>;

/** `share`: White's part of the winning chances, 0 to 100. */
export function StageBoard({ share, label, boardRef, children, ...drawn }: Drawn & { share: number; label: string; boardRef?: Ref<HTMLDivElement>; children?: ReactNode }) {
  const { t } = useTranslation('arena');
  const planning = usePlanning(drawn.board);
  return (
    <div className="hall-middle">
      <div className="hall-swing" role="img" aria-label={t(`show.${share > 55 ? 'whiteAhead' : share < 45 ? 'blackAhead' : 'level'}`)}>
        <span style={{ width: `${share}%` }} />
      </div>
      <div className="hall-board" ref={boardRef} role="img" aria-label={label}>
        <div inert><ChessBoard {...drawn} flipped={false} planning={planning} movable={false} offline /></div>
      </div>
      {children}
    </div>
  );
}
