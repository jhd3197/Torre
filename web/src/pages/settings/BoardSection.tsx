// Board & pieces: a live board that shows each choice at once, and what there is to choose from: the pieces, the
// board, and what happens on it in a game.
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import type { Look, LookKind } from '../../components/settings/houseLooks';
import { useLooks } from '../../components/settings/Looks';
import { fenCells } from '../../lib/boardTools';
import { pieceSrc, usePieceSet } from '../../lib/pieces';
import { autoQueen, coordinates, createSetting, dragPieces, lastMoveHighlight, legalDots, motionReduced, MOVE_ANIMATIONS, moveAnimation } from '../../lib/settings';
import { anchorId, ChoiceRow, FlagSwitch } from './controls';
import { folded } from './search';

// The live board: a Ruy Lopez after 3.Bb5, the bishop's move highlighted and Black's knight picked up.
const PREVIEW_FEN = 'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3';
const PREVIEW_LAST = ['f1', 'b5'];
const PREVIEW_PICKED = 'c6';
const PREVIEW_TARGETS = ['b8', 'e7', 'a5', 'b4', 'd4'];
const squareAt = (i: number) => `${'abcdefgh'[i % 8]}${8 - Math.floor(i / 8)}`;

function LiveBoard() {
  const { t } = useTranslation('settings');
  const board = useRef<HTMLDivElement>(null);
  const pieceSet = usePieceSet(), animation = moveAnimation.use();
  const showCoordinates = coordinates.use(), showLast = lastMoveHighlight.use(), showTargets = legalDots.use();

  // New pieces hop onto their squares, and the bishop repeats its move at the speed that was just picked.
  const shown = useRef({ pieceSet, animation });
  useLayoutEffect(() => {
    const before = shown.current;
    shown.current = { pieceSet, animation };
    if (motionReduced() || typeof board.current?.animate !== 'function') return;
    const squares = [...board.current.children] as HTMLElement[];
    if (before.pieceSet !== pieceSet) squares.forEach((square, i) => square.querySelector('img')?.animate(
      [{ transform: 'none' }, { transform: 'translateY(-26%)', easing: 'ease-in' }, { transform: 'none' }],
      { duration: 300, delay: (i % 8 + Math.floor(i / 8)) * 18, easing: 'ease-out' }));
    if (before.animation !== animation && animation !== 'off') squares[25].querySelector('img')?.animate(
      [{ transform: `translate(${400 / .85}%, ${400 / .85}%)` }, { transform: 'none' }],
      { duration: animation === 'fast' ? 95 : 190, easing: 'cubic-bezier(.2,.7,.25,1)', fill: 'backwards', delay: 120 });
  }, [pieceSet, animation]);

  return (
    <figure className="looks-board">
      <div ref={board} className={`settings-preview-board pieces-${pieceSet}`} role="img" aria-label={t('display.preview')}>
        {fenCells(PREVIEW_FEN).map((piece, i) => {
          const square = squareAt(i);
          const classes = ['square', (Math.floor(i / 8) + i) % 2 && 'dark', showLast && PREVIEW_LAST.includes(square) && 'last-move',
            square === PREVIEW_PICKED && 'selected', showTargets && PREVIEW_TARGETS.includes(square) && 'legal'].filter(Boolean).join(' ');
          return (
            <span key={square} className={classes}>
              {piece && <img src={pieceSrc(piece, pieceSet)} alt="" />}
              {showCoordinates && i % 8 === 0 && <span className="coordinate rank">{square[1]}</span>}
              {showCoordinates && i >= 56 && <span className="coordinate file">{square[0]}</span>}
            </span>
          );
        })}
      </div>
    </figure>
  );
}

/** A list of pictures. The arrow keys walk through it, so a hundred of them are one stop for the Tab key. */
function Tiles({ kind, looks, chosen, going, label, onPick }: {
  kind: LookKind; looks: Look[]; chosen: string; going: string; label: string; onPick: (id: string) => void;
}) {
  const [at, setAt] = useState('');
  const stop = [at, chosen].find(id => looks.some(look => look.id === id)) ?? looks[0]?.id;
  function walk(event: KeyboardEvent<HTMLDivElement>) {
    const tiles = [...event.currentTarget.children] as HTMLElement[];
    const from = tiles.indexOf(document.activeElement as HTMLElement);
    const across = Math.max(1, tiles.filter(tile => tile.offsetTop === tiles[0].offsetTop).length);
    const to = ({ ArrowRight: from + 1, ArrowLeft: from - 1, ArrowDown: from + across, ArrowUp: from - across, Home: 0, End: tiles.length - 1 } as Record<string, number>)[event.key];
    if (to === undefined) return;
    event.preventDefault();
    tiles[to]?.focus();
  }
  return (
    <div className={`looks-tiles of-${kind}`} role="listbox" aria-label={label} onKeyDown={walk}>
      {looks.map(({ id, name, picture }) => (
        <button key={id} type="button" role="option" className="look" aria-selected={id === chosen} aria-label={name} data-tip={name} data-tip-side="below"
          aria-busy={id === going || undefined} tabIndex={id === stop ? 0 : -1} onFocus={() => setAt(id)} onClick={() => onPick(id)}>
          {picture}
        </button>
      ))}
    </div>
  );
}

/** From this many on there is a search box, and what was used last stands on top. */
const MANY = 13;
const LATELY = 5;
const used: Record<LookKind, ReturnType<typeof createSetting<string>>> = {
  pieces: createSetting<string>('chess-jd-used-pieces', '', () => true),
  board: createSetting<string>('chess-jd-used-boards', '', () => true),
};
const usedIds = (kind: LookKind) => used[kind].get().split(',').filter(Boolean);

function LookPicker({ kind, label }: { kind: LookKind; label: string }) {
  const { t } = useTranslation('settings');
  const { all, chosen, choose, more } = useLooks(kind);
  const [query, setQuery] = useState('');
  const [going, setGoing] = useState('');
  const [failed, setFailed] = useState(false);
  // The row keeps its order while the page is open, so nothing moves under the finger.
  const [before] = useState(() => usedIds(kind));
  useEffect(() => { used[kind].set([chosen, ...usedIds(kind).filter(id => id !== chosen)].slice(0, LATELY + 1).join(',')); }, [kind, chosen]);

  async function pick(id: string) {
    if (id === chosen || going) return;
    setFailed(false);
    setGoing(id);
    const worked = await choose(id);
    setGoing('');
    setFailed(!worked);
  }
  const many = all.length >= MANY;
  const words = many ? folded(query).split(/\s+/).filter(Boolean) : [];
  const found = words.length ? all.filter(look => words.every(word => folded(`${look.name} ${look.words ?? ''}`).includes(word))) : all;
  const lately = many && !words.length ? before.flatMap(id => all.find(look => look.id === id) ?? []).slice(0, LATELY) : [];
  const tiles = { kind, chosen, going, onPick: (id: string) => void pick(id) };
  return (
    <>
      {many && <input type="search" className="settings-search" value={query} aria-label={t('looks.search')} placeholder={t('looks.search')}
        onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setQuery(''); }} />}
      {failed && <p className="settings-problem" role="alert">{t('account.unsaved')}</p>}
      {lately.length > 1 && <>
        <h4>{t('looks.lately')}</h4>
        <Tiles looks={lately} label={t('looks.lately')} {...tiles} />
        <h4>{t('looks.all')}</h4>
      </>}
      {found.length > 0 ? <Tiles looks={found} label={label} {...tiles} /> : <p className="settings-section-note" role="status">{t('looks.none')}</p>}
      {more && (
        <Link className="looks-more" to={more.to}>
          <span aria-hidden="true">{more.pictures.map((picture, i) => <i key={i}>{picture}</i>)}</span>
          <b>{more.name}</b>
        </Link>
      )}
    </>
  );
}

const TABS = ['pieces', 'board', 'game'] as const;
type Tab = typeof TABS[number];
const TAB_IDS: Record<Tab, string> = { pieces: anchorId('pieces.label'), board: anchorId('board.title'), game: anchorId('board.behaviour') };
/** Where a search result lies, from the address of its row. */
const tabOf = (hash: string): Tab | undefined => TABS.find(tab => hash === `#${TAB_IDS[tab]}`) ?? (hash.startsWith('#setting-board-') ? 'game' : undefined);

function LookTab({ kind, ...button }: { kind: LookKind; label: string; chosen: boolean; onClick: () => void }) {
  const { all, chosen } = useLooks(kind);
  const look = all.find(({ id }) => id === chosen);
  return <TabButton id={TAB_IDS[kind]} picture={look?.picture} value={look?.name} {...button} />;
}

function TabButton({ id, picture, label, value, chosen, onClick }: {
  id: string; picture: Look['picture']; label: string; value?: string; chosen: boolean; onClick: () => void;
}) {
  return (
    <button id={id} type="button" className="looks-tab" aria-pressed={chosen} onClick={onClick}>
      <span aria-hidden="true">{picture}</span>
      <strong>{label}{value && <small>{value}</small>}</strong>
    </button>
  );
}

export function BoardSection() {
  const { t } = useTranslation('settings');
  const { hash, key } = useLocation();
  const [tab, setTab] = useState<Tab>(() => tabOf(hash) ?? 'pieces');
  // A search result opens its tab in the same pass, so the page can scroll to the row.
  const [seen, setSeen] = useState(key);
  if (seen !== key) {
    setSeen(key);
    setTab(tabOf(hash) ?? tab);
  }
  const button = (name: Tab) => ({ chosen: tab === name, onClick: () => setTab(name) });
  return (
    <div className="looks">
      <div className="looks-stand">
        <LiveBoard />
        <div className="looks-tabs" role="group" aria-label={t('display.title')}>
          <LookTab kind="pieces" label={t('pieces.label')} {...button('pieces')} />
          <LookTab kind="board" label={t('board.title')} {...button('board')} />
          <TabButton id={TAB_IDS.game} label={t('board.behaviour')} {...button('game')}
            picture={<img src="art/mascot/small/move-piece.webp" width="192" height="192" alt="" />} />
        </div>
      </div>
      <div className="looks-panel" hidden={tab !== 'pieces'}><LookPicker kind="pieces" label={t('pieces.label')} /></div>
      <div className="looks-panel" hidden={tab !== 'board'}><LookPicker kind="board" label={t('board.title')} /></div>
      <div className="looks-panel" hidden={tab !== 'game'}>
        <FlagSwitch setting={coordinates} text="board.coordinates" />
        <FlagSwitch setting={lastMoveHighlight} text="board.lastMove" />
        <FlagSwitch setting={legalDots} text="board.legalDots" />
        <ChoiceRow setting={moveAnimation} values={MOVE_ANIMATIONS} text="board.animation" group="board.animations" />
        <FlagSwitch setting={dragPieces} text="board.drag" />
        <FlagSwitch setting={autoQueen} text="board.autoQueen" />
      </div>
    </div>
  );
}
