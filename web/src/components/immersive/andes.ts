// One continuous view through the carriage window. Distances are in window
// heights so a small phone and a panoramic monitor travel at the same pace.
type Context = CanvasRenderingContext2D;
export type Andes = Record<'cordillera' | 'crags' | 'terraces' | 'grove' | 'hedge' | 'wisps' | 'cumulus', HTMLImageElement>;

function sprite(c: Context, image: HTMLImageElement, x: number, y: number, w: number, h: number, mirror = false) {
  if (!mirror) return c.drawImage(image, x, y, w, h);
  c.save();
  c.translate(x + w, y);
  c.scale(-1, 1);
  c.drawImage(image, 0, 0, w, h);
  c.restore();
}

function strip(span: number, start: number, spacing: number, paint: (x: number, i: number) => void) {
  // Only draw visible terrain, plus a neighbour on each side for overlap.
  const first = Math.floor(-start / spacing) - 1;
  for (let i = first; start + i * spacing < span; i++) paint(start + i * spacing, i);
}

function sky(c: Context, span: number, t: number, images: Andes) {
  const blue = c.createLinearGradient(0, 0, 0, 0.68);
  blue.addColorStop(0, '#469ce1');
  blue.addColorStop(0.62, '#a8defc');
  blue.addColorStop(1, '#ffe3ac');
  c.fillStyle = blue;
  c.fillRect(0, 0, span, 1);
  const sun = span * (0.19 + 0.12 * Math.sin(t * 0.06));
  const height = 0.27 + 0.16 * Math.sin(t * 0.19);
  const light = c.createRadialGradient(sun, height, 0, sun, height, 0.86);
  light.addColorStop(0, '#fff9d9');
  light.addColorStop(0.1, '#ffe3a2c4');
  light.addColorStop(1, '#ffdaa100');
  c.fillStyle = light;
  c.fillRect(0, 0, span, 1);
  strip(span, -0.3 - t * 0.029, 1.82, (x, i) => {
    c.globalAlpha = 0.88;
    sprite(c, images.wisps, x, 0.1 + Math.sin(i * 4) * 0.05, 1.19, 0.19, !!(i % 2));
    sprite(c, images.cumulus, x + 0.83, 0.19 + Math.cos(i * 2) * 0.05, 0.69, 0.21);
  });
  c.globalAlpha = 1;
}

function valley(c: Context, span: number, t: number, images: Andes) {
  const centre = span / 2;
  const side = Math.min(1.32, span * 0.245);
  // Start with the snowy summit and the red-roofed village on opposite
  // sides of the player, including when the frame is cropped on mobile.
  const peak = centre - side - 2.76 - t * 0.089;
  strip(span, peak, 3.68, (x, i) => {
    const rise = 0.85 + 0.23 * Math.cos(i * 2.3);
    sprite(c, images.cordillera, x, 0.62 - rise * 0.67, 3.69, rise, i % 3 === 2);
  });
  const haze = c.createLinearGradient(0, 0.34, 0, 0.89);
  haze.addColorStop(0, '#fff3cd00');
  haze.addColorStop(0.48, '#568996');
  haze.addColorStop(1, '#59793b');
  c.fillStyle = haze;
  c.fillRect(0, 0.34, span, 0.66);
  strip(span, centre - side - 3.3 - t * 0.19, 4.52, (x, i) => {
    c.globalAlpha = 0.83;
    sprite(c, images.crags, x, 0.42 + 0.077 * Math.cos(i * 4), 2.88, 0.74, !!(i % 2));
  });
  c.globalAlpha = 1;
  strip(span, centre + side - 0.88 - t * 0.33, 2.98, (x, i) => {
    if (i % 2) {
      const rise = 0.63 + Math.sin(i * 1.7) * 0.06;
      sprite(c, images.crags, x - 0.21, 1.03 - rise, 3.68, rise, i % 3 === 1);
      return;
    }
    const rise = 1.05 + Math.sin(i * 4) * 0.17;
    sprite(c, images.terraces, x, 1.022 - rise, 3.71, rise, i % 3 === 1);
  });
  // Warm light moves across the valley between stretches of open track.
  c.fillStyle = '#fca04b';
  c.globalAlpha = 0.17 * (1 - Math.cos(t * 0.14));
  c.fillRect(0, 0, span, 1);
  c.globalAlpha = 1;
  // Near vegetation races past while the village is still in view.
  strip(span, -t * 0.91, 2.33, (x, i) => {
    sprite(c, images.hedge, x, 0.4, 2.34, 0.66, !!(i % 2));
  });
  strip(span, -0.59 - t * 1.48, 6.17, (x, i) => {
    const height = 0.56 + 0.12 * Math.sin(i * 7);
    sprite(c, images.grove, x, 1.01 - height, height * 3, height, !!(i % 2));
  });
}

// The portal travels across the glass instead of dissolving the landscape.
// Only the window darkens; the chess squares keep their normal contrast.
function tunnel(c: Context, span: number, phase: number) {
  const rate = Math.max(6, span * 1.5);
  const left = span - (phase - 11) * rate;
  const right = left + 3.68 * rate;
  if (left >= span || right <= 0) return;
  c.save();
  c.beginPath();
  c.rect(left, 0, right - left, 1);
  c.clip();
  const dark = c.createLinearGradient(0, 0, 0, 1);
  dark.addColorStop(0, '#130f19');
  dark.addColorStop(0.4, '#3d302e');
  dark.addColorStop(1, '#0a101a');
  c.fillStyle = dark;
  c.fillRect(0, 0, span, 1);
  for (let row = 1; row < 8; row++) {
    const y = row / 8;
    c.fillStyle = '#130d1859';
    c.fillRect(0, y, span, 0.012);
    strip(span, left + (row % 2) * 0.245, 0.49, x => c.fillRect(x, y, 0.012, 0.125));
  }
  strip(span, left, 2.45, x => {
    c.fillStyle = '#0c0e16';
    c.fillRect(x, 0, 0.14, 1);
    c.fillRect(x - 0.03, 0, 0.2, 0.12);
    c.fillRect(x - 0.03, 0.82, 0.2, 0.18);
    c.fillStyle = '#695044';
    c.fillRect(x + 0.14, 0, 0.018, 1);
    const lamp = x + 1.28;
    const glow = c.createRadialGradient(lamp, 0.36, 0, lamp, 0.36, 0.83);
    glow.addColorStop(0, '#fff1b9');
    glow.addColorStop(0.1, '#f8b759c0');
    glow.addColorStop(0.45, '#ef853a4f');
    glow.addColorStop(1, '#f1812d00');
    c.fillStyle = glow;
    c.fillRect(lamp - 0.83, 0, 1.66, 1);
    c.fillStyle = '#271515';
    c.fillRect(lamp - 0.117, 0.29, 0.234, 0.125);
    c.fillStyle = '#ffefb6';
    c.fillRect(lamp - 0.105, 0.312, 0.21, 0.082);
    c.fillStyle = '#9c5c2d';
    c.fillRect(lamp - 0.065, 0.304, 0.008, 0.09);
    c.fillRect(lamp + 0.065, 0.304, 0.008, 0.09);
  });
  c.restore();
}

export function andes(c: Context, w: number, h: number, t: number, images: Andes) {
  const span = w / h;
  const phase = t % 52;
  const inside = phase > 11.34 && phase < 15.01;
  c.save();
  c.scale(h, h);
  if (phase < 11.68 || phase > 14.67) {
    sky(c, span, t, images);
    valley(c, span, t, images);
  }
  tunnel(c, span, phase);
  c.restore();
  return inside;
}
