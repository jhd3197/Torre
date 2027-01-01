// Settings on a phone: a list of the sections with what each is set to now, and a page of its own for each.
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { language, LANGUAGE_NAMES } from '../../i18n';
import { analysisDepth, puzzleHelp, quietCoach, uiSize } from '../../lib/settings';
import { masterVolume, muteAll } from '../../lib/audio';
import { coachVoice } from '../../lib/voice';
import { isHosted } from '../../lib/studio';
import { settingsPath } from '../../lib/routes';
import { useHostedAccount } from '../../hooks/useHostedAccount';
import { useLooks } from '../../components/settings/Looks';
import { BACK_ICON } from '../../components/workspace/PhoneParts';
import { DevBadge } from '../../components/DevBadge';
import { sectionTitle, SETTINGS_GROUPS, visibleSection, type SectionId } from './search';
import { SectionPicture } from './SectionPicture';

/** The sidebar has no page here: a phone has a tab bar. */
export const isPhoneSection = (id: SectionId) => id !== 'sidebar';

/** What each section is set to now, in a few words beside its name. */
function useSummaries(): Partial<Record<SectionId, string>> {
  const { t } = useTranslation('settings');
  const lang = language.use(), pieces = useLooks('pieces'), muted = muteAll.use(), volume = masterVolume.use();
  const voice = coachVoice.use(), quiet = quietCoach.use(), help = puzzleHelp.use(), depth = analysisDepth.use(), size = uiSize.use();
  return {
    general: LANGUAGE_NAMES[lang],
    display: pieces.all.find(look => look.id === pieces.chosen)?.name,
    sound: muted ? t('phone.muted') : `${volume}%`,
    // torre.sh has voices with names of their own.
    voice: quiet ? t('phone.quiet') : isHosted() ? undefined : t(`voice.${voice}`),
    learning: t(`learning.helps.${help}`),
    analysis: t(`analysis.depths.${depth}`),
    accessibility: t(`accessibility.sizes.${size}`),
  };
}

/** /settings on a phone: the search box, who you are (on torre.sh), and the sections;
 *  while searching, what the search found in the sections' place. */
export function PhoneSettingsHome({ search, results }: { search: ReactNode; results?: ReactNode }) {
  const { t } = useTranslation('settings');
  const account = useHostedAccount();
  const summaries = useSummaries();
  return (
    <>
      <header className="phone-settings-head">
        <Link className="phone-icon-button" to="/" aria-label={t('phone.home')}>{BACK_ICON}</Link>
        <h1>{t('title')}</h1>
      </header>
      {search}
      {results ?? <>
        {account && (
          <Link className="phone-settings-account" to={settingsPath('account')}>
            <SectionPicture id="account" size={64} />
            <span><strong>{account.name}{account.admin && <> <DevBadge /></>}</strong><small>{account.email}</small></span>
          </Link>
        )}
        {SETTINGS_GROUPS.map(group => group.filter(id => id !== 'account' && isPhoneSection(id) && visibleSection(id))).filter(ids => ids.length).map(ids => (
          <ul key={ids[0]} className="phone-settings-list">
            {ids.map(id => (
              <li key={id}>
                <Link to={settingsPath(id)}>
                  <SectionPicture id={id} />
                  <strong>{sectionTitle(t, id)}</strong>
                  {summaries[id] && <small>{summaries[id]}</small>}
                </Link>
              </li>
            ))}
          </ul>
        ))}
      </>}
    </>
  );
}

/** One section on a phone: a header that stays put while its rows scroll beneath. */
export function PhoneSettingsSection({ id, children }: { id: SectionId; children: ReactNode }) {
  const { t } = useTranslation('settings');
  return (
    <>
      <header className="phone-settings-head sub">
        <Link className="phone-icon-button" to={settingsPath()} aria-label={t('phone.back')}>{BACK_ICON}</Link>
        <h1 id={`settings-${id}-title`}>{sectionTitle(t, id)}</h1>
      </header>
      <section id={`settings-${id}`} className="settings-group phone-settings-section" aria-labelledby={`settings-${id}-title`}>
        {children}
      </section>
    </>
  );
}
