import { describe, expect, it } from 'vitest';
import { STORY_BIOMES } from './art';
import { arrivesFrom, chapterScenery, columnsFor, heroSpot, heroWalk, meadows, pathLayout, scaleFor, trailPath } from './storyScenery';

describe('pathLayout', () => {
  it('winds left to right, then back, row by row, and keeps a row of its own for the boss', () => {
    const { points, rows, cols, width } = pathLayout(10, 900);
    expect(cols).toBe(4);
    expect(rows).toEqual([0, 0, 0, 0, 1, 1, 1, 1, 2, 3]);
    // Row 0 runs rightward, row 1 leftward, and each row turns where the last one ended.
    expect(points[1][0]).toBeGreaterThan(points[0][0]);
    expect(points[5][0]).toBeLessThan(points[4][0]);
    expect(points[4][0]).toBeCloseTo(points[3][0]);
    expect(points[4][1]).toBeGreaterThan(points[3][1]);
    expect(points[9][0]).toBe(width / 2);
  });

  it('starts every second land on the right', () => {
    const plain = pathLayout(10, 900);
    const other = pathLayout(10, 900, true);
    expect(other.points.map(([x]) => 900 - x)).toEqual(plain.points.map(([x]) => x));
    expect([arrivesFrom(plain, 0), arrivesFrom(other, 0)]).toEqual(['left', 'right']);
  });

  it('uses fewer columns on narrow maps', () => {
    expect([columnsFor(900), columnsFor(600), columnsFor(400)]).toEqual([4, 3, 2]);
  });

  it('grows rows and gutters on wide maps, up to a limit', () => {
    expect([scaleFor(700), scaleFor(860), scaleFor(1032), scaleFor(3000)]).toEqual([1, 1, 1.2, 1.3]);
    const narrow = pathLayout(8, 860);
    const wide = pathLayout(8, 1204);
    expect(wide.rowHeight).toBeGreaterThan(narrow.rowHeight);
    expect(wide.gutter).toBeGreaterThan(narrow.gutter);
    expect(wide.height).toBeGreaterThan(narrow.height);
  });

  it('makes room under the next step, where the button stands', () => {
    const lower = (width: number, open: number) => {
      const plain = pathLayout(8, width), layout = pathLayout(8, width, false, open);
      return layout.points.map(([, y], i) => y - plain.points[i][1] > 0);
    };
    // Two in a row on a phone: everything from the third row on moves down for the fourth step.
    expect(lower(390, 3)).toEqual([false, false, false, false, true, true, true, true]);
    // The boss has room anyway, and so has a wide map.
    expect(lower(390, 7)).not.toContain(true);
    expect(lower(1204, 3)).not.toContain(true);
  });

  it('draws one piece of road per step', () => {
    const layout = pathLayout(6, 900);
    expect(trailPath(layout).match(/C/g)).toHaveLength(5);
    expect(trailPath(layout, 2, 4).match(/C/g)).toHaveLength(2);
  });
});

describe('the hero', () => {
  it('stands on the side the road comes from, and walks from one such place to the next', () => {
    const layout = pathLayout(10, 900);
    expect(heroSpot(layout, 1)[0]).toBeLessThan(layout.points[1][0]);
    expect(heroSpot(layout, 5)[0]).toBeGreaterThan(layout.points[5][0]);
    const walk = heroWalk(layout, 1, 3);
    expect(walk.startsWith(`M${heroSpot(layout, 1).join(',')}`)).toBe(true);
    expect(walk.endsWith(heroSpot(layout, 3).join(','))).toBe(true);
  });

  it('is never cut by the edge of a phone', () => {
    for (const width of [320, 375, 390, 430]) {
      const layout = pathLayout(12, width);
      layout.points.forEach((_, i) => {
        const [x] = heroSpot(layout, i);
        expect(x).toBeGreaterThan(25);
        expect(x).toBeLessThan(width - 25);
      });
    }
  });
});

describe('chapterScenery', () => {
  const layout = pathLayout(14, 900);

  it('is the same on every call', () => {
    expect(chapterScenery('first-moves', STORY_BIOMES.basics, layout)).toEqual(chapterScenery('first-moves', STORY_BIOMES.basics, layout));
  });

  it('keeps gutter scenery on the side the road does not turn through', () => {
    const gutters = chapterScenery('the-last-twenty-moves', STORY_BIOMES.endgames, layout).filter(d => (d.kind === 'tree' || d.kind === 'landmark') && d.y < layout.points[13][1]);
    // Row 0 turns on the right, so the band below it is free on the left; then they alternate.
    expect(gutters.map(d => d.side)).toEqual(['left', 'right', 'left']);
    expect(gutters[0].kind).toBe('landmark');
  });

  it('puts a scene on one side of the boss and a landmark on the other, and swaps them in a mirrored land', () => {
    const sides = (mirrored: boolean) => {
      const map = pathLayout(14, 900, mirrored);
      const all = chapterScenery('opening-ideas', STORY_BIOMES.openings, map);
      const edges = all.filter(d => d.kind === 'edge');
      expect(edges).toHaveLength(1);
      expect(edges[0].flip).toBe(edges[0].side === 'right');
      return [edges[0].side, all[all.length - 1].side];
    };
    expect(sides(false)).toEqual(['left', 'right']);
    expect(sides(true)).toEqual(['right', 'left']);
  });

  it('puts nothing beside a long name', () => {
    const tufts = (names: string[]) => chapterScenery('first-moves', STORY_BIOMES.basics, layout, names).filter(d => d.kind === 'tuft');
    expect(tufts([]).length).toBeGreaterThan(0);
    expect(tufts(Array(14).fill('A name that needs two lines'))).toHaveLength(0);
  });
});

it('lays every other row on a meadow of its own', () => {
  expect(meadows(pathLayout(14, 900))).toHaveLength(2);
  expect(meadows(pathLayout(4, 900))).toHaveLength(0);
});
