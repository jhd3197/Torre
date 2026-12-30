// /openings: one scene with the picked opening, whose first moves play on a small board, and a shelf with all the
// others. Three moments need an opening: the first move with White, an answer to e4 and an answer to d4.
import { useEffect, useRef, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { BoardScene, Squares } from '../BoardScene';
import { Glyph } from '../Glyph';
import { PageTools } from '../PageTools';
import { PawnButton } from '../StartButton';
import { OPENING_COURSES } from '../../data/openingLines';
import { OPENING_STORIES } from '../../data/openings';
import { openingFamilyArt } from '../../lib/art';
import { relativeTime } from '../../lib/format';
import { answered, learnedOf, linesOf, momentOf, openingsAt, ownLines, PLACES, placeOf, readLine, suggested, type Learned, type OpeningCard, type OpeningDeck, type SavedLine } from '../../lib/openingCourse';
import { sanText } from '../../lib/notation';
import { openingPath, OPENING_OWN, OPENING_REPEAT } from '../../lib/routes';
import { pieceSrc, usePieceSet } from '../../lib/pieces';
import { motionReduced } from '../../lib/settings';
import { LiveBoard } from './LiveBoard';

export function OpeningRoom({ deck, picked, onRemove }: {
  deck: OpeningDeck;
  /** The opening in the address; none on the plain page, which starts with what is due. */
  picked?: string;
  onRemove: (line: SavedLine) => void;
}) {
  const { t } = useTranslation('openings');
  const waiting = deck.due > 0 && !picked && deck.card;
  const place = picked ? placeOf(picked) : waiting ? momentOf(waiting.color, waiting.line) : PLACES.find(one => !answered(one, deck.lines)) ?? 'white';
  const shown = picked ?? suggested(place, deck.lines);
  // On a phone the scene stands above the shelf: a tap down there brings it back into view.
  const scene = useRef<HTMLDivElement>(null);
  const came = useRef(picked);
  useEffect(() => {
    if (picked === came.current) return;
    came.current = picked;
    const top = scene.current?.getBoundingClientRect().top ?? 0;
    if (top < -40) scene.current?.scrollIntoView({ block: 'start', behavior: motionReduced() ? 'auto' : 'smooth' });
  }, [picked]);

  return (
    <div className="opening-room">
      <PageTools>
        <nav className="opening-places" aria-label={t('places.label')}>
          {PLACES.map(one => {
            const known = answered(one, deck.lines);
            return (
              <Link key={one} to={openingPath(suggested(one, deck.lines))} replace preventScrollReset aria-current={one === place ? 'true' : undefined}
                data-tip={known ? t('places.known') : t(`places.${one}Tip`)}>
                <span>{t(`places.${one}`)}</span>{known && <Glyph name="check" />}
              </Link>
            );
          })}
        </nav>
      </PageTools>
      <div ref={scene} className="scene-stage">
        {waiting ? <DueScene card={waiting} count={deck.due} /> : <Scene opening={shown} deck={deck} />}
      </div>
      <nav className="opening-shelf" aria-label={t('page.label')}>
        <ul style={{ '--count': openingsAt(place).length } as CSSProperties}>
          {openingsAt(place).map(key => {
            const learned = learnedOf(key, deck.lines);
            return (
              <li key={key}>
                <Link to={openingPath(key)} replace preventScrollReset aria-current={!waiting && key === shown ? 'true' : undefined}>
                  <img src={openingFamilyArt(key)} alt="" width="192" height="192" />
                  <strong>{OPENING_COURSES[key].short}</strong>
                  {learned.known > 0 && <Meter {...learned} />}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <OwnLines deck={deck} onRemove={onRemove} />
    </div>
  );
}

/** How much of an opening is in the player's head: a bar, and what it means in words. */
function Meter({ known, due, total }: Learned) {
  const { t } = useTranslation('openings');
  return <>
    <span className="opening-meter" aria-hidden="true"><i style={{ '--known': known / total } as CSSProperties} /></span>
    <small className={due ? 'due' : undefined}>{due ? t('room.due', { count: due }) : <><span aria-hidden="true">{known}/{total}</span><span className="sr-only">{t('room.known', { known, total })}</span></>}</small>
  </>;
}

function Scene({ opening, deck }: { opening: string; deck: OpeningDeck }) {
  const { t } = useTranslation('openings');
  const course = OPENING_COURSES[opening], story = OPENING_STORIES[opening];
  const learned = learnedOf(opening, deck.lines), { known, total } = learned, whole = known >= total;
  // What brings its moves back: the next repeat of the whole repertoire is the only date the server gives.
  const later = whole && !learned.due && deck.due === 0 && deck.next_due;
  const learn = openingPath(opening, 'learn'), repeat = openingPath(OPENING_REPEAT);
  return (
    <BoardScene place="openings" title={story.name}
      board={<LiveBoard moves={linesOf(opening)[0].moves} flipped={course.side === 'black'} label={t('room.play')} />}
      figure={<img key={opening} className="scene-figure" src={openingFamilyArt(opening)} alt="" width="192" height="192" data-tip={story.origin} tabIndex={0} />}>
      <p>{course.aim}</p>
      <p className="suits">{course.suits}</p>
      {known > 0 && <Squares known={known} total={total} label={t('room.known', { known, total })} />}
      <div className="scene-go">
        {!whole ? <PawnButton to={learn}>{known ? t('room.goOn') : t('room.learn')}</PawnButton>
          : learned.due ? <PawnButton to={repeat}>{t('due.start')}</PawnButton> : <Link className="button" to={learn}>{t('room.again')}</Link>}
        {whole && learned.due ? <Link className="text-button" to={learn}>{t('room.again')}</Link>
          : deck.due > 0 ? <Link className="text-button" to={repeat}>{t('due.title', { count: deck.due })}</Link>
          : later && <span>{t('room.back', { when: relativeTime(later) })}</span>}
      </div>
    </BoardScene>
  );
}

/** Moves are due: the first of them stands on the board already, as the question it is. */
function DueScene({ card, count }: { card: OpeningCard; count: number }) {
  const { t } = useTranslation('openings');
  const { moves } = readLine(card.line.join(' '));
  return (
    <BoardScene place="openings" title={t('due.title', { count })}
      board={<LiveBoard moves={moves} flipped={card.color === 'black'} label={t('room.play')} />}
      figure={<img className="scene-figure" src="art/mascot/study.webp" alt="" width="384" height="384" />}>
      <p>{t(card.color === 'white' ? 'due.white' : 'due.black')}</p>
      <div className="scene-go"><PawnButton to={openingPath(OPENING_REPEAT)}>{t('due.start')}</PawnButton></div>
    </BoardScene>
  );
}

/** What the player added, and the way to add more. Quiet: nobody needs it to begin. */
function OwnLines({ deck, onRemove }: { deck: OpeningDeck; onRemove: (line: SavedLine) => void }) {
  const { t } = useTranslation('openings');
  const pieces = usePieceSet();
  const lines = ownLines(deck.lines);
  return (
    <section className="own-lines">
      {lines.length > 0 && <>
        <h2>{t('own.title')}</h2>
        <ul>
          {lines.map(line => (
            <li key={line.id}>
              <img src={pieceSrc(line.color === 'white' ? 'P' : 'p', pieces)} alt={t(`color.${line.color}`)} width="30" height="30" />
              <span>{sanText(line.text)}</span>
              <button type="button" className="text-button" onClick={() => onRemove(line)} aria-label={t('own.removeLabel', { line: sanText(line.text) })}>{t('own.remove')}</button>
            </li>
          ))}
        </ul>
      </>}
      <p>
        {deck.new > 0 && <Link className="text-button" to={`${openingPath(OPENING_REPEAT)}?new=1`}>{t('own.fresh', { count: deck.new })}</Link>}
        <Link className="text-button" to={openingPath(OPENING_OWN)}>{t('own.add')}</Link>
      </p>
    </section>
  );
}

/** The room before it has loaded: everything keeps its place. */
export function OpeningsWaiting({ label }: { label: string }) {
  return (
    <div className="opening-room waiting" role="status" aria-label={label}>
      <div className="board-scene openings"><div className="live-board"><div className="live-squares" /></div></div>
      <div className="opening-shelf" />
    </div>
  );
}
