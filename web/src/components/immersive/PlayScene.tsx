import { TableContext } from './tableVisit';
import { useContext, useEffect, useEffectEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { motion, motionReduced } from '../../lib/settings';
import { cabin, layer, outside, playView, playViews, scenery, shades, useRoom, type Place, type PlayView, type Room, type Traveller } from './views';
import { Guest } from './Guest';
import { CursorRook } from '../CursorRook';
import { Glyph } from '../Glyph';
import type { mountVista } from './vista';
import '../../styles/_play-views.scss';
import '../../styles/_table.scss';
import '../../styles/_journey.scss';
import '../../styles/_andes.scss';

export function ViewPicker({ compact = false }: { compact?: boolean }) {
  const preferred = playView.use();
  const { camera } = useContext(TableContext);
  const view = camera?.view ?? preferred;
  const change = camera?.set ?? playView.set;
  const { t } = useTranslation('play');
  const label = t('view.label');
  if (playViews.length < 2) return null;
  if (compact)
    return (
      <select
        className="play-view-compact"
        aria-label={label}
        value={view}
        onChange={(e) => change(e.target.value as PlayView)}
      >
        {playViews.map((mode) => (
          <option key={mode} value={mode}>
            {t(`view.${mode}`)}
          </option>
        ))}
      </select>
    );
  return (
    <div className="play-views" role="group" aria-label={label}>
      {playViews.map((mode) => (
        <button
          key={mode}
          type="button"
          data-view={mode}
          aria-pressed={view === mode}
          onClick={() => change(mode)}
        >
          {t(`view.${mode}`)}
        </button>
      ))}
    </div>
  );
}

interface RoomProps {
  room?: Room;
  place?: Place;
  trainAvailable?: boolean;
  immersive?: boolean;
}

interface SceneProps extends RoomProps {
  name: string;
  traveller?: Traveller;
  rooky?: boolean;
  avatar: string;
  pose: string;
  resting: boolean;
}

export function reaction(
  thinking: boolean,
  san: string | undefined,
  playerMoved: boolean,
  result: string | null,
) {
  if (result === '1/2-1/2') return 'sit';
  if (result) return san?.endsWith('#') && playerMoved ? 'alert' : 'grin';
  if (playerMoved && /[x+]/.test(san ?? '')) return 'alert';
  if (thinking) return 'think';
  if (san?.includes('x') || san?.includes('+')) return 'grin';
  if (san?.startsWith('O-O')) return 'ponder';
  return 'sit';
}

function WindowView({ room, stopped, onLook }: { room: Room; stopped: boolean; onLook: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const mounted = useRef<ReturnType<typeof mountVista> | null>(null);
  const glance = useEffectEvent(onLook);
  const start = useEffectEvent((vista: ReturnType<typeof mountVista>) => {
    void vista.show(room);
    vista.rate(stopped ? 0 : 0.65);
  });
  useEffect(() => {
    const node = ref.current!;
    const listener = () => glance();
    let active = true;
    import('./vista')
      .then(({ mountVista }) => {
        if (!active) return;
        const vista = (mounted.current = mountVista(node, node, layer));
        start(vista);
      })
      .catch(() => {
        /* The static window underneath remains visible. */
      });
    node.addEventListener('look-outside', listener);
    return () => {
      active = false;
      node.removeEventListener('look-outside', listener);
      mounted.current?.dispose();
      mounted.current = null;
    };
  }, []);
  useEffect(() => {
    void mounted.current?.show(room);
  }, [room]);
  useEffect(() => {
    mounted.current?.rate(stopped ? 0 : 0.65);
  }, [stopped]);
  return <canvas ref={ref} aria-hidden="true" />;
}

const frames = { sea: 'liner', air: 'jet', train: 'salon' };

export function PlayScene({ name, traveller: companion, rooky, avatar, pose, resting, immersive, room: fixed, place, trainAvailable }: SceneProps) {
  const traveller = companion?.figure ? undefined : companion;
  const room = useRoom(fixed, trainAvailable);
  const open = outside.use() === 'on' && !fixed;
  const town = open ? place : undefined;
  const { t } = useTranslation('play');
  const paused = scenery.use() === 'pause';
  const reduced = motion.use() !== 'full' && motionReduced();
  const [gesture, setGesture] = useState('');
  const closed = shades.use() === 'down' && !!immersive && !town;
  const stop = resting || paused || reduced;
  const idle = !stop && pose === 'sit' && !!traveller;
  useEffect(() => {
    if (!idle) return;
    const id = setInterval(() => {
      if (!document.hidden) setGesture((current) => current || 'blink');
    }, 4700);
    return () => clearInterval(id);
  }, [idle]);
  useEffect(() => {
    if (!gesture) return;
    const id = setTimeout(() => setGesture(''), gesture === 'blink' ? 115 : 1100);
    return () => clearTimeout(id);
  }, [gesture]);
  const face = idle && gesture ? gesture : pose;
  const portrait = traveller ? layer(traveller.prefix + face) : avatar;
  return (
    <section className={immersive ? 'play-scene at-table' : 'play-scene at-side'} data-room={town ? 'town' : room}>
      <div className="scene-openings" aria-hidden="true">
        <div className="scene-window">
          {town ? <picture>
            {immersive && <source media="(orientation: landscape)" srcSet={town.wide} />}
            <img alt="" className="scene-town" src={town.picture} />
          </picture> : <>
            <WindowView room={room} stopped={stop || closed} onLook={look} />
            <div className="scene-shade" data-closed={closed}
              style={room === 'train' && closed ? { backgroundImage: 'url("' + layer('curtain') + '")' } : undefined} />
          </>}
        </div>
        {!town && (immersive || room === 'train') && <img alt="" className="scene-frame" src={layer(frames[room])} />}
      </div>
      <div className="scene-desk" style={{ backgroundImage: `url("${layer('walnut')}")` }} aria-hidden="true">
        {immersive && (
          <>
            <img alt="" className="table-drink" src={layer(room === 'sea' || town ? 'juice' : 'cacao')} />
            <img alt="" className="table-map" src={layer(room === 'sea' && !town ? 'compass' : 'passport')} />
          </>
        )}
      </div>
      {rooky ? (
        <div className="seat seat-rook" role="img" aria-label={name}>
          {stop ? <img alt="" src={avatar} /> : <CursorRook />}
        </div>
      ) : traveller ? (
        <button
          type="button"
          className="seat"
          disabled={!idle}
          aria-label={t('view.greet', { name })}
          onClick={() => setGesture(traveller.id === 'lucia' ? 'laugh' : 'grin')}
        >
          <img alt="" src={portrait} draggable={false} />
        </button>
      ) : (
        <div className="seat figure">
          <Guest picture={portrait} name={name} mood={pose} />
        </div>
      )}
      {!immersive && <WindowControls room={fixed} place={place} trainAvailable={trainAvailable} />}
    </section>
  );
  function look() {
    if (idle) setGesture('glance');
  }
}

export function WindowControls({ immersive = false, room, place, trainAvailable }: RoomProps) {
  const visit = useContext(TableContext);
  return <RoomControls immersive={immersive} room={room ?? visit.room} place={place ?? visit.place} trainAvailable={trainAvailable ?? visit.trainAvailable} />;
}

function RoomControls({ immersive, room: fixed, place, trainAvailable }: RoomProps) {
  const { t } = useTranslation('play');
  const room = useRoom(fixed, trainAvailable);
  const town = outside.use() === 'on' && !fixed && !!place;
  const paused = scenery.use() === 'pause';
  const reduced = motion.use() !== 'full' && motionReduced();
  const closed = shades.use() === 'down';
  // Beside the rival in the side panel there is room for one word.
  const name = (place: Room) => t(immersive ? `view.${place}` : `view.short.${place}`);
  return (
    <div className="window-controls">
      <select
        aria-label={t('view.scenery')}
        value={town ? 'town' : room}
        disabled={!!fixed}
        onChange={(e) => {
          const next = e.target.value as Room | 'town';
          outside.set(next === 'town' ? 'on' : 'off');
          if (next !== 'town') cabin.set(next);
        }}
      >
        {place && !fixed && <option value="town">{place.name}</option>}
        <option value="sea">{name('sea')}</option>
        <option value="air">{name('air')}</option>
        {(trainAvailable || fixed === 'train') && <option value="train">{name('train')}</option>}
      </select>
      <div>
        {immersive && !town && (
          <button
            type="button"
            aria-label={t('view.shade')}
            title={t('view.shade')}
            aria-pressed={closed}
            onClick={() => shades.set(closed ? 'up' : 'down')}
          >
            <Glyph name="shade" size={20} />
          </button>
        )}
        {!reduced && !town && (
          <button
            type="button"
            aria-label={t(paused ? 'view.resume' : 'view.pause')}
            title={t(paused ? 'view.resume' : 'view.pause')}
            onClick={() => scenery.set(paused ? 'play' : 'pause')}
          >
            <Glyph name={paused ? 'play' : 'pause'} size={20} />
          </button>
        )}
      </div>
    </div>
  );
}
