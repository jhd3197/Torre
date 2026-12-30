// The studio's frame around a page: the menu, the way back, a page's own tools and the messages.
import { Suspense, useCallback, useState } from 'react';
import { Outlet, useMatches } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Navigation } from './Navigation';
import { PageLoading } from './PageLoading';
import { useGameData, useToastMessage } from '../state/AppData';
import { PageTitleContext, type PageTitle } from '../hooks/usePageTitle';
import { PageToolsContext } from './PageTools';
import { usePhone } from '../hooks/usePhone';
import { enter } from '../lib/back';

/** What a route says about its page. The menu names the page you are on, so nothing repeats the name on top of it:
 *  the heading is there for a screen reader only, unless the page shows its own (`heading`). A board screen can
 *  keep its own way back (`back: false`) and, on a phone, the room of the tab bar. */
export interface RouteHandle {
  title: string;
  heading?: boolean;
  back?: boolean;
  phone?: { heading?: boolean; back?: boolean; tabbar?: boolean };
}

export function Layout() {
  const { t } = useTranslation('nav');
  const toastMessage = useToastMessage();
  const { insights } = useGameData();
  const matches = useMatches();
  const page = [...matches].reverse().find(m => (m.handle as RouteHandle | undefined)?.title);
  const handle = page?.handle as RouteHandle | undefined;
  const phone = usePhone();
  const [pageTitle, setPageTitle] = useState<PageTitle | null>(null);
  const [tools, setTools] = useState<HTMLElement | null>(null);
  const toolsRef = useCallback((element: HTMLElement | null) => setTools(element), []);
  if (page) enter(page.id);
  const section = handle?.title ? t(`titles.${handle.title}`, { defaultValue: handle.title }) : t('brand');
  const ownHeading = handle?.heading || (phone && handle?.phone?.heading);

  return (
    <Navigation name={insights?.user} showTabbar={handle?.phone?.tabbar} showBack={handle?.back !== false && !(phone && handle?.phone?.back === false)}>
      {({ menubar, tabs, back }) => <>
        <main>
          {menubar}
          <div className="page-bar">{back}<div className="page-tools" ref={toolsRef} /></div>
          {!ownHeading && <h1 id="page-title" className="sr-only">{pageTitle ? `${section}: ${pageTitle.title}` : section}</h1>}
          <PageTitleContext.Provider value={setPageTitle}>
            <PageToolsContext.Provider value={tools}>
              <Suspense fallback={<PageLoading />}><Outlet /></Suspense>
            </PageToolsContext.Provider>
          </PageTitleContext.Provider>
        </main>
        {tabs}
        <div id="toast" role="status" className={toastMessage ? 'visible' : ''}>{toastMessage}</div>
      </>}
    </Navigation>
  );
}
