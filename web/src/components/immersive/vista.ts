import { createWater } from './water';
import { andes, type Andes } from './andes';
import type { Room } from './views';

type Water = ReturnType<typeof createWater>;
type Sea = Record<'isle' | 'beacon' | 'sail' | 'trawler' | 'wisps' | 'cumulus', HTMLImageElement>;
type Air = Record<'stratus' | 'wing' | 'mist' | 'cumulus', HTMLImageElement>;

// The camera moves along an unbounded strip. Layers wrap outside the viewport.
const wrap = (x: number, n: number) => ((x % n) + n) % n;
const where = (start: number, t: number, speed: number, margin: number) =>
  wrap(start + margin - t * speed, 1 + 2 * margin) - margin;

function ocean(c: CanvasRenderingContext2D, w: number, h: number, t: number, sprites: Sea, water: Water) {
  const y = Math.round(h * (0.504 + 0.011 * Math.sin(t * 0.85)));
  const sky = c.createLinearGradient(0, 0, 0, y);
  sky.addColorStop(0, '#308ada');
  sky.addColorStop(0.52, '#79cefb');
  sky.addColorStop(1, '#ffe3b4');
  c.fillStyle = sky;
  c.fillRect(0, 0, w, y);
  const glow = c.createRadialGradient(w * 0.72, y * 0.55, 0, w * 0.72, y * 0.55, h * 0.83);
  glow.addColorStop(0, '#fffeda');
  glow.addColorStop(0.115, '#fff7cb');
  glow.addColorStop(0.13, '#fff5baa6');
  glow.addColorStop(1, '#ffdd9b00');
  c.fillStyle = glow;
  c.fillRect(0, 0, w, y);
  const narrow = w / h < 3.9;
  for (let i = 0; i < 7; i++) {
    const x = where(0.09 + i * 0.24, t, 0.005, 0.48) * w;
    const size = h * (i % 2 ? 0.94 : 1.53);
    c.globalAlpha = i % 2 ? 0.8 : 0.72;
    c.drawImage(
      i % 2 ? sprites.cumulus : sprites.wisps,
      x - size * 0.5,
      y * (0.24 + (i % 3) * 0.115),
      size,
      h * (i % 2 ? 0.29 : 0.2),
    );
  }
  c.globalAlpha = 1;
  water(c, w, h, y, t);
  // Fly the gulls in loose groups. The far wing leads the near one on each stroke.
  const flock = where(0.72, -t, 0.024, 0.18);
  for (let i = 0; i < 5; i++) {
    const x = (flock - i * 0.03) * w,
      high = h * (0.16 + (i % 3) * 0.04 + 0.025 * Math.sin(t * 0.96 + i));
    const s = h * (0.032 + i * 0.0018),
      a = Math.sin(t * 4 + i * 2) * 0.55 - 0.19;
    c.beginPath();
    c.moveTo(x - s, high + a * s);
    c.quadraticCurveTo(x - s * 0.45, high - s * 0.36, x, high);
    c.quadraticCurveTo(x + s * 0.45, high - s * 0.38, x + s, high + (a + 0.12) * s);
    c.strokeStyle = '#264567';
    c.lineWidth = Math.max(1, s * 0.2);
    c.stroke();
  }
  function floating(pic: keyof Sea, at: number, rate: number, width: number, base: number, bob = 0, alpha = 1) {
    const image = sprites[pic],
      dx = Math.min(width * h, (narrow ? 0.66 : 0.47) * w);
    const x = where(at, t, rate, (dx / w) * 0.51) * w - dx * 0.5;
    const dy = (dx * image.height) / image.width;
    const low = y + base * h + bob * Math.sin(t * 1.6 + at) * h;
    if (x + dx < 0 || x > w) return;
    c.save();
    c.globalAlpha = alpha;
    c.drawImage(image, x, low - dy, dx, dy);
    // Reflection strips shear across the ripples, fading with distance from the hull.
    const bands = narrow ? 5 : 10;
    const sy = (image.height * 0.72) / bands;
    for (let i = 0; i < bands; i++) {
      c.globalAlpha = alpha * 0.32 * (1 - i / bands);
      c.drawImage(
        image,
        0,
        image.height - (i + 1) * sy,
        image.width,
        sy,
        x + Math.sin(i * 3.7 + t * 3) * h * 0.013,
        low + (i * dy * 0.42) / bands,
        dx,
        (dy * 0.42) / bands + 0.75,
      );
    }
    c.globalAlpha = alpha * 0.57;
    c.fillStyle = '#e0fff7';
    c.beginPath();
    c.ellipse(x + dx * 0.5, low, dx * 0.49, Math.max(1, h * 0.004), 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }
  // Distant headlands move at a third of the nearest island's speed.
  for (let j = 0; j < 2; j++) {
    const x = where(0.62 + j * 0.8, t, 0.005, 0.42) * w;
    const span = Math.min(2.8 * h, w * 0.65);
    c.beginPath();
    c.moveTo(x - span * 0.5, y);
    for (let i = 0; i <= 80; i++) {
      const q = i / 80;
      const r =
        Math.sin(q * 3.14159) ** 0.74 *
        (0.06 + 0.017 * Math.sin(q * 23 + j) + 0.013 * Math.sin(q * 9) + 0.006 * Math.sin(q * 71));
      c.lineTo(x + (q - 0.5) * span, y - r * h);
    }
    c.fillStyle = '#6598ab99';
    c.fill();
  }
  floating('isle', 0.24, 0.012, 1.62, 0.026, 0, 0.94);
  floating('beacon', 1.015, 0.018, 1.31, 0.086);
  floating('trawler', 0.142, 0.035, 0.32, 0.19, 0.007);
  floating('sail', narrow ? 0.836 : 0.939, 0.036, 0.49, 0.292, 0.011);
}

function flight(c: CanvasRenderingContext2D, w: number, h: number, t: number, pics: Air) {
  const width = Math.max(w * 0.84, h * 3.52);
  const height = Math.max(width / 3, 1.2 * h);
  const scroll = wrap(t * h * 0.056 + width * 0.25, width * 2);
  for (let i = 0; i < 4; i++) {
    c.save();
    c.translate(i * width - scroll + (i % 2 ? width : 0), 0);
    if (i % 2) c.scale(-1, 1);
    c.drawImage(
      pics.stratus,
      0,
      -(height - h) * 0.63 + Math.sin(t * 0.23) * h * 0.06,
      width + 0.8,
      height,
    );
    c.restore();
  }
  for (let i = 0; i < 7; i++) {
    const size = h * (1.5 + (i % 3) * 0.61);
    const x = w * where(0.2 + i * 0.36, t, i % 2 ? 0.052 : 0.088, (size / w) * 0.51);
    c.globalAlpha = i % 2 ? 0.63 : 0.85;
    c.drawImage(
      i % 2 ? pics.mist : pics.cumulus,
      x - size * 0.5,
      h * (0.58 + (i % 3) * 0.14),
      size,
      size * 0.34,
    );
  }
  c.globalAlpha = 1;
  // Keep the wing anchored to the passenger's window.
  c.drawImage(pics.wing, w * 0.104, h * (0.345 + Math.sin(t * 2) * 0.005), w * 0.94, h * 1.15);
  c.globalAlpha = 0.36;
  c.drawImage(pics.mist, w * where(0.46, t, 0.165, 0.89) - h * 2, h * 0.5, h * 4, h * 0.8);
  c.globalAlpha = 1;
}

type Scene = { room: 'sea'; sprites: Sea } | { room: 'air'; sprites: Air } | { room: 'train'; sprites: Andes };

/** The host sets the speed (zero for still scenery). A room paints its first frame even when paused. */
export function mountVista(canvas: HTMLCanvasElement, stage: HTMLElement, layer: (name: string) => string) {
  const context = canvas.getContext('2d', { alpha: false });
  const images = new Map<string, HTMLImageElement>();
  const elapsed = { sea: 0, air: 0, train: 0 };
  let water: Water | undefined;
  let scene: Scene | undefined;
  let generation = 0;
  let disposed = false;
  let visible = true;
  let hasSize = false;
  let speed = 0;
  let fps = 30;
  let frame: number | undefined;
  let previous: number | undefined;

  async function sprite(name: string) {
    let image = images.get(name);
    if (!image) {
      image = new Image();
      image.src = layer(name);
      images.set(name, image);
    }
    try {
      await image.decode();
      return image;
    } catch (error) {
      if (images.get(name) === image) images.delete(name);
      throw error;
    }
  }

  async function load(room: Room): Promise<Scene> {
    if (room === 'train') {
      const [cordillera, crags, terraces, grove, hedge, wisps, cumulus] = await Promise.all(
        ['cordillera', 'crags', 'terraces', 'grove', 'hedge', 'wisps', 'cumulus'].map(sprite),
      );
      return { room, sprites: { cordillera, crags, terraces, grove, hedge, wisps, cumulus } };
    }
    if (room === 'sea') {
      const [isle, beacon, sail, trawler, wisps, cumulus] = await Promise.all(
        ['isle', 'beacon', 'sail', 'trawler', 'wisps', 'cumulus'].map(sprite),
      );
      return { room, sprites: { isle, beacon, sail, trawler, wisps, cumulus } };
    }
    const [stratus, wing, mist, cumulus] = await Promise.all(
      ['stratus', 'wing', 'mist', 'cumulus'].map(sprite),
    );
    return { room, sprites: { stratus, wing, mist, cumulus } };
  }

  function schedule() {
    if (frame === undefined && scene && hasSize && visible && !document.hidden && speed) {
      frame = requestAnimationFrame(tick);
    }
  }

  function sync() {
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = previous = undefined;
    schedule();
  }

  function failed(error: unknown) {
    scene = undefined;
    water = undefined;
    canvas.removeAttribute('data-tunnel');
    sync();
    stage.dispatchEvent(new CustomEvent('vista-error', { detail: error }));
  }

  function render() {
    if (!context || !scene || !hasSize) return;
    const { width, height } = canvas;
    try {
      if (scene.room === 'train') {
        const inside = andes(context, width, height, elapsed.train, scene.sprites);
        if (inside !== canvas.hasAttribute('data-tunnel')) {
          canvas.toggleAttribute('data-tunnel', inside);
          if (inside) stage.dispatchEvent(new Event('look-outside'));
        }
      } else if (scene.room === 'sea') {
        ocean(context, width, height, elapsed.sea, scene.sprites, (water ??= createWater()));
      } else {
        flight(context, width, height, elapsed.air, scene.sprites);
      }
    } catch (error) {
      failed(error);
    }
  }

  function resize() {
    if (disposed || !scene) return;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    hasSize = w > 0 && h > 0;
    if (hasSize) {
      const small = innerWidth <= 740 || innerHeight < 560;
      fps = small ? 22 : 30;
      const density = Math.min(devicePixelRatio, (small ? 930 : 2050) / w, (small ? 400 : 620) / h);
      const width = Math.ceil(w * density);
      const height = Math.ceil(h * density);
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      render();
    }
    sync();
  }

  function tick(now: number) {
    frame = undefined;
    if (!scene) return;
    const dt = now - (previous ??= now);
    if (dt >= 1000 / fps - 0.7) {
      const t = elapsed[scene.room];
      const next = t + Math.min(0.125, dt * 0.001) * speed;
      elapsed[scene.room] = next;
      previous = now;
      if (Math.floor((t + 9) / 17) !== Math.floor((next + 9) / 17)) {
        stage.dispatchEvent(new Event('look-outside'));
      }
      render();
    }
    schedule();
  }

  const sizeObserver = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(resize);
  sizeObserver?.observe(canvas);
  const visibility = typeof IntersectionObserver === 'undefined' ? undefined : new IntersectionObserver(entries => {
    visible = entries[entries.length - 1].isIntersecting;
    sync();
  });
  visibility?.observe(canvas);
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('resize', resize);

  return {
    async show(room: Room) {
      if (disposed) return;
      // A fast room switch or an unmount can overtake image decoding.
      const id = ++generation;
      if (scene?.room === room) return;
      scene = undefined;
      canvas.removeAttribute('data-tunnel');
      sync();
      try {
        if (!context) throw new Error('Canvas unavailable for scenery');
        const next = await load(room);
        if (id !== generation) return;
        scene = next;
        resize();
      } catch (error) {
        if (id === generation) failed(error);
      }
    },
    rate(value: number) {
      if (disposed || speed === value) return;
      speed = Number.isFinite(value) ? value : 0;
      sync();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      generation++;
      scene = undefined;
      canvas.removeAttribute('data-tunnel');
      water = undefined;
      sync();
      sizeObserver?.disconnect();
      visibility?.disconnect();
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('resize', resize);
      for (const image of images.values()) image.removeAttribute('src');
      images.clear();
    },
  };
}
