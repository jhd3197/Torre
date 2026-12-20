import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { api, ApiError } from '../lib/api';
import { exportLibrary } from '../lib/gameExport';
import { MAX_ARCHIVE, MAX_REQUEST } from '../lib/jdm';

type Action = 'pgn' | 'jdm' | 'compact';
interface Savings { beforeBytes: number; afterBytes: number; games: number }

/** Always targets the complete collection, including saved bot games outside the paginated list. */
export function LibraryTools({ showImport = true }: { showImport?: boolean }) {
  const { t, i18n } = useTranslation('games');
  const [busy, setBusy] = useState<Action | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const size = (n: number) => {
    if (n < 1000) return `${n} B`;
    const unit = n >= 1_000_000 ? 'megabyte' : 'kilobyte';
    const scale = unit === 'megabyte' ? 1_000_000 : 1000;
    return new Intl.NumberFormat(i18n.language, { style: 'unit', unit, maximumFractionDigits: 2 }).format(n / scale);
  };

  async function run(action: Action) {
    if (busy) return;
    setBusy(action);
    setConfirm(false);
    setError('');
    setMessage('');
    try {
      if (action === 'compact') {
        const { beforeBytes, afterBytes, games } = await api<Savings>('api/library/compact', {});
        setMessage(beforeBytes > afterBytes
          ? t('library.saved', { count: games, saved: size(beforeBytes - afterBytes), before: size(beforeBytes), after: size(afterBytes) })
          : t(games ? 'library.already' : 'library.empty'));
      } else {
        const { bytes, pgnBytes } = await exportLibrary(action);
        const large = pgnBytes > MAX_REQUEST || bytes > (action === 'jdm' ? MAX_ARCHIVE : MAX_REQUEST);
        const downloaded = action === 'jdm' && pgnBytes > bytes
          ? t('library.downloadSaved', { size: size(bytes), saved: size(pgnBytes - bytes) })
          : t('library.downloaded', { type: action.toUpperCase(), size: size(bytes) });
        setMessage(large ? downloaded + ' ' + t('library.useCli') : downloaded);
      }
    } catch (e) {
      setError(e instanceof ApiError && e.message ? e.message : t('library.failed'));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="library-tools" role="group" aria-label={t('library.manage')}>
      <div><strong>{t('library.manage')}</strong><p>{t('library.includes')}</p></div>
      <div className="library-actions">
        {showImport && <Link className="button" to="/import?source=file">{t('library.import')}</Link>}
        <button type="button" className="button" disabled={!!busy} onClick={() => run('pgn')}>{t('game.exportPgn')}</button>
        <button type="button" className="button" disabled={!!busy} onClick={() => run('jdm')}>{t('game.exportJdm')}</button>
        <button type="button" className="text-button" disabled={!!busy} aria-expanded={confirm}
          onClick={() => { setConfirm(!confirm); setMessage(''); setError(''); }}>{t('library.compact')}</button>
      </div>
      {confirm && <div className="library-confirm">
        <p>{t('library.confirmNote')} <code>torre compact --restore</code></p>
        <div className="library-actions">
          <button type="button" className="button primary" onClick={() => run('compact')}>{t('library.confirm')}</button>
          <button type="button" className="button" onClick={() => setConfirm(false)}>{t('library.cancel')}</button>
        </div>
      </div>}
      {(busy || message) && <p role="status">{busy ? t(busy === 'compact' ? 'library.compacting' : 'library.preparing') : message}</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
