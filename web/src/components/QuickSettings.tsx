import { useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { effectsVolume, masterVolume, muteAll, soundEffects } from '../lib/audio';
import { backgroundMusic, musicLevel } from '../lib/music';
import { Dialog } from './Dialog';
import { Glyph, type Mark } from './Glyph';

function Toggle({ icon, title, on, change }: { icon: Mark; title: string; on: boolean; change(on: boolean): void }) {
  return <button className="quick-toggle" type="button" role="switch" aria-checked={on} onClick={() => change(!on)}>
    <Glyph name={icon} size={22} />{title}
    <span aria-hidden="true"><i /></span>
  </button>;
}

/** A master mute never changes what comes back when it is lifted. */
export function AudioSwitches() {
  const { t } = useTranslation('nav');
  const muted = muteAll.use(), volume = masterVolume.use();
  const music = backgroundMusic.use(), level = musicLevel.use();
  const sounds = soundEffects.use(), effects = effectsVolume.use();
  return <div className="quick-switches">
    <Toggle icon="music" title={t('quick.music')} on={music === 'on' && level > 0} change={on => {
      if (on && !level) musicLevel.set(musicLevel.fallback);
      backgroundMusic.set(on ? 'on' : 'off');
    }} />
    <Toggle icon="sound" title={t('quick.effects')} on={sounds === 'on' && effects > 0} change={on => {
      if (on && !effects) effectsVolume.set(effectsVolume.fallback);
      soundEffects.set(on ? 'on' : 'off');
    }} />
    <Toggle icon="mute" title={t('quick.mute')} on={muted || !volume} change={on => {
      if (!on && !volume) masterVolume.set(masterVolume.fallback);
      muteAll.set(on);
    }} />
  </div>;
}

type Props = { place?: 'rail' | 'tab' | 'bar' | 'inline'; documentLinks?: boolean };

export function QuickSettings({ place = 'inline', documentLinks = false }: Props) {
  const { t } = useTranslation('nav');
  const [open, setOpen] = useState(false);
  const id = useId();
  const muted = muteAll.use(), level = masterVolume.use();
  const dismiss = () => setOpen(false);
  const label = t('quick.title');
  const icon = muted || !level ? 'mute' : place === 'inline' ? 'sliders' : 'sound';
  const trigger = <>
    <Glyph name={icon} size={place === 'tab' ? 28 : 23} />
    {place === 'rail' && <span className="rail-text">{t('rail.settings')}</span>}
    {place === 'tab' && <span>{t('quick.sound')}</span>}
  </>;
  const style = place === 'rail' ? 'rail-item rail-help rail-quick' : place === 'tab' ? 'tab-item' : 'quick-' + place;
  // Some server-rendered pages only load navigation and have no progress bridge.
  if (documentLinks && !document.querySelector('meta[name="account-progress"]')) {
    return <a href="/settings/sound" className={style} aria-label={label} title={label}>{trigger}</a>;
  }
  return <>
    <button type="button" className={style} aria-label={label} title={label}
      aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>{trigger}</button>
    {createPortal(<Dialog id={id} open={open} label={label} onClose={dismiss} lightDismiss>
      <div className="quick-settings">
        <div className="quick-heading">
          <h2>{label}</h2>
          <button type="button" onClick={dismiss} aria-label={t('quick.close')}><Glyph name="cross" size={22} /></button>
        </div>
        <AudioSwitches />
        <Link reloadDocument={documentLinks} to="/settings" onClick={dismiss}>
          <Glyph name="sliders" size={20} />{t('quick.all')}<Glyph name="right" size={16} />
        </Link>
      </div>
    </Dialog>, document.body)}
  </>;
}
