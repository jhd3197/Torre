// The same navigation can surround app routes or stand alone beside a server-rendered page.
import { createElement, useEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { TooltipLayer } from './Tooltip';
import { useRail } from './rail/useRail';
import { assetUrl } from '../lib/base';
import { useNavItems, type NavItem } from '../lib/nav';
import { initials, useHostedAccount, type HostedAccount } from '../hooks/useHostedAccount';
import { usePhone } from '../hooks/usePhone';
import { cardDue, markStarred, REPO_URL, snooze } from '../lib/githubStar';
import { Glyph } from './Glyph';

/** The phone's tab bar: the five places a thumb goes most. The rest are a tap away from Home and Profile. */
const TABS: NavItem[] = [
  { to: '/', key: 'home', icon: 'art/nav/home.png', end: true },
  { to: '/play/bots', key: 'play', icon: 'art/nav/play.png', match: '/play' },
  { to: '/story', key: 'story', icon: 'art/nav/explore.png', match: '/story' },
  { to: '/puzzles', key: 'puzzles', icon: 'art/nav/puzzles.png', match: '/puzzles' },
  { to: '/profile', key: 'profile', icon: 'art/nav/awards.png', match: '/profile' },
];

// Anything a click on the rail should leave alone: links, controls, menus.
const INTERACTIVE = 'a, button, input, select, textarea, label, [role="menu"], [role="menuitem"], .rail-star-card';

const chevronsRight = (
  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 6 6 6-6 6" /><path d="m12 6 6 6-6 6" /></svg>
);
const chevronsLeft = (
  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m18 6-6 6 6 6" /><path d="m12 6-6 6 6 6" /></svg>
);
const closeCross = (
  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M5 5l14 14M19 5 5 19" /></svg>
);

/** A popover anchored to its trigger; Escape or a click elsewhere closes it. */
function usePopover() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const handler = (e: globalThis.MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);
  return { open, setOpen, ref };
}

const starIcon = (
  <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24"><path d="M12 2.5l2.94 5.96 6.56.95-4.75 4.63 1.12 6.54L12 17.5l-5.87 3.08 1.12-6.54L2.5 9.41l6.56-.95z" fill="currentColor" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /></svg>
);

/** The star beside the logo: Torre's page on GitHub, where a star helps others find it. */
function GithubStar({ onStarred }: { onStarred: () => void }) {
  const { t } = useTranslation('nav');
  return (
    <a className="rail-star" href={REPO_URL} target="_blank" rel="noopener noreferrer"
      aria-label={t('star.label')} data-tip={t('star.tip')} onClick={onStarred}>
      {starIcon}
      <span className="rail-star-sparks" aria-hidden="true"><i /><i /><i /><i /><i /><i /></span>
    </a>
  );
}

/** Now and then, a card asking for that star (lib/githubStar.ts says when). */
function GithubStarCard({ onStarred, onLater }: { onStarred: () => void; onLater: () => void }) {
  const { t } = useTranslation('nav');
  return (
    <div className="rail-star-card" role="note">
      <p className="rail-star-card-title"><span aria-hidden="true"><Glyph name="star" /></span> {t('star.title')}</p>
      <p className="rail-star-card-body">{t('star.body')}</p>
      <div className="rail-star-card-actions">
        <a className="rail-star-card-go" href={REPO_URL} target="_blank" rel="noopener noreferrer" onClick={onStarred}>{t('star.go')}</a>
        <button type="button" className="rail-star-card-later" onClick={onLater}>{t('star.later')}</button>
      </div>
    </div>
  );
}

/** The bottom of the rail: who you are, plus importing a game — everything
 *  else that belongs to the player lives on the Profile page now. */
function WorkspaceMenu({ folded, name, account, documentLinks }: {
  folded: boolean; name: string; account: HostedAccount | null; documentLinks: boolean;
}) {
  const { t } = useTranslation('nav');
  const { open, setOpen, ref } = usePopover();
  const close = () => setOpen(false);
  return (
    <div className="rail-pop" ref={ref}>
      <button
        type="button"
        className="rail-user"
        onClick={() => setOpen(v => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={folded ? t('workspace.labelFor', { name }) : undefined}
        data-tip={folded && !open ? name : undefined}
        data-tip-side="right"
      >
        <span className="rail-avatar" aria-hidden="true">{initials(name)}</span>
        <span className="rail-user-name">{name}</span>
        <svg className="rail-caret" aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m7 10 5 5 5-5" /></svg>
      </button>
      {open && (
        <div className={`rail-menu ${folded ? 'rail-menu-beside' : 'rail-menu-above'}`} role="menu" aria-label={t('workspace.label')}>
          <NavLink reloadDocument={documentLinks} to="/profile" role="menuitem" className="rail-menu-item" onClick={close}>{t('rail.profile')}</NavLink>
          <NavLink reloadDocument={documentLinks} to="/settings" role="menuitem" className="rail-menu-item" onClick={close}>{t('rail.settings')}</NavLink>
          <div className="rail-menu-rule" role="separator" />
          <Link reloadDocument={documentLinks} to="/import" role="menuitem" className="rail-menu-item" onClick={close}>{t('import.title')}</Link>
          {account && <>
            <div className="rail-menu-rule" role="separator" />
            {/* Plain links: the sign-in gateway answers these, not the app's router. */}
            {account.admin && <a href={documentLinks ? '/admin' : 'admin'} role="menuitem" className="rail-menu-item">{t('rail.admin')}</a>}
            <a href={documentLinks ? '/logout' : 'logout'} role="menuitem" className="rail-menu-item">{t('rail.signOut')}</a>
          </>}
        </div>
      )}
    </div>
  );
}

interface NavigationProps {
  /** The app places the menu inside main and the tabs above its dialogs. */
  children?: ReactNode | ((menubar: ReactNode, tabs: ReactNode) => ReactNode);
  name?: string;
  /** Use root-relative resources and let the browser open each destination. */
  documentLinks?: boolean;
  showTabbar?: boolean;
}

export function Navigation({ children, name, documentLinks = false, showTabbar = true }: NavigationProps) {
  const { t } = useTranslation('nav');
  const location = useLocation();
  const prefix = documentLinks ? '/' : '';
  const activityLinks = document.querySelector<HTMLMetaElement>('meta[name="activity-links"]');
  // A host may give a nested route its own link. Only that link should be current.
  const extraActive = activityLinks?.dataset.routes?.split(' ').includes(location.pathname);
  const { narrow, collapsed, drawer, toggle, openDrawer, closeDrawer } = useRail();
  const phone = usePhone();
  // The links and their order are the player's (Settings → Sidebar); see lib/nav.ts.
  const links = useNavItems();
  const account = useHostedAccount(prefix + 'auth/me');
  // The hosted leaderboard lives alongside Play. Keep saved sidebar orders intact.
  const nav = [...links];
  if (account) {
    const play = nav.findIndex(item => item.key === 'play');
    nav.splice(play < 0 ? nav.length : play + 1, 0, {
      to: '/leaderboard', key: 'leaderboard', icon: 'art/ui3d/victory.webp', end: true,
    });
  }
  const folded = collapsed && !narrow;
  const [starCard, setStarCard] = useState(() => cardDue());
  const starred = () => { markStarred(); setStarCard(false); };

  // Any empty part of the rail — anything that is not a link or a control —
  // opens or folds it on a click, unless text is being selected.
  const onRailClick = (e: MouseEvent<HTMLElement>) => {
    if (e.target instanceof Element && e.target.closest(INTERACTIVE)) return;
    if (window.getSelection?.()?.toString()) return;
    toggle();
  };

  // Give feedback on the link itself. Snapshotting the whole page on rail or
  // tab navigation can crash WebKit while the next screen is loading.
  const navItem = (item: NavItem) => (
    <NavLink
      key={item.key}
      to={item.to}
      end={item.end || extraActive}
      reloadDocument={documentLinks}
      className={({ isActive }) => `rail-item${(item.match ? !extraActive && location.pathname.startsWith(item.match) : isActive) ? ' active' : ''}`}
      style={{ '--icon': `url(${assetUrl(prefix + item.icon)})` } as CSSProperties}
      data-tip={folded ? t(`rail.${item.key}`) : undefined}
      data-tip-side="right"
    >
      <span className="rail-icon" aria-hidden="true" />
      <span className="rail-text">{t(`rail.${item.key}`)}</span>
    </NavLink>
  );

  const closeLabel = narrow ? t('rail.closeMenu') : t('rail.fold');
  const withTabs = phone && showTabbar;

  const tabItem = (item: NavItem) => {
    const active = !extraActive && (item.match ? location.pathname.startsWith(item.match) : location.pathname === item.to);
    return (
      <NavLink key={item.key} to={item.to} end={item.end || extraActive} reloadDocument={documentLinks}
        className={`tab-item${active ? ' active' : ''}`}
        aria-current={active ? 'page' : undefined} style={{ '--icon': `url(${assetUrl(prefix + item.icon)})` } as CSSProperties}>
        <span className="tab-icon" aria-hidden="true" />
        <span>{t(`rail.${item.key}`)}</span>
      </NavLink>
    );
  };

  const menubar = narrow && !phone && (
    <div className="rail-menubar">
      <button type="button" className="rail-burger" aria-label={t('rail.openMenu')} onClick={openDrawer}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
      </button>
      <img className="rail-menubar-logo" src={prefix + 'art/logo/app-icon-64.png'} alt="" width="24" height="24" />
      <span>{t('brand')}</span>
    </div>
  );
  const tabs = withTabs && (
    <nav className="tabbar" aria-label={t('rail.sections')}>
      {TABS.map(tabItem)}
      {activityLinks && createElement('torre-tab-links', { 'data-path': location.pathname })}
    </nav>
  );

  return (
    <div className="shell" data-rail={phone ? 'tabs' : narrow ? 'drawer' : folded ? 'folded' : 'open'} data-drawer-open={drawer ? 'true' : undefined}
      data-tabbar={withTabs ? 'true' : undefined}>
      {!phone && <aside className="rail-shell" data-folded={folded ? 'true' : 'false'} onClick={onRailClick}>
        <div className="rail-head">
          {folded ? (
            // Folded, the logo is the way back: it turns into the expand icon
            // as soon as the pointer is anywhere over the rail.
            <button
              type="button"
              className="rail-logo-toggle"
              onClick={toggle}
              aria-label={t('rail.expand')}
              aria-expanded="false"
              data-tip={`${t('rail.expand')}  [`}
              data-tip-side="right"
            >
              <img className="rail-logo" src={prefix + 'art/logo/mark.png'} alt="" width="26" height="26" />
              <span className="rail-open-icon">{chevronsRight}</span>
            </button>
          ) : (
            <>
              <Link reloadDocument={documentLinks} className="rail-brand" to="/" aria-label={t('rail.brandHome')} onClick={narrow ? closeDrawer : undefined}>
                <img className="rail-logo" src={prefix + 'art/logo/mark.png'} alt="" width="30" height="30" />
                <span className="rail-brand-text">
                  <span className="rail-brand-name">{t('brand')}</span>
                </span>
              </Link>
              <GithubStar onStarred={starred} />
              <button
                type="button"
                className="rail-head-btn"
                onClick={toggle}
                aria-label={closeLabel}
                aria-expanded="true"
                data-tip={narrow ? closeLabel : `${closeLabel}  [`}
              >
                {narrow ? closeCross : chevronsLeft}
              </button>
            </>
          )}
        </div>
        <nav className="rail-nav" aria-label={t('rail.sections')}>
          {nav.map(navItem)}
          {activityLinks && createElement('torre-rail-links', { 'data-path': location.pathname })}
        </nav>
        {starCard && !folded && <GithubStarCard onStarred={starred} onLater={() => { snooze(); setStarCard(false); }} />}
        <div className="rail-foot">
          <WorkspaceMenu folded={folded} name={account?.name || name || t('common:player')} account={account} documentLinks={documentLinks} />
        </div>
      </aside>}
      {drawer && !phone && <button type="button" className="rail-backdrop" aria-label={t('rail.closeNavigation')} onClick={closeDrawer} />}
      {typeof children === 'function' ? children(menubar, tabs) : <>{menubar}{children}{tabs}</>}
      <TooltipLayer />
    </div>
  );
}
