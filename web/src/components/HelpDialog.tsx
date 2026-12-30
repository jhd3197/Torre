// Help, from the foot of the menu: how the board works, and where to write when something is wrong.
import { useTranslation } from 'react-i18next';
import { studioHost } from '../lib/studio';
import { REPO_URL } from '../lib/githubStar';
import { Dialog } from './Dialog';
import { Glyph } from './Glyph';

const HELP_ITEMS = ['move', 'castle', 'plan', 'analysis', 'moveMarks', 'clear', 'navigate', 'links'] as const;

export function HelpDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, i18n } = useTranslation('nav');
  const host = studioHost()?.dataset.help;
  // The host writes one address for each language, as "en=/feedback es=/es/feedback".
  const places = Object.fromEntries((host ?? '').split(' ').map(entry => entry.split('=')));
  const write = places[i18n.language.slice(0, 2)] ?? places.en ?? REPO_URL + '/issues';
  return (
    <Dialog id="help-dialog" label={t('help.title')} open={open} onClose={onClose}>
      <div className="dialog-heading"><h2>{t('help.title')}</h2><button type="button" className="icon-button" id="close-help" aria-label={t('help.close')} onClick={onClose}><Glyph name="cross" size={22} /></button></div>
      <dl className="controls-list">{HELP_ITEMS.map(key => [<dt key={key}>{t(`help.items.${key}.term`)}</dt>, <dd key={`${key}-d`}>{t(`help.items.${key}.text`)}</dd>])}</dl>
      <p className="help-write">{t('help.write')} <a className="button" href={write}>{t('help.send')}</a></p>
    </Dialog>
  );
}
