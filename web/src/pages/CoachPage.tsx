import { StudioSlot } from '../components/StudioSlot';
import { isHosted } from '../lib/studio';
import { Link, useHref, useLocation, useNavigate } from 'react-router-dom';
import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ModelMenu, useCoach } from '../components/CoachCard';
import { CoachHome } from '../components/CoachHome';
import { Segments } from '../components/Segments';
import { useProfile } from '../hooks/useProfile';
import { INSIGHT_ART, PAGE_ART } from '../lib/art';
import { InsightsPage } from './InsightsPage';
import { useInsights } from '../state/AppData';
import '../styles/_practice-browser.scss';
import { lessonPath } from '../lib/routes';
import { useCatalog } from './LessonsPage/useCatalog';
import { GRADES } from '../lib/grades';

type Mode = 'plan' | 'progress' | 'learn';

const TABS: { mode: Mode; to: string }[] = [
  { mode: 'plan', to: '/coach' },
  { mode: 'progress', to: '/coach/progress' },
  { mode: 'learn', to: '/coach/learn' },
];

const CENTERS = [
  { key: 'lessons', to: '/lessons', art: PAGE_ART.Lessons },
  { key: 'puzzles', to: '/puzzles', art: PAGE_ART.Puzzles },
  { key: 'train', to: '/train', art: INSIGHT_ART.mistakes },
  { key: 'openings', to: '/openings', art: PAGE_ART.Openings },
  { key: 'endgames', to: '/endgames', art: PAGE_ART.Endgames },
  { key: 'story', to: '/story', art: PAGE_ART.Story },
] as const;

export function CoachPage({ mode = 'plan' }: { mode?: Mode }) {
  const { t } = useTranslation('coach');
  useEffect(() => { document.body.dataset.page = 'coach'; }, []);
  const { pathname, search } = useLocation();
  const journal = isHosted() && mode === 'progress' && pathname === '/coach/progress' && !new URLSearchParams(search).has('grade');
  return <section className="coach-hub" data-view={mode} aria-label={t('hub.label')}>
    {mode === 'plan' ? <CoachPlan /> : <>
      <CoachHead mode={mode} journal={journal} />
      {journal && <StudioSlot name="progress" />}
      {mode === 'progress' ? <InsightsPage basePath="/coach/progress" />
        : <><ContinueLessons /><div className="coach-centers">{CENTERS.map(center => <Link className="coach-center" key={center.key} to={center.to}>
          <img src={center.art} alt="" width="76" height="76" />
          <div><h3>{t(`centers.${center.key}.title`)}</h3><p>{t(`centers.${center.key}.body`)}</p><span>{t('hub.open')}</span></div>
        </Link>)}</div></>}
    </>}
  </section>;
}

function ContinueLessons() {
  const { t } = useTranslation('coach');
  const { catalog } = useCatalog();
  const active = catalog?.lessons.filter(lesson => !lesson.completed && lesson.step > 0 && lesson.step < lesson.steps);
  const lesson = active?.[0];
  if (!active || !lesson) return null;
  return <div className="practice-tools">
    <Link to={lessonPath(lesson.slug, lesson.step)}>
      {t('resumeLesson', { title: lesson.title, step: lesson.step + 1, total: lesson.steps })}
    </Link>
    {active.length > 1 && <Link to="/lessons?status=started">{t('inProgress')} · {active.length}</Link>}
  </div>;
}

/** The tabs and a line on what this tab is for; the plan adds your level and the coach's model. */
function CoachHead({ mode, journal, children }: { mode: Mode; journal?: boolean; children?: ReactNode }) {
  const { t } = useTranslation('coach');
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const statsUrl = useHref({ pathname, search, hash: '#insights' });
  return <header className="coach-head">
    <div className="coach-head-main">
      <Segments className="bots-segments coach-tabs" role="group" aria-label={t('hub.navigation')}>
        {TABS.map(tab => <button key={tab.mode} type="button" aria-pressed={tab.mode === mode} className={tab.mode === mode ? 'selected' : ''}
          onClick={() => navigate(tab.to)}>{t(isHosted() && tab.mode === 'progress' ? 'hub.journal' : `hub.${tab.mode}`)}</button>)}
      </Segments>
      <h1>{t(!isHosted() || mode === 'plan' ? 'hub.label' : mode === 'learn' ? 'hub.learn' : 'hub.myProgress')}</h1>
      {mode === 'progress' ? <Coverage /> : <p>{t(`hub.${mode}Intro`)}</p>}
      {journal && <a className="studio-stats-link" href={statsUrl}>{t('hub.seeStats')} ↓</a>}
    </div>
    {children && <div className="coach-head-side">{children}</div>}
  </header>;
}

/** How much of your archive the stats stand on. */
function Coverage() {
  const { t } = useTranslation('coach');
  const { insights } = useInsights();
  if (!insights) return <p>{t('hub.progressIntro')}</p>;
  const { analyzed, total } = insights.coverage;
  const moves = GRADES.reduce((sum, key) => sum + (insights.grades?.[key] ?? 0), 0);
  return <p>{moves ? t('hub.coverageMoves', { analyzed, total, moves: moves.toLocaleString() }) : t('hub.coverage', { analyzed, total })}</p>;
}

/** The plan reads the AI coach once, for the header's model menu and the page below. */
function CoachPlan() {
  const coach = useCoach();
  return <>
    <CoachHead mode="plan"><PlanBadges /><ModelMenu state={coach} /></CoachHead>
    <CoachHome coach={coach} />
  </>;
}

/** Your level and how far into it you are. */
function PlanBadges() {
  const { t } = useTranslation('coach');
  const profile = useProfile();
  if (!profile) return null;
  const pct = profile.xpForLevel ? Math.min(100, Math.round(profile.xpIntoLevel / profile.xpForLevel * 100)) : 0;
  return <Link className="coach-level" to="/profile" aria-label={t('hub.levelLabel', { level: profile.level, xp: profile.xpIntoLevel, goal: profile.xpForLevel })}>
    <span className="coach-level-badge" aria-hidden="true">{profile.level}</span>
    <span className="coach-level-text">
      <strong>{t('hub.level', { level: profile.level })}</strong>
      <span><span className="coach-level-bar"><span style={{ width: `${pct}%` }} /></span>
        <small>{t('hub.xpLevel', { xp: profile.xpIntoLevel, goal: profile.xpForLevel })}</small></span>
    </span>
  </Link>;
}
