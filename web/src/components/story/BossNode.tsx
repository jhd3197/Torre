// The boss's gate: you and the boss face each other in their land, and beyond them floats the chapter the fight
// opens. The fight is a game on the Play board; the stars it saves are what StoryPage reads.
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PlayerFigure } from '../PlayerFace';
import { PuzzleFrame } from '../puzzles/PuzzleStage';
import { Stars } from '../Reward';
import { ClockButton } from '../StartButton';
import { STORY_CHAPTERS, type StoryChapter } from '../../data/story';
import { chapterBoss } from '../../data/storyBoss';
import { STORY_ART, storyChapterArt } from '../../lib/art';
import { START_FEN } from '../../lib/format';
import { bossStars } from '../../lib/story';
import { resumablePlay } from '../../lib/storage';
import { startPlay } from '../../lib/botMeasures';
import { BossFigure } from './Boss';
import { FocusTally, useFocusExit } from './FocusMode';
import { Place } from './Place';

export function BossNode({ chapter }: { chapter: StoryChapter }) {
  const navigate = useNavigate();
  const { t } = useTranslation('story');
  const leave = useFocusExit();
  const boss = chapterBoss(chapter);
  const next = STORY_CHAPTERS[STORY_CHAPTERS.findIndex(one => one.id === chapter.id) + 1];
  const stars = bossStars(chapter);
  const waiting = !!boss && resumablePlay()?.botId === boss.id;

  function fight() {
    startPlay({ initialFen: START_FEN, moves: [], playerColor: 'white', level: 4, result: null, botId: boss!.id, elo: boss!.elo, practice: true });
    navigate('/play', { state: { started: Date.now() } });
  }

  return (
    <PuzzleFrame title={chapter.title} exit={{ label: t('focus.leave', { label: chapter.title }), onClick: leave ?? undefined }} end={<FocusTally />}>
      {!boss ? <p className="lessons-empty" role="alert">{t('boss.unavailable')}</p> : (
        <Place category={chapter.category} className="boss-gate">
          <figure className="gate-prize">
            <img src={next ? storyChapterArt(next.id) : STORY_ART.complete} alt="" width="640" height="640" />
            {next && <figcaption>{next.title}</figcaption>}
          </figure>
          <PlayerFigure className="gate-hero"><img className="gate-hero" src={STORY_ART.hero} alt="" width="320" height="320" /></PlayerFigure>
          <BossFigure greets={!stars} boss={boss} chapterId={chapter.id} left={0} mood={stars ? 'beaten' : 'ready'} eager />
          <div className="gate-words">
            <h2 data-tip={boss.desc}>{boss.name}</h2>
            <p className="gate-rated">{t('boss.meta', { elo: boss.elo, kind: boss.kind })}</p>
            <Stars count={stars} size={34} label={t('boss.stars', { name: boss.name, stars })} />
            <p>{t(stars === 3 ? 'boss.full' : stars ? 'boss.beaten' : next ? 'boss.stakes' : 'boss.stakesLast')}</p>
            <div className="gate-go">
              {waiting ? <>
                <ClockButton to="/play">{t('boss.resume')}</ClockButton>
                <button type="button" className="text-button" onClick={fight}>{t('boss.restart')}</button>
              </> : <ClockButton onClick={fight}>{stars ? t('boss.fightAgain') : t('boss.start')}</ClockButton>}
            </div>
          </div>
        </Place>
      )}
    </PuzzleFrame>
  );
}
