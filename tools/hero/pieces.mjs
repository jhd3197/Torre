// One square is 1000 profile units. Each vertex holds position, outward normal and gold inlay.
export function chessmen() {
  const { cos, sin, hypot, sign, PI } = Math;
  const tau = 2 * PI;
  let mesh;
  function vertex(x, y, z, nx, ny, nz, gold = 0) {
    const length = hypot(nx, ny, nz);
    return [x / 1000, y / 1000, z / 1000, nx / length, ny / length, nz / length, gold];
  }
  const quad = (a, b, c, d) => mesh.push(...a, ...b, ...c, ...a, ...c, ...d);

  // Sweep [radius, height, gold on following span] from the underside to the top.
  function turn(profile, count = 40, start = 0, arc = tau, x = 0, y = 0) {
    const normals = profile.slice(1).map(([r, z], i) => {
      const a = z - profile[i][1], b = profile[i][0] - r;
      return [a / hypot(a, b), b / hypot(a, b)];
    });
    function blend([a, b], [c, d] = [a, b]) {
      return a * c + b * d < .35 ? [a, b] : [a + c, b + d];
    }
    normals.forEach((n, i) => {
      const lo = profile[i][0] ? blend(n, normals[i - 1]) : [0, -1];
      const hi = profile[i + 1][0] ? blend(n, normals[i + 1]) : [0, 1];
      const point = ([r, z], [nr, nz], t) => vertex(x + r * cos(t), y + r * sin(t), z,
        nr * cos(t), nr * sin(t), nz, profile[i][2]);
      for (let j = 0; j < count; j++) {
        const t = start + j * arc / count, u = start + (j + 1) * arc / count;
        const a = point(profile[i], lo, t), b = point(profile[i], lo, u);
        const c = point(profile[i + 1], hi, u), d = point(profile[i + 1], hi, t);
        if (profile[i][0]) mesh.push(...a, ...b, ...c);
        if (profile[i + 1][0]) mesh.push(...a, ...c, ...d);
      }
    });
    if (arc === tau) return;
    // Close the two radial faces of each rook battlement.
    for (const side of [-1, 1]) {
      const t = start + (side + 1) * arc / 2;
      const cap = profile.map(([r, z]) => vertex(r * cos(t), r * sin(t), z, -side * sin(t), side * cos(t), 0));
      for (let i = 2; i < cap.length; i++) mesh.push(...cap[0], ...cap[i - 1], ...cap[i]);
    }
  }
  function sphere(x, y, z, r, gold = 0, steps = 16) {
    turn(Array.from({ length: steps + 1 }, (_, i) => {
      const a = i * PI / steps;
      return [i === steps ? 0 : r * sin(a), z - r * cos(a), gold];
    }), steps > 8 ? 40 : 12, 0, tau, x, y);
  }
  function base(scale) {
    mesh = [];
    turn([[0, 0], [305, 0], [331, 5], [345, 19], [346, 41], [342, 51, 1],
      [325, 61, 1], [325, 76], [333, 85], [334, 98], [320, 127], [295, 149],
      [246, 173], [235, 187], [238, 196], [246, 206], [243, 218], [222, 228]]
      .map(([r, z, gold]) => [r * scale, z, gold]));
    return mesh;
  }
  const pawn = base(.86);
  turn([[222 * .86, 228], [168, 252], [129, 326], [110, 406], [110, 465],
    [124, 485], [185, 505], [199, 519, 1], [199, 538, 1], [184, 551], [100, 560], [0, 560]]);
  sphere(0, 0, 698, 182);

  const rook = base(1);
  turn([[222, 228], [206, 300], [198, 450], [203, 606], [215, 652], [257, 675],
    [264, 688, 1], [264, 711, 1], [256, 720], [251, 734], [295, 757], [301, 770],
    [301, 842], [293, 851], [205, 851], [192, 842], [192, 807, 1], [177, 799], [0, 799]]);
  for (let i = 0; i < 6; i++) {
    turn([[205, 841], [301, 841], [301, 980], [292, 991], [214, 991], [205, 980]],
      6, tau * (i - .31) / 6, tau * .62 / 6);
  }

  function royal() {
    base(1.04);
    turn([[222 * 1.04, 228], [195, 268], [163, 334], [128, 476], [115, 613],
      [120, 704], [142, 746], [221, 766], [241, 782, 1], [241, 802, 1], [225, 813],
      [160, 826], [153, 844], [172, 858], [197, 864], [200, 878], [181, 889]]);
    return mesh;
  }
  const queen = royal();
  turn([[181, 889], [144, 913], [159, 964], [221, 1042], [254, 1065, 1],
    [255, 1081, 1], [243, 1095], [199, 1095], [158, 1064], [0, 1064]]);
  for (let i = 0; i < 8; i++) sphere(225 * cos(i * tau / 8), 225 * sin(i * tau / 8), 1108, 42, 1, 8);
  sphere(0, 0, 1085, 137);
  sphere(0, 0, 1226, 49, 1, 8);

  const king = royal();
  turn([[181, 889], [154, 903], [158, 943], [206, 994], [227, 1027], [226, 1045, 1],
    [210, 1061, 1], [193, 1065], [164, 1100], [118, 1128], [57, 1139], [0, 1141]]);
  // A beveled cross tilted forward so its arms remain distinct in the overhead shot.
  const outline = [[-42, 138], [42, 138], [42, 42], [130, 42], [130, -42], [42, -42],
    [42, -184], [-42, -184], [-42, -42], [-130, -42], [-130, 42], [-42, 42]];
  function cross([x, y], depth, dx, dy, dz) {
    const inset = Math.max(0, Math.abs(depth) - 32);
    x -= sign(x) * inset;
    y -= sign(y) * inset;
    return vertex(x, .8 * depth - .6 * y, 1240 + .8 * y + .6 * depth,
      dx, .8 * dz - .6 * dy, .8 * dy + .6 * dz, 1);
  }
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length];
    for (const s of [-1, 1]) {
      const face = p => cross(p, 40 * s, 0, 0, s);
      mesh.push(...face([0, 0]), ...face(a), ...face(b));
    }
    for (const [lo, hi, slope] of [[-40, -32, -1], [-32, 32, 0], [32, 40, 1]]) {
      const edge = (p, d) => cross(p, d, sign(a[1] - b[1]), sign(b[0] - a[0]), slope);
      quad(edge(a, lo), edge(a, hi), edge(b, hi), edge(b, lo));
    }
  });
  return { pawn, rook, king, queen };
}
