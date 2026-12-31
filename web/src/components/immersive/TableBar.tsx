import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AudioSwitches } from '../QuickSettings';
import { Dialog } from '../Dialog';
import { Glyph } from '../Glyph';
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
            <Glyph name="history" size={24} />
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
            <Glyph name="sliders" size={24} />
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
            <Glyph name="cross" size={22} />
          </button>
        </header>
        {panel === 'moves' ? (
          history
        ) : (
          <>
            <AudioSwitches />
            <WindowControls immersive />
            {settings}
          </>
        )}
      </Dialog>
    </>
  );
}
