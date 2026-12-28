import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog } from '../Dialog';
import { FLIP_ICON } from '../workspace/PhoneParts';
import { ViewPicker, WindowControls } from './PlayScene';

interface Props {
  phone: boolean;
  name: string;
  status: string;
  black: boolean;
  onFlip: () => void;
  history: ReactNode;
  settings: ReactNode;
  drawing: boolean;
  onStopDrawing: () => void;
  onCloseSettings: () => void;
}

// The table shares the normal Play commands. Only the requested panel opens
// over the scene, leaving the position and coach mounted behind it.
export function TableBar({
  phone,
  name,
  status,
  black,
  onFlip,
  history,
  settings,
  drawing,
  onStopDrawing,
  onCloseSettings,
}: Props) {
  const { t } = useTranslation('play');
  const [panel, setPanel] = useState<'moves' | 'settings' | null>(null);
  const close = () => {
    if (panel === 'settings') onCloseSettings();
    setPanel(null);
  };
  const moves = t('board:moves.heading');
  const options = t('game.settings');
  const title = panel === 'moves' ? moves : options;
  const flip = t('board:workspace.flip');
  return (
    <>
      <div className="table-bar">
        <div className="table-turn">
          <span className="turn-stone" data-black={black} aria-hidden="true" />
          <span role="status" id="board-status">
            {status}
          </span>
        </div>
        <ViewPicker compact={phone} />
        <div className="table-buttons">
          {drawing && (
            <button type="button" className="drawing" onClick={onStopDrawing}>
              {t('phone.done')}
            </button>
          )}
          <button
            type="button"
            aria-label={moves}
            title={moves}
            id="table-history"
            aria-haspopup="dialog"
            onClick={() => setPanel('moves')}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M3 11a9 9 0 1 1 2.5 7M3 5v6h6M12 7v5l3 2" />
            </svg>
          </button>
          <button type="button" aria-label={flip} title={flip} id="flip" onClick={onFlip}>
            {FLIP_ICON}
          </button>
          <button
            type="button"
            aria-label={options}
            title={options}
            id="table-menu"
            aria-haspopup="dialog"
            onClick={() => setPanel('settings')}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M3 7h3m5 0h10M3 17h10m5 0h3" />
              <circle cx="8.5" cy="7" r="2.5" />
              <circle cx="15.5" cy="17" r="2.5" />
            </svg>
          </button>
        </div>
      </div>
      <Dialog open={!!panel} id="table-sheet" label={title} onClose={close}>
        <header>
          <div>
            <h2>{title}</h2>
            <span>{name}</span>
          </div>
          <button type="button" onClick={close} aria-label={t('phone.done')}>
            ×
          </button>
        </header>
        {panel === 'moves' ? (
          history
        ) : (
          <>
            <WindowControls immersive />
            {settings}
          </>
        )}
      </Dialog>
    </>
  );
}
