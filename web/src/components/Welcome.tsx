// The first-run welcome: pick the app's language, optionally download the coach's voice for it
// (with its size, Duolingo-style), then start. Shown once per data folder, over whatever page
// opened first; the server remembers it was answered (POST api/setup).
// On torre.sh the voices are already on the server and the player is signed in, so Rooky greets
// them by name and they choose a voice by ear: nothing there is downloaded or removed.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../lib/api';
import { language, LANGUAGE_NAMES, LANGUAGES } from '../i18n';
import { Mascot } from './Reward';
import { usePacks, VoicePackList } from './VoicePacks';
import { Flag } from './Flag';
import { isHosted } from '../lib/studio';
import { COACH_VOICES, coachVoice, type CoachVoice } from '../lib/voice';
import { useHostedAccount } from '../hooks/useHostedAccount';
import { useNarration } from '../hooks/useNarration';

export function FirstRun() {
  const [show, setShow] = useState(false);
  // Only an explicit "not onboarded" shows the welcome; a server without the endpoint skips it.
  useEffect(() => {
    let live = true;
    api<{ onboarded: boolean }>('api/setup')
      .then(state => { if (live) setShow(state.onboarded === false); })
      .catch(() => { /* no setup endpoint: nothing to ask */ });
    return () => { live = false; };
  }, []);
  if (!show) return null;
  return <Welcome onDone={() => setShow(false)} />;
}

function Welcome({ onDone }: { onDone: () => void }) {
  const finish = () => { void api('api/setup', { onboarded: true }).finally(onDone); };
  return (
    <div className="welcome" role="dialog" aria-modal="true" aria-labelledby="welcome-title">
      <div className="welcome-card">
        <Mascot pose="wave" size={110} />
        {isHosted() ? <HostedWelcome onFinish={finish} /> : <LocalWelcome onFinish={finish} />}
      </div>
    </div>
  );
}

function LanguageChoice() {
  const { t } = useTranslation('setup');
  const lang = language.use();
  return (
    <>
      <h2>{t('language')}</h2>
      <div className="welcome-languages" role="radiogroup" aria-label={t('language')}>
        {LANGUAGES.map(code => (
          <button key={code} type="button" role="radio" aria-checked={lang === code}
            className={`welcome-language${lang === code ? ' chosen' : ''}`} onClick={() => language.set(code)}>
            <Flag lang={code} size={42} />
            <span>{LANGUAGE_NAMES[code]}</span>
          </button>
        ))}
      </div>
    </>
  );
}

/** "Ana Pérez" -> "Ana"; nothing when all the account has is an email address. */
const firstName = (name = '') => (name.includes('@') ? '' : name.trim().split(/\s+/)[0]);

function HostedWelcome({ onFinish }: { onFinish: () => void }) {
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
    <>
      <h1 id="welcome-title">{name ? t('hosted.hello', { name }) : t('hosted.title')}</h1>
      <p className="welcome-lead">{t('hosted.lead')}</p>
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
      <button type="button" className="button primary squishy welcome-start" onClick={onFinish}>{t('hosted.start')}</button>
    </>
  );
}

function LocalWelcome({ onFinish }: { onFinish: () => void }) {
  const { t } = useTranslation('setup');
  const lang = language.use();
  const packs = usePacks();
  const downloading = !!packs.state?.job.running;
  const offered = packs.state?.packs.some(pack => pack.lang === lang) ?? true;
  return (
    <>
      <h1 id="welcome-title">{t('title')}</h1>
      <p className="welcome-lead">{t('lead')}</p>
      <LanguageChoice />

      <h2>{t('voice')}</h2>
      {offered && <p className="welcome-note">{t('voiceNote')}</p>}
      <VoicePackList lang={lang} packs={packs} />

      <button type="button" className="button primary squishy welcome-start" disabled={downloading} onClick={onFinish}>
        {downloading ? t('waiting') : t('start')}
      </button>
      <button type="button" className="text-button welcome-skip" onClick={onFinish}>{t('skip')}</button>
    </>
  );
}
