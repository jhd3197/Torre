// The tools of the whole collection, in the line at the top: bring games in, and behind "More" what is rarely needed.
// They cover every saved game, with those against bots, not just the ones on the page.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { api, ApiError } from '../lib/api';
import { exportLibrary } from '../lib/gameExport';
import { MAX_ARCHIVE, MAX_REQUEST } from '../lib/jdm';
import { useToast } from '../state/AppData';
import { MoreMenu, PageTools } from './PageTools';

type Action = 'pgn' | 'jdm' | 'compact';
interface Savings { beforeBytes: number; afterBytes: number; games: number }

export function LibraryTools() {
  const { t, i18n } = useTranslation('games');
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const size = (n: number) => {
    if (n < 1000) return `${n} B`;
    const unit = n >= 1_000_000 ? 'megabyte' : 'kilobyte';
    const scale = unit === 'megabyte' ? 1_000_000 : 1000;
    return new Intl.NumberFormat(i18n.language, { style: 'unit', unit, maximumFractionDigits: 2 }).format(n / scale);
  };

  async function run(action: Action) {
    if (busy) return;
    setBusy(true);
    setConfirm(false);
    toast(t(action === 'compact' ? 'library.compacting' : 'library.preparing'));
    try {
      if (action === 'compact') {
        const { beforeBytes, afterBytes, games } = await api<Savings>('api/library/compact', {});
        toast(beforeBytes > afterBytes
          ? t('library.saved', { count: games, saved: size(beforeBytes - afterBytes), before: size(beforeBytes), after: size(afterBytes) })
          : t(games ? 'library.already' : 'library.empty'));
      } else {
        const { bytes, pgnBytes } = await exportLibrary(action);
        const large = pgnBytes > MAX_REQUEST || bytes > (action === 'jdm' ? MAX_ARCHIVE : MAX_REQUEST);
        const downloaded = action === 'jdm' && pgnBytes > bytes
          ? t('library.downloadSaved', { size: size(bytes), saved: size(pgnBytes - bytes) })
          : t('library.downloaded', { type: action.toUpperCase(), size: size(bytes) });
        toast(large ? downloaded + ' ' + t('library.useCli') : downloaded);
      }
    } catch (e) {
      toast(e instanceof ApiError && e.message ? e.message : t('library.failed'));
    } finally {
      setBusy(false);
    }
  }

  return <>
    <PageTools>
      <Link className="button" to="/import">{t('diary.import')}</Link>
      <MoreMenu label={t('game.more')}>
        <button type="button" role="menuitem" disabled={busy} onClick={() => void run('pgn')}>{t('game.exportPgn')}</button>
        <button type="button" role="menuitem" disabled={busy} onClick={() => void run('jdm')}>{t('game.exportJdm')}</button>
        <button type="button" role="menuitem" disabled={busy} onClick={() => setConfirm(true)}>{t('library.compact')}</button>
      </MoreMenu>
    </PageTools>
    {confirm && <div className="diary-confirm" role="group" aria-label={t('library.compact')}>
      <p>{t('library.confirmNote')} <code>torre compact --restore</code></p>
      <button type="button" className="button primary" autoFocus onClick={() => void run('compact')}>{t('library.confirm')}</button>
      <button type="button" className="button" onClick={() => setConfirm(false)}>{t('library.cancel')}</button>
    </div>}
  </>;
}
