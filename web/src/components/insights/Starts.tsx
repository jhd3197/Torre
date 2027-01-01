// Results by colour: the white side and the black side of one panel. Each lists the first moves and the openings
// inside them, and its small board shows the one you point at.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { OPENING_COURSES } from '../../data/openingLines';
import { openingKey } from '../../lib/art';
import { openingName } from '../../lib/openingNames';
import { gamePath, openingPath } from '../../lib/routes';
import type { Color } from '../../types';
import { MiniBoard } from '../MiniBoard';
import type { Findings, PlayedOpening, Start } from './findings';

const OPENINGS = 5;
const STONES = 10;
type Counts = Pick<Start, 'games' | 'won' | 'drawn' | 'lost'>;

/** One stone for each game, or a bar when there are many. */
function Results({ games, won, drawn, lost }: Counts) {
  const { t } = useTranslation('insights');
  const words = t('starts.results', { won, drawn, lost });
  const groups = [['win', won], ['draw', drawn], ['loss', lost]] as const;
  return (
    <span className={`stones ${games > STONES ? 'is-bar' : ''}`} role="img" aria-label={words} title={words}>
      {games > STONES ? groups.filter(([, count]) => count > 0).map(([result, count]) => <i key={result} data-result={result} style={{ flexGrow: count }} />)
        : groups.flatMap(([result, count]) => Array.from({ length: count }, (_, i) => <i key={result + i} data-result={result} />))}
    </span>
  );
}

const worst = (rows: PlayedOpening[]) => rows.reduce((bad, row) => (row.lost - row.won > bad.lost - bad.won ? row : bad));

function Side({ color, starts }: { color: Color; starts: Start[] }) {
  const { t } = useTranslation('insights');
  const openings = starts.flatMap(start => start.openings);
  const [picked, setPicked] = useState<string>();
  const row = openings.find(opening => opening.fen === picked) ?? (openings.length ? worst(openings) : undefined);
  const sum = (field: keyof Counts) => starts.reduce((total, start) => total + start[field], 0);
  const key = row && openingKey(row.name, '');
  const course = key && OPENING_COURSES[key]?.side === color ? key : undefined;
  if (!row) return (
    <section className={`side is-${color} is-empty`} aria-label={t(`colors.${color}`)}>
      <img src={`art/pieces/${color}-king.webp`} alt="" width="120" height="120" loading="lazy" />
      <p>{t(`starts.none.${color}`)}</p>
      <Link className="button" to="/play">{t('early.play')}</Link>
    </section>
  );
  return (
    <section className={`side is-${color}`} aria-labelledby={`side-${color}`}>
      <h2 id={`side-${color}`}>{t(`starts.${color}`, { won: sum('won'), games: sum('games') })}</h2>
      <div className="side-shown">
        <MiniBoard fen={row.fen} flipped={color === 'black'} />
        <strong>{openingName(row.name)}</strong>
        {course ? <Link className="button" to={openingPath(course)}>{t('starts.learn')}</Link>
          : <Link className="button" to={gamePath(row.last.game)} state={{ fromCoach: true, returnTo: '/insights' }}>{t('starts.review')}</Link>}
      </div>
      <ul className="side-starts">
        {starts.map(start => (
          <li key={start.uci}>
            <p><strong>{t(`starts.first.${color}`, { move: start.move })}</strong> <Results {...start} /></p>
            <ul>
              {start.openings.slice(0, OPENINGS).map(opening => (
                <li key={opening.name}>
                  <button type="button" aria-pressed={opening === row} onClick={() => setPicked(opening.fen)}>
                    <span>{openingName(opening.name)}</span> <Results {...opening} />
                  </button>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Starts({ found }: { found: Findings }) {
  const { t } = useTranslation('insights');
  return (
    <div id="openings" className="starts" role="group" aria-label={t('starts.label')}>
      {(['white', 'black'] as const).map(color => <Side key={color} color={color} starts={found.starts.filter(start => start.color === color)} />)}
    </div>
  );
}
