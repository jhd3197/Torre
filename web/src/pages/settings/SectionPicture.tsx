// The small picture of each section of Settings. Three of them show what is chosen: the language, the pieces and who the
// player is.
import { Flag } from '../../components/Flag';
import { PlayerFace } from '../../components/PlayerFace';
import { language } from '../../i18n';
import { pieceSrc, usePieceSet } from '../../lib/pieces';
import { isHosted } from '../../lib/studio';
import type { SectionId } from './search';

const PICTURES: Record<Exclude<SectionId, 'display'>, string> = {
  account: 'mascot/small/wave.webp', emails: 'home/paper-plane.webp', sound: 'ui3d/sound.webp', voice: 'mascot/small/host.webp', learning: 'topics/explore.webp',
  analysis: 'topics/analysis.webp', ai: 'home/robot.webp', engines: 'topics/bots.webp', general: 'ui3d/settings.webp', sidebar: 'mascot/small/pointer.webp',
  accessibility: 'mascot/small/magnify.webp', data: 'nav/import.webp', about: 'logo/app-icon-64.png',
};

export function SectionPicture({ id, size = 44 }: { id: SectionId; size?: number }) {
  const lang = language.use(), pieces = usePieceSet();
  if (id === 'general' && isHosted()) return <span className="settings-picture" style={{ width: size }}><Flag lang={lang} size={size * .82} /></span>;
  const picture = <img className="settings-picture" src={id === 'display' ? pieceSrc('N', pieces) : `art/${PICTURES[id]}`} width={size} height={size} alt="" />;
  return id === 'account' ? <PlayerFace className="player-face settings-picture" size={size}>{picture}</PlayerFace> : picture;
}
