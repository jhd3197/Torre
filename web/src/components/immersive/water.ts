// A side view from the promenade. The horizon can rise and fall without
// rebuilding the wave textures. Distance from the horizon controls parallax.
const span = 1600;
const depth = 168;
const tau = Math.PI * 2;

interface Band {
  tile: HTMLCanvasElement;
  top: number;
  speed: number;
  bob?: number;
}

function texture(width: number, height: number) {
  const tile = document.createElement('canvas');
  tile.width = width;
  tile.height = height;
  const context = tile.getContext('2d');
  if (!context) throw new Error('Canvas unavailable for wave texture');
  return context;
}

function wash(c: CanvasRenderingContext2D, height: number, colors: [number, string][]) {
  const g = c.createLinearGradient(0, 0, 0, height);
  colors.forEach(([at, color]) => g.addColorStop(at, color));
  c.fillStyle = g;
  c.fillRect(0, 0, c.canvas.width, height);
}

// Tapered rolls with a shaded face, a rounded lip and a broken edge of light.
function wave() {
  const c = texture(200, 30);
  const color = c.createLinearGradient(0, 2, 0, 29);
  color.addColorStop(0, '#defefa');
  color.addColorStop(0.23, '#72f5ef88');
  color.addColorStop(0.46, '#057d976b');
  color.addColorStop(0.66, '#024d7764');
  color.addColorStop(1, '#097c9200');
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(0, 16);
  c.bezierCurveTo(45, 15, 59, 1, 109, 4);
  c.bezierCurveTo(132, 4, 145, 11, 200, 12);
  c.bezierCurveTo(133, 14, 120, 42, 0, 16);
  c.fill();
  c.fillStyle = '#d6fffcbe';
  c.beginPath();
  c.moveTo(42, 10);
  c.quadraticCurveTo(103, -5, 140, 8);
  c.quadraticCurveTo(109, 2, 42, 10);
  c.fill();
  return c.canvas;
}

function waveBand(random: () => number, roll: HTMLCanvasElement, from: number, to: number,
  count: number, speed: number): Band {
  const top = Math.floor(from * depth);
  const height = Math.ceil(to * depth) - top;
  const c = texture(span, height);
  for (let i = 0; i < count; i++) {
    const y = random() * height;
    const z = (y + top) / depth;
    const width = (19 + 152 * z) * (0.16 + random() ** 2);
    const thick = (1.9 + 13 * z ** 1.4) * (0.32 + random());
    const x = random() * span;
    // Crossfade adjacent depths and wrap every crest across the tile seam.
    const fadeIn = from === 0 ? 1 : Math.min(1, (y / height) * 4);
    const fadeOut = to === 1 ? 1 : Math.min(1, (1 - y / height) * 4);
    c.globalAlpha = (0.21 + random() * 0.68) * fadeIn * fadeOut;
    c.drawImage(roll, x, y - thick / 2, width, thick);
    if (x + width > span) c.drawImage(roll, x - span, y - thick / 2, width, thick);
  }
  return { tile: c.canvas, top, speed };
}

function wake(random: () => number): Band {
  const c = texture(span, 45);
  const edge = (x: number) => {
    const t = (tau * x) / span;
    return 22 + 6 * Math.sin(t * 3) + 4 * Math.sin(t * 7 + 1) + 2 * Math.cos(t * 19);
  };
  // A pale, turbulent band under a thin, irregular fringe of bubbles.
  c.beginPath();
  c.moveTo(0, 45);
  for (let x = 0; x <= span; x += 4) c.lineTo(x, edge(x) + random() * 3);
  c.lineTo(span, 45);
  c.fillStyle = '#c8fff986';
  c.fill();
  for (let i = 0; i < 720; i++) {
    const x = random() * span;
    const y = edge(x) + (random() - random()) * 19;
    const width = 1 + random() ** 3 * 28;
    const radius = 0.5 + random() * 1.65;
    c.fillStyle = y > edge(x) + 6 && random() < 0.55 ? '#118aa45a' : '#f4ffffca';
    c.beginPath();
    c.ellipse(x, y, width, radius, 0, 0, tau);
    if (x < width || x > span - width) {
      c.moveTo(x + (x < width ? span : -span) + width, y);
      c.ellipse(x + (x < width ? span : -span), y, width, radius, 0, 0, tau);
    }
    c.fill();
  }
  return { tile: c.canvas, top: depth - 43, speed: 200, bob: 1.9 };
}

function reflection() {
  const c = texture(160, 32);
  c.scale(80, 16);
  const g = c.createRadialGradient(1, 1, 0, 1, 1, 1);
  g.addColorStop(0, '#ffffec');
  g.addColorStop(0.39, '#fff8c8ed');
  g.addColorStop(0.55, '#ffe5a48c');
  g.addColorStop(1, '#ffe2a100');
  c.fillStyle = g;
  c.fillRect(0, 0, 2, 2);
  return c.canvas;
}

export function createWater() {
  let seed = 368;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const base = texture(4, depth);
  wash(base, depth, [
    [0, '#326b9a'],
    [0.06, '#197bad'],
    [0.2, '#0e9ac1'],
    [0.49, '#14b8c6'],
    [0.74, '#24c8c4'],
    [1, '#68e3d6'],
  ]);
  const roll = wave();
  const layers = [
    waveBand(random, roll, 0, 0.21, 415, 5),
    waveBand(random, roll, 0.1, 0.45, 260, 20),
    waveBand(random, roll, 0.29, 0.73, 163, 51),
    waveBand(random, roll, 0.53, 1, 110, 98),
    wake(random),
  ];
  const shine = reflection();
  const flecks = Array.from({ length: 96 }, () => {
    const z = random() ** 1.45;
    return {
      x: (random() - random()) * (109 + z * 173),
      z,
      length: (6 + random() * 40) * (0.5 + z),
      phase: random() * tau,
      rate: 1.5 + random() * 2.3,
    };
  });

  return function paintSea(ctx: CanvasRenderingContext2D, w: number, h: number, horizon: number, time: number) {
    if (w <= 0 || h <= horizon) return;
    // Keep the ripples legible on narrow screens by cropping the texture.
    const scale = Math.max(w / span, Math.min(1, h / 340));
    const width = w / scale;
    ctx.save();
    ctx.translate(0, horizon);
    ctx.scale(scale, (h - horizon) / depth);
    ctx.beginPath();
    ctx.rect(0, 0, width, depth);
    ctx.clip();
    ctx.drawImage(base.canvas, 0, 0, width, depth);
    for (const { tile, top, speed, bob = 0 } of layers) {
      const offset = (((time * speed) % span) + span) % span;
      const y = top + Math.sin(time * 1.7) * bob;
      ctx.drawImage(tile, -offset, y);
      if (span - offset < width) ctx.drawImage(tile, span - offset, y);
    }
    // The reflection stays under the sun as the individual wavelets pass.
    const sun = width * 0.72;
    ctx.globalAlpha = 0.17;
    ctx.drawImage(shine, sun - 180, -depth * 0.98, 360, depth * 2.4);
    for (const { x, z, length, phase, rate } of flecks) {
      const t = time * rate + phase;
      const shimmer = 0.5 + 0.5 * Math.sin(t);
      const size = length * (0.35 + shimmer);
      const left = sun + x + Math.cos(t) * (3 + z * 12) - size / 2;
      const y = z * depth + Math.sin(t * 0.6) * 1.5;
      ctx.globalAlpha = shimmer * shimmer;
      ctx.drawImage(shine, left, y - 1, size, 2.8 + z * 4);
    }
    ctx.restore();
  };
}
