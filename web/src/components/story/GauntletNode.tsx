// The gauntlet before a chapter's boss: three puzzles on what the chapter taught, solved on the same screen as every
// puzzle (PuzzleStage) and counted like them.
import '../../styles/_puzzles.scss';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Climb } from '../Climb';
import { Confetti } from '../Confetti';
import { PlayerFigure } from '../PlayerFace';
import { PuzzleFrame, PuzzleStage } from '../puzzles/PuzzleStage';
import { Stuck } from '../Stuck';
import { refreshProfile } from '../../hooks/useProfile';
import { useSounds } from '../../hooks/useSounds';
import { api } from '../../lib/api';
import { STORY_ART } from '../../lib/art';
import { completeGauntlet } from '../../lib/story';
import { useWeekBefore } from '../../lib/week';
import { LessonFooter } from '../../pages/LessonsPage/LessonChrome';
import type { Puzzle } from '../../types';
import type { StoryChapter } from '../../data/story';
import { chapterBoss } from '../../data/storyBoss';
import { BossFigure } from './Boss';
import { useFocusExit } from './FocusMode';
import { Place } from './Place';

export const GAUNTLET_SIZE = 3;
/** Error marker for "no fresh puzzle", translated when shown. */
const NO_FRESH = 'no-fresh';

export function GauntletNode({ chapter }: { chapter: StoryChapter }) {
  const { t } = useTranslation('story');
  const leave = useFocusExit();
  const sounds = useSounds();
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  // Puzzles behind the player, and whether the one on the board is over too.
  const [at, setAt] = useState(0);
  const [over, setOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lastByTheme = useRef<Record<string, string>>({});
  const seen = useRef(new Set<string>());
  const done = at >= GAUNTLET_SIZE;
  const week = useWeekBefore(!done);

  // The next puzzle: cycle the chapter's themes; `after` avoids repeats within a theme.
  const pick = useCallback(async (slot: number) => {
    setError(null);
    setPuzzle(null);
    try {
      for (let skip = 0; skip < chapter.gauntletThemes.length; skip++) {
        const theme = chapter.gauntletThemes[(slot + skip) % chapter.gauntletThemes.length];
        const query = new URLSearchParams({ theme, ...(lastByTheme.current[theme] ? { after: lastByTheme.current[theme] } : {}) });
        const next = await api<{ id: string | null }>(`api/puzzles/next?${query}`);
        if (!next.id || seen.current.has(next.id)) continue;
        const picked = await api<Puzzle>(`api/puzzles/${encodeURIComponent(next.id)}`);
        lastByTheme.current[theme] = next.id;
        seen.current.add(next.id);
        setPuzzle(picked);
        return;
      }
      setError(NO_FRESH);
    } catch (e) { setError((e as Error).message); }
  }, [chapter]);
  useEffect(() => { void pick(0); }, [pick]);

  function goOn() {
    setAt(at + 1);
    setOver(false);
    if (at + 1 < GAUNTLET_SIZE) return void pick(at + 1);
    completeGauntlet(chapter.id);
    sounds.complete();
  }

  const boss = chapterBoss(chapter);
  const map = { label: t('page.return'), to: '/story' };
  const number = Math.min(at + 1, GAUNTLET_SIZE);
  let body;
  if (done) {
    body = (
      <>
        <Place category={chapter.category} className="lesson-done puzzle-done gauntlet-done">
          <Confetti />
          <h2>{t('gauntlet.cleared')}</h2>
          <div className="gauntlet-scene">
            <PlayerFigure mood="yes"><img src={STORY_ART.cheer} alt="" width="320" height="320" /></PlayerFigure>
            {boss && <BossFigure boss={boss} chapterId={chapter.id} left={0} mood="ready" eager />}
          </div>
          <Climb before={week} saved />
        </Place>
        <LessonFooter tone="correct" primary={boss ? { label: t('gauntlet.boss', { name: boss.name }), to: `/story/boss/${chapter.id}` } : map} />
      </>
    );
  } else if (error) {
    body = <Stuck action={{ label: t('gauntlet.retry'), onClick: () => void pick(at) }}>{error === NO_FRESH ? t('gauntlet.noFresh') : error}</Stuck>;
  } else if (!puzzle) body = <p className="puzzles-empty" role="status">{t('gauntlet.loading', { number, total: GAUNTLET_SIZE })}</p>;
  else {
    body = (
      <PuzzleStage key={puzzle.id} puzzle={puzzle} onResult={() => { setOver(true); refreshProfile(); }}
        next={{ label: t(number === GAUNTLET_SIZE ? 'gauntlet.finish' : 'gauntlet.next'), onClick: goOn }} />
    );
  }

  return (
    <PuzzleFrame title={t('node.gauntlet')} exit={done ? map : { label: t('focus.leave', { label: t('node.gauntlet') }), onClick: leave ?? undefined }}
      middle={
        <div className="lesson-bars" role="img" aria-label={t('gauntlet.progress', { number, total: GAUNTLET_SIZE })}>
          {Array.from({ length: GAUNTLET_SIZE }, (_, i) => <span key={i} className={i < at || (i === at && over) ? 'done' : i === at ? 'current' : ''} />)}
        </div>
      }
      end={<span className="lesson-top-count" aria-hidden="true">{number} / {GAUNTLET_SIZE}</span>}>
      {body}
    </PuzzleFrame>
  );
}
