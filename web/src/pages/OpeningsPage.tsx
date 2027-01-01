// /openings: pick an opening, learn its first moves on the board, and repeat them when they are due (openings.py).
import '../styles/_lesson-screen.scss';
import '../styles/_puzzles.scss';
import '../styles/_board-scene.scss';
import '../styles/_openings.scss';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useParams } from 'react-router-dom';
import { Learn } from '../components/openings/Learn';
import { OwnLine } from '../components/openings/OwnLine';
import { Repeat } from '../components/openings/Repeat';
import { OpeningRoom, OpeningsWaiting } from '../components/openings/Room';
import { Stuck } from '../components/Stuck';
import { OPENING_COURSES } from '../data/openingLines';
import { api } from '../lib/api';
import type { OpeningDeck, SavedLine } from '../lib/openingCourse';
import { openingPath, OPENING_OWN, OPENING_REPEAT } from '../lib/routes';
import { useToast } from '../state/AppData';

export function OpeningsPage() {
  const { t } = useTranslation('openings');
  const { opening, step } = useParams();
  const toast = useToast();
  const [deck, setDeck] = useState<OpeningDeck | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { document.body.dataset.page = 'openings'; }, []);
  const load = useCallback(async () => {
    setError(null);
    try { setDeck(await api<OpeningDeck>('api/openings')); } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function remove(line: SavedLine) {
    try { setDeck((await api<{ next: OpeningDeck }>('api/openings/lines/delete', { id: line.id })).next); } catch (e) { toast((e as Error).message); }
  }

  const known = opening && Object.hasOwn(OPENING_COURSES, opening) ? opening : undefined;
  let body;
  if (opening && !known && opening !== OPENING_REPEAT && opening !== OPENING_OWN) body = <Navigate to={openingPath()} replace />;
  else if (error) body = <Stuck action={{ label: t('tryAgain'), onClick: load }}>{error}</Stuck>;
  else if (!deck) body = <OpeningsWaiting label={t('loading')} />;
  else if (opening === OPENING_REPEAT) body = <Repeat deck={deck} onDeck={setDeck} />;
  else if (opening === OPENING_OWN) body = <OwnLine onDeck={setDeck} />;
  else if (known && step === 'learn') body = <Learn key={known} opening={known} deck={deck} onDeck={setDeck} />;
  else body = <OpeningRoom deck={deck} picked={known} onRemove={remove} />;
  return <section id="openings" className="puzzles openings" aria-label={t('page.label')}>{body}</section>;
}
