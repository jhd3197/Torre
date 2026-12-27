// About: which Torre this is and what its latest release changed, where its data lives, the engines
// it runs, the keyboard shortcuts, and the open projects it is built on, with their licences.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { Glyph } from '../../components/Glyph';
import { api } from '../../lib/api';
import { useGameData, useToast } from '../../state/AppData';
import { anchorId, Row, Subheading } from './controls';

/** GET /api/about (api_games.about). */
interface About {
  name: string;
  version: string | null;
  dataDir: string;
  release: { title: string; date: string | null; summary: string } | null;
}

/** The keys that do something, and where (the board's own controls are under Help on board pages). */
const SHORTCUTS = [['[', 'rail'], ['arrows', 'step'], ['F', 'flip'], ['Esc', 'clear']] as const;

/** What Torre is built on; installed engines are credited from their own entries below these. */
const CREDITS = [
  { name: 'python-chess', license: 'GPL-3.0', url: 'https://github.com/niklasf/python-chess', key: 'pythonChess' },
  { name: 'Lichess puzzle database', license: 'CC0', url: 'https://database.lichess.org/#puzzles', key: 'puzzles' },
  { name: 'Kokoro', license: 'Apache-2.0', url: 'https://github.com/hexgrad/kokoro', key: 'kokoro' },
  { name: 'FSRS', license: 'MIT', url: 'https://github.com/open-spaced-repetition/py-fsrs', key: 'fsrs' },
] as const;

export function AboutSection() {
  const { t } = useTranslation('settings');
  const { hash } = useLocation();
  const id = anchorId('about.support');
  const source = location.hostname === 'torre.sh' ? 'studio' : 'desktop';

  return (
    <>
      <details className="settings-block torre-support" id={id} open={hash === '#' + id}>
        <summary>
          <span><strong>{t('about.author')}</strong><small>{t('about.free')}</small></span>
          <span>{t('about.support')} <Glyph name="down" /></span>
        </summary>
        <div className="torre-support-body">
          <img src="art/video/figure-rook-gift.webp" width="108" height="108" alt="" loading="lazy" />
          <p>{t('about.supportNote')}</p>
          <div className="torre-support-links">
            <a href={`https://github.com/sponsors/jhd3197?metadata_project=torre&metadata_source=${source}`} target="_blank" rel="noopener noreferrer">
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
                <path d="M12 21 3.7 12.5a5.6 5.6 0 0 1 7.9-8L12 5l.4-.5a5.6 5.6 0 0 1 7.9 8Z" />
              </svg>
              GitHub Sponsors
            </a>
            <a href="https://buymeacoffee.com/jhd3197" target="_blank" rel="noopener noreferrer">
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 8h14v6a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6ZM17 9h2a3 3 0 0 1 0 6h-2M6 3v2m4-3v3m4-2v2" />
              </svg>
              {t('about.coffee')}
            </a>
          </div>
        </div>
      </details>
      <StudioDetails />
    </>
  );
}

function StudioDetails() {
  const { t } = useTranslation('settings');
  const toast = useToast();
  const { engines } = useGameData();
  const [about, setAbout] = useState<About | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    api<About>('api/about').then(setAbout).catch(() => setFailed(true));
  }, []);
  const installed = engines.filter(engine => engine.installed);

  async function copyPath() {
    if (!about) return;
    try { await navigator.clipboard.writeText(about.dataDir); toast(t('about.copied')); } catch { toast(t('about.copyBlocked')); }
  }

  if (failed) return <p className="settings-section-note" role="alert">{t('about.unavailable')}</p>;
  if (!about) return <p className="settings-section-note" role="status">{t('about.loading')}</p>;
  const release = about.release;
  return (
    <>
      <Row id={anchorId('about.version')} label={t('about.version')} note={release?.date ? t('about.released', { date: release.date }) : ''} keepNote>
        <strong className="settings-value">{about.name} {about.version}</strong>
      </Row>
      {release?.title && (
        <div className="settings-block" id={anchorId('about.whatsNew')}>
          <Subheading>{t('about.whatsNew')}</Subheading>
          <p className="settings-release"><strong>{release.title}</strong> {release.summary}</p>
        </div>
      )}
      <Row id={anchorId('about.data')} label={t('about.data')} note={t('about.dataNote')} keepNote>
        <button type="button" className="button" onClick={() => void copyPath()}>{t('about.copy')}</button>
      </Row>
      <code className="settings-path">{about.dataDir}</code>

      <Subheading id={anchorId('about.engines')}>{t('about.engines')}</Subheading>
      {installed.length ? (
        <ul className="settings-about-list">
          {installed.map(engine => (
            <li key={engine.id}>
              <strong>{engine.name}</strong>
              <span>{engine.version ?? t('about.noVersion')}</span>
              <a href={engine.repo_url} target="_blank" rel="noreferrer">{engine.license}</a>
            </li>
          ))}
        </ul>
      ) : <p className="settings-section-note">{t('about.noEngines')}</p>}

      <Subheading id={anchorId('about.shortcuts')}>{t('about.shortcuts')}</Subheading>
      <dl className="settings-shortcuts">
        {SHORTCUTS.map(([key, what]) => [
          <dt key={what}><kbd>{key === 'arrows' ? t('about.keys.arrows') : key}</kbd></dt>,
          <dd key={`${what}-d`}>{t(`about.keys.${what}`)}</dd>,
        ])}
      </dl>

      <Subheading id={anchorId('about.credits')}>{t('about.credits')}</Subheading>
      <ul className="settings-about-list">
        {CREDITS.map(credit => (
          <li key={credit.key}>
            <strong>{credit.name}</strong>
            <span>{t(`about.uses.${credit.key}`)}</span>
            <a href={credit.url} target="_blank" rel="noreferrer">{credit.license}</a>
          </li>
        ))}
      </ul>
    </>
  );
}
