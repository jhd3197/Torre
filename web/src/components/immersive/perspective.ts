import type { Lens } from './models';
import type { BoardProjection } from '../../hooks/usePieceDrag';

// Shared by the plane, the solid pieces and input. The near rank spans the
// layout width. Project rank centres before applying the inverse for a pick.
function camera(degrees: number, distance = 34, pieceDegrees = degrees) {
  const pitch = (degrees * Math.PI) / 180;
  const c = Math.cos(pitch),
    s = Math.sin(pitch);
  const near = distance - 4 * c,
    far = distance + 4 * c;
  const depth = (distance * s) / far;
  // A steeper board gives thumbs more room. Keep the figures in three-quarter
  // view around their own contact points so crowns and crosses stay legible.
  const profile = (pieceDegrees * Math.PI) / 180;
  const lens: Lens = {
    c: Math.cos(profile),
    s: Math.sin(profile),
    footprint: Math.sin(profile) / s,
    distance,
    depth,
    ratio: near / far,
    vertical: Math.sin(profile) / near,
    rise: (0.25 * Math.cos(profile)) / depth + Math.sin(profile) / distance,
  };

  const unproject: BoardProjection = (x, y) => {
    const scale = lens.ratio + (1 - lens.ratio) * y;
    return { x: 0.5 + (x - 0.5) / scale, y: y / scale };
  };

  return { lens, unproject };
}

export const tableCamera = camera(48);
export const phoneCamera = camera(70, 56, 44);

export function mountPlane(surface: HTMLElement, lens: Lens) {
  const k = 1 / lens.ratio - 1;
  function fit() {
    const { width, height } = surface.getBoundingClientRect();
    if (!width || !height) return;
    surface.style.setProperty(
      '--table-plane',
      `matrix3d(1,0,0,0, 0,${height / width},0,${-k / width}, 0,0,1,0, 0,0,0,${1 + k})`,
    );
  }
  fit();
  const size = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
  size?.observe(surface);
  let closed = false;
  let stop: (() => void) | undefined;
  if (typeof WebGLRenderingContext !== 'undefined') {
    void import('./models')
      .then(({ mountModels }) => {
        if (!closed) stop = mountModels(surface, lens)?.dispose;
      })
      .catch(() => surface.classList.remove('solid'));
  }
  return () => {
    closed = true;
    size?.disconnect();
    stop?.();
    surface.style.removeProperty('--table-plane');
  };
}
