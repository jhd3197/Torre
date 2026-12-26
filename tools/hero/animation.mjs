// The same clock drives the moving camera, the two sides of each tile and
// the title. No state carried from a previous frame is needed for previews.
export async function animate({ assets, duration, fps, display, text }) {
  document.fonts.add(await new FontFace('Fredoka', 'url(' + display + ')', { weight: '300 700' }).load());
  document.fonts.add(await new FontFace('Nunito', 'url(' + text + ')', { weight: '400 900' }).load());
  const images = {};
  await Promise.all(Object.entries(assets).map(async ([key, src]) => {
    const im = new Image();
    im.src = src;
    await im.decode();
    images[key] = im;
  }));
  const { PI, sin, cos, abs, min, max, exp, atan2 } = Math;
  const W = 960, H = 504, X = W / 2, Y = H / 2, turn = 2 * PI;
  const mix = (a, b, u) => a + (b - a) * u;
  const ramp = (a, b, t) => max(0, min(1, (t - a) / (b - a)));
  const ease = (a, b, t) => {
    const p = ramp(a, b, t);
    return p * p * (3 - 2 * p);
  };
  const out = p => 1 - (1 - p) ** 4;
  const cream = '#fff6dc', gold = '#ffd16a', ink = '#0a392f', dark = '#031913';
  let seed = 218;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const dust = Array.from({ length: 140 }, () => [random(), random(), random(), random()]);
  function context(w = W, h = H, scale = 2) {
    const el = document.createElement('canvas');
    el.width = w * scale;
    el.height = h * scale;
    const c = el.getContext('2d', { alpha: true });
    c.scale(scale, scale);
    c.imageSmoothingQuality = 'high';
    return c;
  }
  const g = context(), film = context();
  function grad(paint, ...colors) {
    colors.forEach((color, i) => paint.addColorStop(i / (colors.length - 1), color));
    return paint;
  }
  function rect(c, x, y, w, h, fill, r = 0) {
    c.fillStyle = fill;
    if (!r) return c.fillRect(x, y, w, h);
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  }
  function glow(c, x, y, r, color, height = r) {
    c.save();
    c.translate(x, y);
    c.scale(1, height / r);
    rect(c, -r, -r, r * 2, r * 2, grad(c.createRadialGradient(0, 0, 0, 0, 0, r),
      color, color.slice(0, 7) + '00'));
    c.restore();
  }
  function type(c, str, x, y, size, fill, weight = 670, tracking = -.028, font = 'Fredoka') {
    c.font = weight + ' ' + size + 'px ' + font;
    c.letterSpacing = size * tracking + 'px';
    c.textAlign = 'center';
    c.fillStyle = fill;
    const m = c.measureText(str);
    c.fillText(str, x, y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    return m.width;
  }
  function spark(c, x, y, r, color) {
    c.save();
    c.translate(x, y);
    c.scale(r, r * 1.23);
    c.fillStyle = color;
    c.fill(new Path2D('M-1 0 Q-.13 -.09 0 -1 Q.13 -.09 1 0 Q.13 .09 0 1 Q-.13 .09 -1 0Z'));
    c.restore();
  }
  // Thin gilt rules and a four-point star echo the light around the rook.
  function rule(c, x, y, w, color) {
    for (const dir of [-1, 1]) {
      const edge = x + w * dir;
      rect(c, x + dir * 17, y - 1, dir * (w - 17), 2,
        grad(c.createLinearGradient(x, y, edge, y), color, color.slice(0, 7) + '00'));
    }
    spark(c, x, y, 10, color);
  }

  const shots = [
    { name: 'Review', pose: 'detective', flip: 2.52, action: 'No queen?', move: '6...Bxd1',
      colors: ['#fff8db', '#ffe6a6', '#f5b55b'] },
    { name: 'Lessons', pose: 'idea', flip: 5.34, action: 'Lure the king', move: '7.Bxf7+  Ke7',
      colors: ['#dcffe4', '#94ecc8', '#5ecba2'] },
    { name: 'Puzzles', pose: 'puzzle', flip: 8.16, action: 'Checkmate!', move: '8.Nd5#',
      colors: ['#fff198', '#ffcd51', '#ff9e22'] },
  ];
  const sw = 720, sh = 352;
  function face(index, rear) {
    const c = context(sw, sh);
    const { name, pose, colors, action, move } = shots[index];
    const fill = rear ? colors : ['#216956', '#0e4f3d', '#062d26'];
    rect(c, 0, 0, sw, sh, grad(c.createLinearGradient(80, 0, 240, sh), ...fill));
    // A large two-tone chessboard pattern pressed into the enamel.
    c.save();
    c.translate(333, 158);
    c.rotate(-.29);
    for (let y = -4; y <= 3; y++) {
      for (let x = -5; x <= 4; x++) {
        if ((x + y) % 2) rect(c, x * 98, y * 98, 98, 98, rear ? '#ffffed17' : '#baf9cf09');
      }
    }
    c.restore();
    glow(c, 170, 130, 276, rear ? '#ffffed72' : '#89e39838');
    c.strokeStyle = rear ? '#7c531563' : '#ffdf9099';
    c.lineWidth = 2;
    c.beginPath();
    c.roundRect(13, 13, sw - 26, sh - 26, 22);
    c.stroke();
    if (!rear) {
      const center = 479;
      glow(c, 194, 293, 155, '#011d16d1', 19);
      c.save();
      c.shadowColor = '#03292080';
      c.shadowBlur = 17;
      c.shadowOffsetY = 10;
      c.drawImage(images[pose], index === 2 ? 29 : 47, 37, 266, 266);
      c.restore();
      const size = [117, 107, 106][index];
      type(c, name, center, 183, size, '#032a219e');
      type(c, name, center, 177, size, cream);
      rule(c, center, 94, 110, gold);
      for (let i = 0; i < 3; i++) {
        c.save();
        c.translate(center + 30 * (i - 1), 263);
        c.rotate(PI / 4);
        const r = index === i ? 8 : 5.5;
        rect(c, -r, -r, 2 * r, 2 * r, i === index ? gold : '#fff6dc7d', 2);
        c.restore();
      }
      for (const [x, y, r] of [[57, 83, 10], [269, 223, 8], [62, 207, 5]]) spark(c, x, y, r, gold);
    } else {
      const x = 522;
      rect(c, 24, 20, 312, 312, '#082f26', 9);
      rule(c, x, 74, 105, '#0e483aaf');
      type(c, action, x, 141, [63, 53, 57][index], ink, 665);
      type(c, move, x, 236, index === 1 ? 44 : 54, ink, 890, -.025, 'Nunito');
      rect(c, x - 48, 189, 96, 3, '#194d3c65', 1.5);
    }
    return c;
  }
  for (const [i, s] of shots.entries()) {
    s.front = face(i, false);
    s.reverse = face(i, true);
    s.live = context(sw, sh);
  }
  function update(i, age) {
    const s = shots[i], c = s.live;
    c.drawImage(s.reverse.canvas, 0, 0, sw, sh);
    c.save();
    c.translate(30, 26);
    drawBoard(c, images, i, age);
    c.restore();
    const p = ramp(0, .54, age - [.76, 1.14, .84][i]);
    if (p > 0 && p < 1) {
      for (const dir of [-1, 1]) {
        spark(c, 522 + dir * (i === 1 ? 147 : 120) * (.96 + p * .10), 240 - p * 32,
          (i === 1 ? 8 : 13) * sin(PI * p), '#fffdf0');
      }
    }
    return c.canvas;
  }
  const renderStage = stage({ W, H, shots, update, mark: images.mark, ease, ramp, mix, out, chessmen });

  function background(phase) {
    rect(g, 0, 0, W, H, grad(g.createLinearGradient(0, 0, W, H), '#021711', '#073b2b', '#011612'));
    glow(g, 784, 54, 497, '#22744b62');
    glow(g, 147, 0, 418, '#02564364');
    glow(g, 135, 322, 308, '#fac13a41', 142);
    glow(g, 755, 327, 226, '#ffb93834', 147);
    // Low perspective board fading into a hazy horizon.
    const dx = 24 * sin(phase), line = row => 277 + 545 / (row + 1.5);
    const edge = (u, y) => X + dx + (y - 277) * (u + .21) * .98;
    for (let j = 0; j < 12; j++) {
      const a = line(j), b = line(j + 1);
      for (let i = -14; i <= 14; i++) {
        if ((i + j) % 2) continue;
        g.beginPath();
        g.moveTo(edge(i, a), a);
        g.lineTo(edge(i + 1, a), a);
        g.lineTo(edge(i + 1, b), b);
        g.lineTo(edge(i, b), b);
        g.closePath();
        g.fillStyle = '#56996c66';
        g.fill();
      }
    }
    rect(g, 0, 239, W, 265, grad(g.createLinearGradient(0, 239, 0, 504),
      '#02291d00', '#02291d', '#01271d19', '#000d0abb'));
    glow(g, 127, 355, 182, '#f9b73250', 22);
    glow(g, 838, 385, 165, '#9ae19a45', 42);
    for (const [key, x, y, size, blur] of [
      ['pawn', 844, 349, 105, 2.5], ['bishop', 118, 355, 156, 2],
      ['knight', 931, 402, 273, 2.3], ['king', 16, 409, 312, 2.5],
      ['pawn', 82, 561, 201, 4], ['pawn', 890, 611, 213, 4.5],
    ]) {
      const u = x + dx * size / 295;
      glow(g, u, y - 5, size * .37, '#00120ee7', size / 18);
      g.save();
      g.filter = 'sepia(86%) hue-rotate(76deg) saturate(152%) blur(' + blur * 2 + 'px)';
      g.drawImage(images[key], u - size / 2, y - size, size, size);
      g.restore();
    }
    rect(g, 0, 0, W, H, grad(g.createRadialGradient(X, Y, 10, X, Y, 550),
      '#01231bdc', '#04271eb9', '#001b153a', '#010f0da0'));
    glow(g, X, 387, 343, '#001e19cf', 77);
    for (const [a, b, d, e] of dust) {
      const x = a * W + 25 * sin(phase + turn * d);
      const y = ((b + 1 - phase / turn) % 1) * H;
      const opacity = (.62 + .38 * sin(phase * 6 + e * turn)) *
        ease(0, 54, y) * ease(504, 450, y) * (.2 + .8 * ease(197, 351, abs(x - X)));
      g.globalAlpha = opacity;
      if (d > .77) glow(g, x, y, 11, '#ffc04448');
      rect(g, x, y, 1.3 + d * 2.3, 1.3 + d * 2.3, gold, 2);
    }
    g.globalAlpha = 1;
  }
  function title(t) {
    const phase = t * turn / duration;
    if (t < 2) t += duration;
    const settle = ease(11.09, 11.96, t);
    const dive = ramp(duration + .77, duration + 1.39, t);
    const size = mix(320, 172, settle);
    const x = mix(X, 238, settle), y = mix(Y, 225, settle);
    const zoom = exp(4.03 * dive ** 3);
    const u = x + size * .069, v = y + size * .39;
    rect(g, 0, 0, W, H, dark);
    g.save();
    g.translate(mix(u, X, ease(.02, .85, dive)), mix(v, Y, ease(.02, .85, dive)));
    g.rotate(.19 * dive ** 2);
    g.scale(zoom, zoom);
    g.translate(-u, -v);
    if (settle && zoom < 11) {
      background(phase);
      if (settle < 1) rect(g, 0, 0, W, H, 'rgba(3,25,19,' + (1 - settle) + ')');
    }
    const reveal = out(ramp(11.39, 12.12, t));
    if (reveal && zoom < 6) {
      const tx = 579 - (1 - reveal) * 139;
      g.save();
      g.globalAlpha = reveal;
      g.beginPath();
      g.rect(x + size / 2, 111, 560, 225);
      g.clip();
      type(g, 'Torre', tx, 232, 206, '#03231c');
      type(g, 'Torre', tx, 228, 206, '#c8ad78');
      type(g, 'Torre', tx, 224, 206, grad(g.createLinearGradient(0, 153, 0, 312),
        '#fffef4', '#fff4da', '#ffe5ab'));
      g.restore();
      const tag = out(ramp(11.68, 12.35, t));
      g.save();
      g.globalAlpha = tag;
      const top = 85 - (1 - tag) * 35;
      const w = type(g, 'OPEN SOURCE CHESS TRAINER', X, top, 18.5, gold, 870, .185, 'Nunito');
      for (const dir of [-1, 1]) {
        const x0 = X + dir * (w / 2 + 22);
        spark(g, x0, top, 7.5, gold);
        rect(g, x0 + 16 * dir, top - 1, 87 * dir, 2,
          grad(g.createLinearGradient(x0, top, x0 + dir * 102, top), gold, '#ffd16a00'));
      }
      type(g, 'Learn from your games.', X, 388 + (1 - tag) * 32, 48, gold, 875, -.025, 'Nunito');
      g.restore();
    }
    glow(g, x, y, size * 1.07, '#ffdf6938');
    if (zoom > 2) {
      g.save();
      g.globalAlpha = ease(2, 6, zoom);
      glow(g, u, v, size * .23, '#ffe072e8');
      g.restore();
    }
    g.drawImage(images.mark, x - size / 2, y - size / 2, size, size);
    if (zoom < 3) {
      spark(g, x + size * .447, y - size * .427, 8 + 4 * cos(phase * 8), '#fff7b8');
      spark(g, x - size * .309, y + size * .395, 6 - 4 * cos(phase * 8), '#ffffe4');
    }
    g.restore();
  }

  function burst(age, color, wide = false) {
    const p = age / .59;
    if (p <= 0 || p >= 1) return;
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (const [a, b, d, e] of dust) {
      const u = ramp(e * .17, 1, p);
      const r = (wide ? 205 : 17) + (113 + 518 * b) * (1 - (1 - u) ** 2);
      const x = r * cos(a * turn), y = r * .71 * sin(a * turn);
      const alpha = wide ? ease(145, 179, max(abs(x) * .47, abs(y))) : 1;
      if (!alpha || !u) continue;
      g.save();
      g.globalAlpha = (1 - u) * (.42 + .58 * b) * alpha;
      g.translate(X + x, Y + y);
      g.rotate(atan2(y, x));
      const l = 1 + (wide ? 24 : 92) * (1 - u) ** 4 * b;
      rect(g, -l, -d, l, d * 2 + .4, d > .8 ? cream : color);
      if (d > .8) glow(g, 0, 0, 10, color + '6a');
      g.restore();
    }
    g.restore();
  }
  function draw(t) {
    if (t < 1.39 || t >= 10.78) title(t);
    if (t > 1.19 && t < 11.1) {
      const screen = renderStage(t);
      g.save();
      if (t < 1.39) {
        const r = 8 * exp(4.35 * ramp(1.19, 1.39, t));
        g.beginPath();
        g.arc(X, Y, r, 0, turn);
        g.clip();
        g.drawImage(screen, 0, 0, W, H);
        rect(g, 0, 0, W, H, grad(g.createRadialGradient(X, Y, r * .3, X, Y, r),
          '#ffcc3800', '#ffdf6622', '#fff2a7f2'));
      } else {
        g.globalAlpha = 1 - ease(10.78, 11.1, t);
        g.drawImage(screen, 0, 0, W, H);
      }
      g.restore();
    }
    burst(t - 1.32, gold);
    for (const s of shots) burst(t - s.flip, s.colors[1], true);
    burst(t - 10.78, gold, true);
  }
  window.frame = (t, still) => {
    const fast = [1.31, 2.52, 4.25, 5.34, 7.07, 8.16, 10.13, 11.52].some(p => abs(t - p) < .33);
    const samples = fast ? (t < 1.65 || t > 9.5 ? 7 : 5) : 1;
    for (let i = 0; i < samples; i++) {
      draw(t + ((i + .5) / samples - .5) * .8 / fps);
      film.globalAlpha = 1 / (i + 1);
      film.drawImage(g.canvas, 0, 0, W, H);
    }
    return still ? film.canvas.toDataURL() : film.canvas.toDataURL('image/jpeg', .98);
  };
}
