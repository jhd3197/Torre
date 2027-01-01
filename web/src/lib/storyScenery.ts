// The Story map's geometry. Each chapter is a land: its steps wind left to right, then right to left, row by
// row, and the boss waits in a clearing of its own under the last row. Everything is computed from the number
// of steps and the map's width, so the road and the scenery line up without measuring the DOM; picks are
// seeded by the chapter, so a land looks the same on every visit.
import type { StoryBiome } from './art';

export type Side = 'left' | 'right';
export type Point = [number, number];

export interface PathLayout {
  cols: number; width: number; height: number;
  /** Where each step's stone lies, in path order. The last one is the boss. */
  points: Point[];
  /** Row of each step (rows alternate direction). The boss has the row after them. */
  rows: number[];
  rowHeight: number;
  /** The margin left and right of the columns, where the road turns. */
  gutter: number;
  /** How much larger than the 860px design everything is drawn (stones, figures, scenery); 1 on narrow maps. */
  scale: number;
  /** Every second land starts on the right. */
  mirrored: boolean;
}

export const ROW_HEIGHT = 238;
const TOP = 112;
// Room for the last step's button and, under it, for what the boss says at the gate.
const FINALE = 396;
const FOOT = 150;
// A gentle wave across each row, by visual column, so rows do not look ruled.
const WAVE = [0, 16, 2, 20, 8];

/** Maps wider than the 860px design grow everything with them, up to this much. */
const MAX_SCALE = 1.3;
/** A title longer than this takes two lines, or all the room up to its neighbour. */
const LONG_NAME = 14;
export const scaleFor = (width: number) => Math.min(MAX_SCALE, Math.max(1, width / 860));

/** A small deterministic hash: the same string always gives the same 0..1 number. */
export function seeded(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10007) / 10007;
}

export const pick = <T,>(items: T[], r: number): T => items[Math.min(items.length - 1, Math.floor(r * items.length))];

export const columnsFor = (width: number) => (width >= 760 ? 4 : width >= 540 ? 3 : 2);

/** `open` is the next step: a button stands under its name, and the row below makes room for it. */
export function pathLayout(count: number, width: number, mirrored = false, open = -1): PathLayout {
  const cols = columnsFor(width);
  const scale = scaleFor(width);
  // Wide enough for a landmark to stand beside the road without touching a step.
  const gutter = width >= 540 ? Math.round(Math.max(74, width * 0.13)) : 34;
  const rowHeight = Math.round(ROW_HEIGHT * scale);
  // Two lines of name, the time and the button do not grow with the map.
  const room = Math.max(0, Math.round(126 * scale + 143) - rowHeight);
  const top = Math.round(TOP * scale);
  const colWidth = (width - 2 * gutter) / cols;
  const across = (x: number) => (mirrored ? width - x : x);
  const points: Point[] = [];
  const rows: number[] = [];
  const steps = Math.max(0, count - 1);
  const start = (row: number) => top + row * rowHeight + (open >= 0 && row > Math.floor(open / cols) ? room : 0);
  for (let i = 0; i < steps; i++) {
    const row = Math.floor(i / cols);
    const step = i % cols;
    const col = row % 2 === 0 ? step : cols - 1 - step;
    points.push([across(gutter + (col + 0.5) * colWidth), start(row) + WAVE[col % WAVE.length] * scale]);
    rows.push(row);
  }
  const rowCount = Math.ceil(steps / cols);
  const last = start(Math.max(0, rowCount - 1));
  if (count) {
    points.push([width / 2, steps ? last + FINALE * scale : top + 60 * scale]);
    rows.push(rowCount);
  }
  const end = points.length ? points[points.length - 1][1] : top;
  return { cols, width, height: Math.round(end + FOOT * scale), points, rows, rowHeight, gutter, scale, mirrored };
}

/** The side a row's road comes from. The hero stands there, in front of the current step. */
export const arrivesFrom = (layout: PathLayout, i: number): Side =>
  ((layout.rows[i] % 2 === 0) !== layout.mirrored ? 'left' : 'right');

/** The road through the steps: S-bends along a row, a wide loop through the gutter at each turn, and
 *  straight down into the boss's clearing. */
export function trailPath(layout: PathLayout, from = 0, to = layout.points.length - 1): string {
  const { points, rows, gutter } = layout;
  let d = '';
  for (let i = from; i <= to; i++) {
    const [x, y] = points[i];
    if (i === from) { d += `M${x},${y}`; continue; }
    const [px, py] = points[i - 1];
    if (rows[i] === rows[i - 1]) {
      const half = (x - px) / 2;
      d += ` C${px + half},${py} ${x - half},${y} ${x},${y}`;
    } else if (i === points.length - 1) {
      const half = (y - py) / 2;
      d += ` C${px},${py + half} ${x},${y - half} ${x},${y}`;
    } else {
      const out = (arrivesFrom(layout, i) === 'left' ? -1 : 1) * gutter * 0.95;
      const lift = (y - py) * 0.12;
      d += ` C${px + out},${py + lift} ${x + out},${y - lift} ${x},${y}`;
    }
  }
  return d;
}

/** Where the hero stands at a step: on the road that leads to it, just before its stone. On a phone they stand
 *  closer, in front of the stone, so that the edge of the screen does not cut them. */
export function heroSpot(layout: PathLayout, at: number): Point {
  const [x, y] = layout.points[at];
  const boss = at === layout.points.length - 1;
  const away = layout.width < 540 ? (boss ? 104 : 66) : (boss ? 142 : 84) * layout.scale;
  return [x + (arrivesFrom(layout, at) === 'left' ? -away : away), y + 20 * layout.scale];
}

/** The way the hero walks from one step to another. */
export function heroWalk(layout: PathLayout, from: number, to: number): string {
  const points = layout.points.map((point, i): Point => (i === from || i === to ? heroSpot(layout, i) : point));
  return trailPath({ ...layout, points }, from, to);
}

/** The piece of road that comes over the hill to the first step. */
export function entryPath(layout: PathLayout, height: number): string {
  const [x, y] = layout.points[0] ?? [layout.width / 2, 0];
  // The paving stones finish just left of the tower in both camera framings.
  const offset = Math.round(layout.width * (layout.width < 540 ? 0.274 : 0.225));
  const entrance = layout.mirrored ? layout.width - offset : offset;
  return `M${entrance},${-height} C${entrance},${-height * 0.3} ${x},${y - 70 * layout.scale} ${x},${y}`;
}

/** The ground is not one flat field: every other row lies on a meadow of its own, with a wavy edge. */
export function meadows(layout: PathLayout): string[] {
  const { points, width: w, height, rowHeight, cols, scale } = layout;
  const out: string[] = [];
  for (let row = 1; row * cols < points.length - 1; row += 2) {
    const top = points[row * cols][1] - rowHeight * 0.6;
    const low = Math.min(top + rowHeight * 1.04, height);
    const lift = (row % 4 === 1 ? 26 : -26) * scale;
    out.push(`M0,${top + lift} C${w * 0.3},${top - lift} ${w * 0.62},${top + lift * 1.6} ${w},${top - lift * 0.4}`
      + ` V${low - lift * 0.4} C${w * 0.7},${low + lift} ${w * 0.34},${low - lift * 1.4} 0,${low + lift * 0.5} Z`);
  }
  return out;
}

export interface Decor {
  kind: 'tuft' | 'tree' | 'landmark' | 'edge';
  src: string;
  /** Where it stands (bottom centre); an edge scene uses `side` instead. */
  x: number; y: number;
  side: Side;
  flip: boolean;
}

/** Something small beside the road here and there, one thing in each free gutter, and the boss's clearing:
 *  a scene on one side, a landmark on the other. `names` are the steps' titles: beside a long one there is
 *  no room for anything. */
export function chapterScenery(chapterId: string, biome: StoryBiome, layout: PathLayout, names: string[] = []): Decor[] {
  const { points, rows, width, height, gutter, rowHeight, scale, cols, mirrored } = layout;
  const r = (salt: string) => seeded(`${chapterId}:${salt}`);
  const out: Decor[] = [];
  const turns = Math.max(0, Math.ceil((points.length - 1) / cols) - 1);
  // Between two neighbours on a row, below the road. The last row has the boss's square under it.
  const long = (i: number) => (names[i]?.length ?? 0) > LONG_NAME;
  for (let i = 1; i < points.length - 1; i++) {
    if (rows[i] !== rows[i - 1] || rows[i] === rows[points.length - 1] - 1 || long(i) || long(i - 1) || r(`tuft${i}`) < 0.4) continue;
    out.push({
      kind: 'tuft', src: pick(biome.tufts, r(`tuftsrc${i}`)), x: (points[i - 1][0] + points[i][0]) / 2,
      y: (points[i - 1][1] + points[i][1]) / 2 + 112 * scale, side: 'left', flip: r(`tuftflip${i}`) < 0.5,
    });
  }
  if (width >= 540) {
    for (let row = 0; row < turns; row++) {
      // Each turn uses one side, so the other side of that band is free.
      const side: Side = (row % 2 === 0) !== mirrored ? 'left' : 'right';
      const landmark = row === 0 ? biome.landmarks[1] : undefined;
      out.push({
        kind: landmark ? 'landmark' : 'tree', src: landmark ?? pick(biome.trees, r(`tree${row}`)),
        x: side === 'left' ? gutter * 0.56 : width - gutter * 0.56, y: points[row * cols][1] + rowHeight * 0.8, side, flip: side === 'right',
      });
    }
  }
  if (points.length && biome.edges.length) {
    const side: Side = mirrored ? 'right' : 'left';
    out.push({ kind: 'edge', src: biome.edges[biome.edges.length - 1], x: 0, y: height, side, flip: side === 'right' });
    if (width >= 540) {
      out.push({
        kind: 'landmark', src: biome.landmarks[0], x: side === 'left' ? width * 0.83 : width * 0.17,
        y: height - 62 * scale, side: side === 'left' ? 'right' : 'left', flip: side === 'left',
      });
    }
  }
  return out;
}

/** What the hills on a land's horizon look like. Drawn 1200 wide and 160 high, and stretched to the map. */
export const RIDGES: Record<string, { far: string; near: string }> = {
  basics: {
    far: 'M0 96C130 30 270 24 420 78S720 126 880 62 1110 30 1200 74V160H0Z',
    near: 'M0 120C190 74 360 116 560 122S920 82 1200 116V160H0Z',
  },
  checkmates: {
    far: `M0 118${Array.from({ length: 24 }, (_, i) => `L${i * 50 + 25} ${[34, 58, 22, 66, 44, 28, 62, 40][i % 8]}L${i * 50 + 50} ${[96, 108, 100, 112][i % 4]}`).join('')}V160H0Z`,
    near: 'M0 112C210 92 420 128 640 118S1000 96 1200 120V160H0Z',
  },
  openings: {
    far: 'M0 74C220 44 380 92 560 84S860 28 1010 46 1150 80 1200 70V160H0Z',
    near: 'M0 126C160 96 340 98 520 118S900 130 1200 96V160H0Z',
  },
  tactics: {
    far: 'M0 118H70L92 52C94 46 100 44 106 44H226C232 44 238 48 240 54L262 112H420L440 30C442 24 448 22 454 22H548C554 22 560 26 562 32L590 110H806L826 66C828 60 834 58 840 58H946C952 58 958 60 960 66L980 116H1200V160H0Z',
    near: 'M0 122C220 108 420 130 660 124S1020 108 1200 126V160H0Z',
  },
  strategy: {
    far: 'M0 122C160 116 330 104 440 62 500 38 530 16 560 14H640C672 16 700 40 762 66 880 112 1040 116 1200 120V160H0Z',
    near: 'M0 112C240 128 460 98 700 116S1060 128 1200 108V160H0Z',
  },
  endgames: {
    far: 'M0 124L92 62Q104 54 116 62L198 100 316 18Q330 8 344 18L452 92 552 48Q564 42 576 48L690 108 838 28Q852 20 866 28L982 96 1072 60Q1082 56 1092 60L1200 112V160H0Z',
    near: 'M0 118C200 98 420 126 640 120S1010 100 1200 122V160H0Z',
  },
  history: {
    far: 'M0 104C180 70 330 66 520 92S840 108 990 70 1150 66 1200 78V160H0Z',
    near: 'M0 116C230 126 430 96 660 112S1040 126 1200 104V160H0Z',
  },
};
