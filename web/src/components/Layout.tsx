// The studio's page header, dialogs and route content.
import { Suspense, useCallback, useState } from 'react';
import { Link, Outlet, useLocation, useMatches, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Dialog } from './Dialog';
import { Navigation } from './Navigation';
import { PageLoading } from './PageLoading';
import { useGameData, useToastMessage } from '../state/AppData';
import { PAGE_ART } from '../lib/art';
import { PageTitleContext, type PageTitle } from '../hooks/usePageTitle';
import { TopbarSlotsContext, type TopbarSlots } from './TopbarSlot';
import { usePhone } from '../hooks/usePhone';

/** `topbar: false` drops the shared top bar: the page's own hero or header is
 *  its title, so it owns the page's h1. `phone` does the same on a phone only, where
 *  a page with its own phone header can also give its whole height to itself (no tab bar). */
export interface RouteHandle {
  title: string;
  actions?: ('import' | 'new-game' | 'help')[];
  topbar?: boolean;
  phone?: { topbar?: boolean; tabbar?: boolean };
}

export function Layout() {
  const { t } = useTranslation('nav');
  const toastMessage = useToastMessage();
  const { insights } = useGameData();
  const matches = useMatches();
  const handle = [...matches].reverse().find(m => (m.handle as RouteHandle | undefined)?.title)?.handle as RouteHandle | undefined;
  const actions = handle?.actions ?? [];
  const navigate = useNavigate();
  const location = useLocation();
  const phone = usePhone();
  const [helpOpen, setHelpOpen] = useState(false);
  const [pageTitle, setPageTitle] = useState<PageTitle | null>(null);
  // Spots in the top bar a page can fill (TopbarSlot): a back link in the title's place, tools beside Help.
  const [slots, setSlots] = useState<TopbarSlots>({ lead: null, tools: null });
  const leadRef = useCallback((lead: HTMLElement | null) => setSlots(s => s.lead === lead ? s : { ...s, lead }), []);
  const toolsRef = useCallback((tools: HTMLElement | null) => setSlots(s => s.tools === tools ? s : { ...s, tools }), []);
  // Route titles stay English in the route table (PAGE_ART keys off them); they are translated here.
  const section = handle?.title ? t(`titles.${handle.title}`, { defaultValue: handle.title }) : t('brand');
  const pageArt = pageTitle?.art ?? (handle?.title ? PAGE_ART[handle.title] : undefined);

  const showTopbar = handle?.topbar !== false && !(phone && handle?.phone?.topbar === false);

  return (
    <Navigation name={insights?.user} showTabbar={handle?.phone?.tabbar}>
      {(menubar, tabs) => <>
        <main>
          {menubar}
          {showTopbar && <header className="topbar">
            <h1 id="page-title">
              {pageArt && <img className="page-art" src={pageArt} alt="" width="40" height="40" />}
              {pageTitle ? (
                <>
                  <Link className="page-crumb" to={`/${location.pathname.split('/')[1]}`}>{section}</Link>
                  <span className="page-crumb-sep" aria-hidden="true">/</span>
                  <span>{pageTitle.title}</span>
                </>
              ) : section}
            </h1>
            <div className="topbar-lead" ref={leadRef} />
            <div className="header-actions">
              {actions.includes('new-game') && <button className="button" id="choose-bot" type="button" onClick={() => navigate('/play/bots')}>{t('actions.newGame')}</button>}
              {actions.includes('import') && <button className="button import-trigger" type="button" onClick={() => navigate('/import')}>{t('import.title')}</button>}
              <div className="topbar-tools" ref={toolsRef} />
              <button className="icon-button" id="show-help" type="button" title={t('help.title')} aria-label={t('help.title')} onClick={() => setHelpOpen(true)}><img src="art/ui3d/help.webp" alt="" width="22" height="22" /></button>
            </div>
          </header>}
          <PageTitleContext.Provider value={setPageTitle}>
            <TopbarSlotsContext.Provider value={slots}>
              <Suspense fallback={<PageLoading />}><Outlet /></Suspense>
            </TopbarSlotsContext.Provider>
          </PageTitleContext.Provider>
        </main>
        {tabs}
        <HelpDialog open={helpOpen} onClose={() => setHelpOpen(false)} />
        <div id="toast" role="status" className={toastMessage ? 'visible' : ''}>{toastMessage}</div>
      </>}
    </Navigation>
  );
}

const HELP_ITEMS = ['move', 'castle', 'plan', 'squareControl', 'analysis', 'moveMarks', 'clear', 'navigate', 'links'] as const;

function HelpDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation('nav');
  return (
    <Dialog id="help-dialog" open={open} onClose={onClose}>
      <div className="dialog-heading"><h2><img className="dialog-art" src="art/ui3d/info.webp" alt="" width="36" height="36" />{t('help.title')}</h2><button type="button" className="icon-button" id="close-help" aria-label={t('help.close')} onClick={onClose}>×</button></div>
      <dl className="controls-list">{HELP_ITEMS.map(key => [<dt key={key}>{t(`help.items.${key}.term`)}</dt>, <dd key={`${key}-d`}>{t(`help.items.${key}.text`)}</dd>])}</dl>
    </Dialog>
  );
}
