// /openings/<name>/learn: the main line with arrows, then from memory, then the same with what the opponent often
// answers instead. A line played from memory joins the repeats (api/openings/lines).
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Confetti } from '../Confetti';
import { PuzzleFrame } from '../puzzles/PuzzleStage';
import { Tally, XpMark } from '../XpMark';
import { Place } from '../story/Place';
import { OPENING_COURSES } from '../../data/openingLines';
import { OPENING_STORIES } from '../../data/openings';
import { COACH_BOT, coachRating } from '../../data/bots';
import { refreshProfile } from '../../hooks/useProfile';
import { useBotCollections } from '../../hooks/useBotCollections';
import { usePageTitle } from '../../hooks/usePageTitle';
import { api } from '../../lib/api';
import { openingFamilyArt } from '../../lib/art';
import { startPlay } from '../../lib/botMeasures';
import { START_FEN } from '../../lib/format';
import { answered, learnedOf, linesOf, PLACES, reasonAt, suggested, type OpeningDeck, type SavedLine } from '../../lib/openingCourse';
import { openingPath } from '../../lib/routes';
import { resumablePlay } from '../../lib/storage';
import { LessonFooter } from '../../pages/LessonsPage/LessonChrome';
import { LineRun } from './LineRun';

export function Learn({ opening, deck, onDeck }: { opening: string; deck: OpeningDeck; onDeck: (deck: OpeningDeck) => void }) {
  const { t } = useTranslation('openings');
  const course = OPENING_COURSES[opening], story = OPENING_STORIES[opening], lines = linesOf(opening), { side } = course;
  // Each line is two parts: with arrows, then from memory. A course that was left goes on at its first new line.
  const [part, setPart] = useState(() => Math.max(0, learnedOf(opening, deck.lines).saved.indexOf(false)) * 2);
  const [over, setOver] = useState<number[] | null>(null);
  const [save, setSave] = useState<'' | 'saving' | 'saved' | 'failed'>('');
  const [xp, setXp] = useState(0);
  // The moves that went wrong from memory, over all the lines: the finish says that they come back sooner.
  const [slipped, setSlipped] = useState(0);
  const parts = lines.length * 2, index = Math.floor(part / 2), guided = part % 2 === 0, line = lines[index];
  usePageTitle({ title: story.name });

  async function keep(missed: number[]) {
    setSave('saving');
    try {
      const saved = await api<{ line: SavedLine; xp: number; next: OpeningDeck }>('api/openings/lines', { color: side, line: line.text, missed });
      setXp(sum => sum + saved.xp);
      setSave('saved');
      onDeck(saved.next);
      if (saved.xp) refreshProfile();
    } catch { setSave('failed'); }
  }
  function finished(missed: number[]) {
    setOver(missed);
    if (guided) return;
    setSlipped(sum => sum + missed.length);
    void keep(missed);
  }
  const go = () => { setOver(null); setSave(''); setPart(part + 1); };
  const again = () => { setOver(null); setSave(''); setTurn(turn + 1); };
  const [turn, setTurn] = useState(0);

  const frame = (body: React.ReactNode) => (
    <PuzzleFrame title={story.name} exit={{ label: t('learn.exit'), to: openingPath(opening) }}
      middle={<div className="lesson-bars" role="img" aria-label={t('learn.part', { number: Math.min(part + 1, parts), total: parts })}>
        {Array.from({ length: parts }, (_, i) => <span key={i} className={i < part || (i === part && over) ? 'done' : i === part ? 'current' : ''} />)}
      </div>}
      end={xp > 0 && part < parts && <Tally icon={<XpMark size={22} />} label={t('learn.xp', { count: xp })}>+{xp}</Tally>}>
      {body}
    </PuzzleFrame>
  );
  if (part >= parts) return frame(<Done opening={opening} deck={deck} xp={xp} slipped={slipped} />);

  const other = t(side === 'white' ? 'learn.otherBlack' : 'learn.otherWhite');
  const tag = guided ? (index ? other : t('learn.follow')) : t('learn.memory');
  const slips = over?.length ?? 0;
  const failed = save === 'failed';
  return frame(
    <LineRun key={`${part}-${turn}`} side={side} line={line} figure={openingFamilyArt(opening)} guided={guided} tag={tag} reason={ply => reasonAt(opening, index, ply)} onOver={finished}
      end={guided
        ? { pose: 'nod', text: t('learn.shown'), next: { label: t('learn.toMemory'), onClick: go } }
        : failed ? { pose: 'confused', tone: 'bad', text: t('learn.unsaved'), next: { label: t('tryAgain'), onClick: () => void keep(over ?? []) } }
          : {
            pose: slips ? 'thumbs-up' : 'cheer', tone: 'good', tag: slips ? t('learn.almost') : t('learn.right'),
            text: slips ? t('learn.slips', { count: slips }) : t('learn.clean'),
            next: { label: part + 1 < parts ? t('learn.next') : t('learn.finish'), onClick: go, disabled: save !== 'saved' },
            also: slips ? [{ label: t('learn.again'), onClick: again }] : [],
          }} />
  );
}

/** The opening is learned: what it was worth, when it comes back, and a game to try it in. */
function Done({ opening, deck, xp, slipped }: { opening: string; deck: OpeningDeck; xp: number; slipped: number }) {
  const { t } = useTranslation('openings');
  const navigate = useNavigate();
  const { suggestion } = useBotCollections();
  const { side } = OPENING_COURSES[opening], { total } = learnedOf(opening, deck.lines);
  // The next of the three moments that still has no opening.
  const next = PLACES.find(place => !answered(place, deck.lines));
  // An unfinished game is never replaced.
  const [free] = useState(() => !resumablePlay());
  useEffect(() => { document.querySelector<HTMLElement>('.lesson-go')?.focus({ preventScroll: true }); }, []);

  function play() {
    startPlay({
      initialFen: START_FEN, moves: linesOf(opening)[0].moves, playerColor: side, level: 4, result: null, botId: COACH_BOT.id,
      elo: coachRating(suggestion.target), coached: true, practice: true,
    });
    navigate('/play', { state: { started: Date.now() } });
  }
  const more = next ? { label: t('done.next'), to: openingPath(suggested(next, deck.lines)) } : { label: t('repeat.leave'), to: openingPath() };
  return (
    <>
      <Place category="openings" className="lesson-done opening-done">
        <Confetti />
        <img src={openingFamilyArt(opening)} alt="" width="192" height="192" />
        <h2>{OPENING_STORIES[opening].name}</h2>
        <p className="done-sub">{t('done.known', { count: total })}</p>
        {xp > 0 && <Tally icon={<XpMark size={34} />} label={t('learn.xp', { count: xp })}>+{xp}</Tally>}
        <p className="done-review">{slipped ? t('done.soon', { count: slipped }) : t('done.back')}</p>
      </Place>
      {free ? <LessonFooter tone="correct" primary={{ label: t('done.play'), onClick: play }} secondary={[more]} />
        : <LessonFooter tone="correct" primary={more} />}
    </>
  );
}
