// The board screens on a phone: a slim header, the moves as one swipeable row, and big thumb buttons.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AudioSwitches } from '../QuickSettings';
import { Dialog } from '../Dialog';
import { Glyph, type Mark } from '../Glyph';
import { useSounds } from '../../hooks/useSounds';
import { MOVE_SOUNDS, moveSoundStyle } from '../../lib/audio';
import { BOARD_THEMES, boardTheme, createFlag, dragPieces } from '../../lib/settings';
import { startPly } from '../../lib/format';
import { GRADE_INFO, gradeIcon, gradeOf, marked } from '../../lib/grades';
import type { AnalyzedMove, Move } from '../../types';
import { sanText } from '../../lib/notation';

export interface PhoneHeadProps {
  title: ReactNode;
  sub?: ReactNode;
  /** Where the back arrow goes. */
  back: string;
  backState?: unknown;
  /** Extra buttons beside Flip (a review's More menu). */
  tools?: ReactNode;
}

export const BACK_ICON = <Glyph name="left" size={24} />;
export const NEXT_ICON = <Glyph name="right" size={24} />;
export const FLIP_ICON = <Glyph name="flip" size={22} />;

/** Back on the left, the game's name in the middle, Flip on the right. */
export function PhoneHead({ title, sub, back, backState, tools, onFlip }: PhoneHeadProps & { onFlip: () => void }) {
  const { t } = useTranslation('board');
  return (
    <header className="phone-head">
      <Link className="phone-icon-button" to={back} state={backState} aria-label={t('phone.back')}>{BACK_ICON}</Link>
      <div className="phone-head-title">
        <h1 id="page-title">{title}</h1>
        {sub && <span>{sub}</span>}
      </div>
      {tools}
      <button type="button" className="phone-icon-button" id="flip" title={t('workspace.flipTitle')} aria-label={t('workspace.flip')} onClick={onFlip}>{FLIP_ICON}</button>
    </header>
  );
}

const ACTION_MARKS = {
  options: 'sliders', undo: 'undo', flag: 'flag', plus: 'plus', search: 'search', repeat: 'repeat', trophy: 'trophy', exit: 'exit',
  back: 'left', play: 'play', hint: 'hint', target: 'target',
} satisfies Record<string, Mark>;

/** One of a game's bottom buttons: an icon over a short word, with the whole thing it does in `name` when the word
 *  leaves something out. A `to` makes it a link. */
export function PhoneAction({ icon, label, name, onClick, to, state, tone, id, disabled, pressed }: {
  icon: keyof typeof ACTION_MARKS; label: string; name?: string; onClick?: () => void; to?: string; state?: unknown; tone?: 'primary' | 'danger' | 'ask'; id?: string; disabled?: boolean;
  /** For a button that stays on until it is pressed again. */
  pressed?: boolean;
}) {
  const body = <>
    <Glyph name={ACTION_MARKS[icon]} size={22} />
    {label}
  </>;
  const className = `phone-action${tone ? ` ${tone}` : ''}`;
  return to
    ? <Link className={className} id={id} aria-label={name} to={to} state={state}>{body}</Link>
    : <button type="button" className={className} id={id} aria-label={name} onClick={onClick} disabled={disabled} aria-pressed={pressed}>{body}</button>;
}

export const darkTable = createFlag('chess-jd-dark-table', true);

/** A short route to the same board preferences while a game is in progress. */
export function PhoneTableOptions() {
  const { t } = useTranslation('play');
  const [open, setOpen] = useState(false);
  const dark = darkTable.use();
  const drag = dragPieces.use();
  const theme = boardTheme.use();
  const style = moveSoundStyle.use();
  const sounds = useSounds();
  return <>
    <PhoneAction id="table-options" icon="options" label={t('phone.options')} onClick={() => setOpen(true)} />
    <Dialog id="table-preferences" open={open} onClose={() => setOpen(false)}>
      <h2>{t('game.settings')}</h2>
      <AudioSwitches />
      <fieldset>
        <legend>{t('settings:sound.moveSound')}</legend>
        <div className="sound-choices">
          {MOVE_SOUNDS.map(value => (
            <button type="button" key={value} aria-pressed={value === style} onClick={() => {
              moveSoundStyle.set(value);
              sounds.move();
            }}>{t(`settings:sound.moveSounds.${value}`)}</button>
          ))}
        </div>
      </fieldset>
      <label>{t('settings:board.title')}
        <select value={theme} onChange={e => boardTheme.set(e.target.value as typeof theme)}>
          {BOARD_THEMES.map(value => <option value={value} key={value}>{t(`settings:board.themes.${value}`)}</option>)}
        </select>
      </label>
      <label>{t('settings:board.drag')}
        <input type="checkbox" checked={drag} onChange={e => dragPieces.set(e.target.checked)} />
      </label>
      <label>{t('phone.darkTable')}
        <input type="checkbox" checked={dark} onChange={e => darkTable.set(e.target.checked)} />
      </label>
      <button type="button" className="button primary" onClick={() => setOpen(false)}>{t('phone.done')}</button>
    </Dialog>
  </>;
}

/** Every move as a chip in one row that scrolls sideways, the current one kept in view. */
export function MoveStrip({ initialFen, moves, cursor, onSelect, judgments }: {
  initialFen: string; moves: Move[]; cursor: number; onSelect: (ply: number) => void; judgments?: Map<number, AnalyzedMove>;
}) {
  const { t } = useTranslation('board');
  const ref = useRef<HTMLOListElement>(null);
  const first = startPly(initialFen);

  useEffect(() => {
    const strip = ref.current, current = strip?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!strip) return;
    // Keep the current move in the middle, or the newest at the end while playing on.
    const left = current ? current.offsetLeft - strip.clientWidth / 2 + current.offsetWidth / 2 : 0;
    strip.scrollTo?.({ left, behavior: 'smooth' });
  }, [cursor, moves.length]);

  if (!moves.length) return <p className="move-strip empty">{t('phone.movesEmpty')}</p>;
  return (
    <ol className="move-strip" ref={ref} aria-label={t('moves.label')}>
      {moves.map((move, i) => {
        const ply = first + i, n = Math.floor(ply / 2) + 1, white = ply % 2 === 0;
        const judged = judgments?.get(i + 1), grade = judged ? gradeOf(judged) : null;
        const kind = grade && marked(grade) ? grade : null;
        const current = cursor === i + 1;
        return (
          <li key={i}>
            <button type="button" aria-current={current ? 'step' : undefined} className={kind ? `move-${kind}` : undefined}
              aria-label={t('moves.goTo', { number: n, san: move.san, grade: kind ? `, ${t(`grades.${kind}.short`)}` : '' })}
              onClick={() => onSelect(i + 1)}>
              {(white || i === 0) && <span className="move-strip-number">{white ? `${n}.` : `${n}…`}</span>}
              {sanText(move.san)}
              {kind && <img src={gradeIcon(kind)} alt={GRADE_INFO[kind].symbol} width="16" height="16" />}
            </button>
          </li>
        );
      })}
    </ol>
  );
}
