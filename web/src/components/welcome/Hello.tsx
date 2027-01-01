// The first visit of somebody who is already signed in: Rooky knows their name, and the voices are on the server, so
// they are chosen by ear. Nothing here is downloaded or removed.
import { useTranslation } from 'react-i18next';
import { language } from '../../i18n';
import { useHostedAccount } from '../../hooks/useHostedAccount';
import { useNarration } from '../../hooks/useNarration';
import { COACH_VOICES, coachVoice, type CoachVoice } from '../../lib/voice';
import { usePacks } from '../VoicePacks';
import type { HelloProps } from '../Welcome';
import { LanguageChoice, Starts, WelcomeCard } from './parts';

/** "Ana Pérez" -> "Ana"; nothing when all the account has is an email address. */
const firstName = (name = '') => (name.includes('@') ? '' : name.trim().split(/\s+/)[0]);

export function Hello({ onDone, go }: HelloProps) {
  const { t } = useTranslation('setup');
  const { t: settings } = useTranslation('settings');
  const { t: lines } = useTranslation('voice');
  const name = firstName(useHostedAccount()?.name);
  const lang = language.use();
  const chosen = coachVoice.use();
  const recorded = usePacks().state?.packs.some(pack => pack.lang === lang && pack.installed);
  const narrator = useNarration();
  const pick = (voice: CoachVoice) => {
    coachVoice.set(voice);
    narrator.speak({ narration: (lines('great', { returnObjects: true }) as string[])[0] });
  };
  return (
    <WelcomeCard title={name ? t('hosted.hello', { name }) : t('hosted.title')} lead={t('hosted.lead')}>
      <LanguageChoice />
      {recorded && <>
        <h2>{t('voice')}</h2>
        <p className="welcome-note">{t('hosted.voiceNote')}</p>
        <div className="welcome-languages welcome-voices" role="radiogroup" aria-label={t('voice')}>
          {COACH_VOICES.map(voice => (
            <button key={voice} type="button" role="radio" aria-checked={chosen === voice}
              className={`welcome-language${chosen === voice ? ' chosen' : ''}`} onClick={() => pick(voice)}>
              <span>{settings(`voice.${voice}`)}</span>
            </button>
          ))}
        </div>
      </>}
      <Starts onDone={onDone} go={go} />
    </WelcomeCard>
  );
}
