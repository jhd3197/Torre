// /settings/:section: one section at a time, picked from the list on the left, or found with the
// search box above it. /settings opens Board & pieces; /engines lands on Engines. The bigger sections
// live in ./settings/, and ./settings/search.ts lists every row for the search.
import '../styles/_engines.scss';
import '../styles/_settings.scss';
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { language, LANGUAGE_NAMES, LANGUAGES } from '../i18n';
import {
  ANALYSIS_DEPTHS, analysisDepth, analysisEngine, announceMoves, autoAnalysis, browserEngine, bestArrow, boardTheme, ENGINE_LINES, engineLines, evalBar, hardMode,
  MOTION_CHOICES, motion, motionReduced, nextArrow, PALETTES, palette, playBlindfold, PUZZLE_HELP, puzzleAutoNext, puzzleBlindfold, puzzleHelp,
  reviewBadges, settingNotes, showRatings, START_PAGES, startPage, typedMoves, UI_SIZES, uiSize,
} from '../lib/settings';
import { gradeIcon, type Grade } from '../lib/grades';
import { Flag } from '../components/Flag';
import { Glyph } from '../components/Glyph';
import { PageLoading } from '../components/PageLoading';
import { useAnalysis, useGameData, useToast } from '../state/AppData';
import { settingsPath } from '../lib/routes';
import { anchorId, ChoiceRow, FlagSwitch, Switch } from './settings/controls';
import { BoardSection } from './settings/BoardSection';
import { SoundSection, VoiceSection } from './settings/SoundSections';
import { DataSection } from './settings/DataSection';
import { SidebarSection } from './settings/SidebarSection';
import { AboutSection } from './settings/AboutSection';
import { AiSection } from './settings/AiSection';
import { AccountSection } from './settings/AccountSection';
import { EmailsSection } from './settings/EmailsSection';
import { SectionPicture } from './settings/SectionPicture';
import { searchSettings, sectionTitle, visibleSection, SETTINGS_GROUPS, SETTINGS_SECTIONS, type SearchHit, type SectionId } from './settings/search';
import { isPhoneSection, PhoneSettingsHome, PhoneSettingsSection } from './settings/PhoneSettings';
import { usePhone } from '../hooks/usePhone';
import { isHosted } from '../lib/studio';

const isSection = (id: string | undefined): id is SectionId => SETTINGS_SECTIONS.includes(id as SectionId);
/** Sections that were renamed or folded into another, so old links still land. */
const MOVED: Record<string, SectionId> = { language: 'general', progress: 'data' };
/** What a computer shows beside the list before anybody picks something. */
const FIRST: SectionId = 'display';
const sectionFor = (id: string | undefined): SectionId | null => (isSection(id) ? id : id && MOVED[id]) || null;
/** How long a row found by search stays highlighted. */
const FOUND_MS = 1600;

// This one brings the whole bot list along, so it loads only when its section opens.
const EngineSettings = lazy(() => import('../components/EngineSettings').then(module => ({ default: module.EngineSettings })));

const PANELS: Record<SectionId, () => ReactNode> = {
  general: () => <GeneralSection />,
  account: () => <AccountSection />,
  emails: () => <EmailsSection />,
  sidebar: () => <SidebarSection />,
  display: () => <BoardSection />,
  sound: () => <SoundSection />,
  voice: () => <VoiceSection />,
  learning: () => <LearningSection />,
  analysis: () => <AnalysisSection />,
  ai: () => <AiSection />,
  engines: () => <Suspense fallback={<PageLoading />}><EngineSettings /></Suspense>,
  accessibility: () => <AccessibilitySection />,
  data: () => <DataSection />,
  about: () => <AboutSection />,
};

export function SettingsPage() {
  const { t } = useTranslation('settings');
  const { section: param } = useParams();
  const { hash } = useLocation();
  const [query, setQuery] = useState('');
  const phone = usePhone();

  useEffect(() => {
    document.body.dataset.page = 'settings';
    return () => { document.body.dataset.page = 'board'; };
  }, []);

  // A search result opens its section at #setting-…: scroll the row into view, light it up, and put
  // the keyboard on its control.
  useEffect(() => {
    if (!hash.startsWith('#setting-')) return;
    const row = document.getElementById(hash.slice(1));
    if (!row) return;
    row.scrollIntoView?.({ block: 'center', behavior: motionReduced() ? 'auto' : 'smooth' });
    let control = row.matches('a') ? row : row.querySelector<HTMLElement>('input, select, summary, a, button:not(.settings-info)');
    // A disabled volume slider cannot take focus. Put the keyboard on the
    // switch that enables it, without turning anything on during a search.
    if (control?.matches('input[type="range"]:disabled') && row.id.startsWith('setting-sound-')) {
      control = document.querySelector<HTMLElement>('#setting-sound-mute input:checked')
        ?? row.previousElementSibling?.querySelector<HTMLElement>('input[role="switch"]') ?? null;
    }
    control?.focus({ preventScroll: true });
    row.classList.add('settings-found');
    const timer = setTimeout(() => row.classList.remove('settings-found'), FOUND_MS);
    return () => { clearTimeout(timer); row.classList.remove('settings-found'); };
  }, [hash, param]);

  // Old links (/settings#engines, /settings/progress) and unknown sections land on a real section page.
  const legacy = sectionFor(hash.slice(1));
  if (!param && legacy) return <Navigate to={settingsPath(legacy)} replace />;
  if (param !== undefined && !isSection(param)) return <Navigate to={settingsPath(sectionFor(param) ?? undefined)} replace />;
  const section: SectionId = param ?? FIRST;

  if (!visibleSection(section)) return <Navigate to={settingsPath(section === 'engines' || section === 'ai' ? 'analysis' : undefined)} replace />;

  // A phone opens on the list of sections, and each section is a page of its own.
  if (phone) {
    if (param && !isPhoneSection(section)) return <Navigate to={settingsPath()} replace />;
    return (
      <section id="settings" className="settings phone-settings" aria-label={t('label')}>
        {param ? <PhoneSettingsSection id={section}>{PANELS[section]()}</PhoneSettingsSection> : (
          <PhoneSettingsHome
            search={(
              <label className="phone-search">
                <Glyph name="search" size={20} />
                <input type="search" className="settings-search" value={query} aria-label={t('search.label')} placeholder={t('search.placeholder')}
                  onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setQuery(''); }} />
              </label>
            )}
            results={query.trim() ? <SearchResults query={query} onPick={() => setQuery('')} /> : undefined} />
        )}
      </section>
    );
  }

  return (
    <section id="settings" className="settings" aria-label={t('label')}>
      <div className="settings-side">
        <h1>{t('title')}</h1>
        <input type="search" className="settings-search" value={query} aria-label={t('search.label')} placeholder={t('search.placeholder')}
          onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setQuery(''); }} />
        <nav className="settings-list" aria-label={t('index')}>
          {SETTINGS_GROUPS.map(group => group.filter(visibleSection)).filter(ids => ids.length).map(ids => (
            <div key={ids[0]}>
              {ids.map(id => (
                <Link key={id} to={settingsPath(id)} aria-current={!query && id === section ? 'page' : undefined} onClick={() => setQuery('')}>
                  <SectionPicture id={id} size={36} />{sectionTitle(t, id)}
                </Link>
              ))}
            </div>
          ))}
        </nav>
      </div>

      <div className="settings-sections">
        {query.trim()
          ? <SearchResults query={query} onPick={() => setQuery('')} />
          : <Group key={section} id={section}>{PANELS[section]()}</Group>}
      </div>
    </section>
  );
}

/** One section. The list beside it shows its name, so only a screen reader hears it again. */
function Group({ id, children }: { id: SectionId; children: ReactNode }) {
  const { t } = useTranslation('settings');
  return (
    <section id={`settings-${id}`} className="settings-group" aria-labelledby={`settings-${id}-title`}>
      <h2 id={`settings-${id}-title`} className="sr-only">{sectionTitle(t, id)}</h2>
      {children}
    </section>
  );
}

/** What the search box found: each setting with its section, linking straight to its row. */
function SearchResults({ query, onPick }: { query: string; onPick: () => void }) {
  const { t } = useTranslation('settings');
  const phone = usePhone();
  // A phone has no sidebar and no keys to press.
  const hits = searchSettings(t, query).filter(hit => !phone || (isPhoneSection(hit.section) && hit.labelKey !== 'about.shortcuts'));
  const where = (hit: SearchHit) => `${settingsPath(hit.section)}${hit.labelKey ? `#${anchorId(hit.labelKey)}` : ''}`;
  return (
    <section className="settings-group settings-results" aria-labelledby="settings-results-title">
      <h2 id="settings-results-title" aria-live="polite">
        {hits.length ? t('search.found', { count: hits.length, query: query.trim() }) : t('search.none', { query: query.trim() })}
      </h2>
      {hits.length > 0 && (
        <ul>
          {hits.map(hit => (
            <li key={`${hit.section}-${hit.labelKey}`}>
              <Link to={where(hit)} onClick={onPick}>
                <SectionPicture id={hit.section} size={36} />
                <span>
                  <strong>{hit.label}</strong>
                  {hit.labelKey && <small>{sectionTitle(t, hit.section)}{hit.note ? `. ${hit.note}` : ''}</small>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function GeneralSection() {
  const { t } = useTranslation('settings');
  const lang = language.use();
  return (
    <>
      <div id={anchorId('language.title')} className="settings-block">
        <div className="settings-flags" role="group" aria-label={t('language.title')}>
          {LANGUAGES.map(code => (
            <button key={code} type="button" aria-pressed={lang === code} onClick={() => language.set(code)}>
              <Flag lang={code} size={120} /><span lang={code}>{LANGUAGE_NAMES[code]}</span>
            </button>
          ))}
        </div>
        <p className="settings-section-note">{t('language.note')}</p>
      </div>
      {!isHosted() && <ChoiceRow setting={startPage} values={START_PAGES} text="general.startPage" group="general.start" />}
    </>
  );
}

function LearningSection() {
  // Hard mode offers no help at all, so the help choice waits until it is off.
  const hard = hardMode.use();
  return (
    <>
      <FlagSwitch setting={hardMode} text="learning.hard" />
      <ChoiceRow setting={puzzleHelp} values={PUZZLE_HELP} text="learning.help" group="learning.helps" disabled={hard} />
      <FlagSwitch setting={puzzleAutoNext} text="learning.autoNext" />
      <FlagSwitch setting={showRatings} text="learning.ratings" />
      <FlagSwitch setting={puzzleBlindfold} text="learning.blindfold" />
      <FlagSwitch setting={playBlindfold} text="learning.playBlindfold" />
    </>
  );
}

/** Which installed engine analyzes (Settings → Analysis); shown once there is more than one to choose from. */
function AnalysisEngineChoice() {
  const { t } = useTranslation('engines');
  const { engines } = useGameData();
  const chosen = analysisEngine.use();
  const installed = engines.filter(engine => engine.installed);
  if (installed.length < 2) return null;
  // An uninstalled choice falls back to Stockfish where it is used; show that here too.
  const analysisId = installed.some(engine => engine.id === chosen) ? chosen : 'stockfish';
  return (
    <div className="settings-row">
      <span className="settings-row-text"><strong>{t('analysis.title')}</strong><small>{t('analysis.note')}</small></span>
      <select className="settings-select" aria-label={t('analysis.title')} value={analysisId}
        onChange={e => analysisEngine.set(e.target.value)}>
        {installed.map(engine => <option key={engine.id} value={engine.id}>{engine.name}</option>)}
      </select>
    </div>
  );
}

function AnalysisSection() {
  const { analysis, setAutoAnalysis } = useAnalysis();
  const { t: grades } = useTranslation('insights');
  const examples: Grade[] = reviewBadges.use() ? ['tricky', 'clutch', 'greedy'] : ['best', 'good', 'mistake'];
  const toast = useToast();
  const { t } = useTranslation('settings');
  return (
    <>
      {!analysis?.batchLimit && <Switch id={anchorId('analysis.background')} label={t('analysis.background')} note={t('analysis.backgroundNote')} checked={analysis?.auto ?? true}
        onChange={on => { setAutoAnalysis(on).catch((e: Error) => toast(e.message)); }} />}
      <FlagSwitch setting={autoAnalysis} text="analysis.auto" />
      <FlagSwitch setting={browserEngine} text="analysis.device" />
      <FlagSwitch setting={reviewBadges} text="analysis.badges" />
      <div className="settings-grade-preview" aria-live="polite">
        {examples.map(grade => <Link key={grade} to={`/coach/progress?grade=${grade}`}>
          <img src={gradeIcon(grade)} alt="" width="22" height="22" />{grades(`quality.${grade}`)}
        </Link>)}
      </div>
      <AnalysisEngineChoice />
      <ChoiceRow setting={analysisDepth} values={ANALYSIS_DEPTHS} text="analysis.depth" group="analysis.depths" />
      <ChoiceRow setting={engineLines} values={ENGINE_LINES} text="analysis.lines" group="analysis.lineCounts" />
      <FlagSwitch setting={evalBar} text="analysis.evalBar" />
      <FlagSwitch setting={bestArrow} text="analysis.best" />
      <FlagSwitch setting={nextArrow} text="analysis.next" />
    </>
  );
}

function AccessibilitySection() {
  const { t } = useTranslation('settings');
  const contrast = boardTheme.use() === 'contrast';
  return (
    <>
      <ChoiceRow setting={uiSize} values={UI_SIZES} text="accessibility.size" group="accessibility.sizes" />
      <ChoiceRow setting={motion} values={MOTION_CHOICES} text="accessibility.motion" group="accessibility.motions" />
      <Switch id={anchorId('accessibility.contrast')} label={t('accessibility.contrast')} note={t('accessibility.contrastNote')} checked={contrast}
        onChange={on => boardTheme.set(on ? 'contrast' : boardTheme.fallback)} />
      <ChoiceRow setting={palette} values={PALETTES} text="accessibility.palette" group="accessibility.palettes" />
      <FlagSwitch setting={announceMoves} text="accessibility.announce" />
      <FlagSwitch setting={typedMoves} text="accessibility.typed" />
      <FlagSwitch setting={settingNotes} text="accessibility.notes" />
    </>
  );
}
