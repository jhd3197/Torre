// The README game after 6.Nxe5. Each face starts where the previous one ended.
export function drawBoard(ctx, pieces, index, t) {
  const board = [
    'r..qkbnr', 'ppp..ppp', '..np....', '....N..b',
    '..B.P...', '..N....P', 'PPPP.PP.', 'R.BQK..R',
  ].join('').split('');
  const moves = [
    ['h5', 'd1', 0.20, 0.76],
    ['c4', 'f7', 0.15, 0.65],
    ['e8', 'e7', 0.82, 1.14],
    ['c3', 'd5', 0.22, 0.84],
  ];
  const square = s => (8 - Number(s[1])) * 8 + s.charCodeAt(0) - 97;
  const step = index === 1 ? (t < moves[2][2] ? 1 : 2) : index === 0 ? 0 : 3;
  for (const [a, b] of moves.slice(0, step)) {
    board[square(b)] = board[square(a)];
    board[square(a)] = '.';
  }
  const [a, b, start, end] = moves[step];
  const from = square(a), to = square(b);
  const clamp = x => Math.max(0, Math.min(1, x));
  const u = clamp((t - start) / (end - start));
  const progress = u * u * (3 - 2 * u);
  const lift = Math.sin(Math.PI * u);
  const impact = clamp((t - end) / 0.30);
  const size = 300 / 8;
  const x = i => i % 8 * size;
  const y = i => Math.floor(i / 8) * size;
  const tile = (i, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(x(i), y(i), size, size);
  };

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, 300, 300);
  ctx.clip();
  ctx.fillStyle = '#f4ecd5';
  ctx.fillRect(0, 0, 300, 300);
  for (let i = 0; i < 64; i++) {
    if ((i + Math.floor(i / 8)) % 2) tile(i, '#709781');
  }
  tile(from, 'rgba(255, 206, 80, .55)');
  tile(to, '#ffcc55');
  if (step === 1 && u === 1) tile(square('e8'), '#e77a62');
  if (step === 3 && u === 1) tile(square('e7'), '#e86650');

  const scale = Math.abs(ctx.getTransform().a) || 1;
  function piece(symbol, left, top, rise = 0, opacity = 1) {
    const type = symbol.toUpperCase();
    const image = pieces[(type === symbol ? 'w' : 'b') + type];
    const width = size * (0.97 + rise * 0.12);
    ctx.save();
    ctx.globalAlpha *= opacity;
    ctx.shadowColor = 'rgba(11, 37, 26, .48)';
    ctx.shadowBlur = (1.5 + rise * 2) * scale;
    ctx.shadowOffsetY = (1 + rise * 5) * scale;
    ctx.drawImage(image, left + (size - width) / 2, top + size - width, width, width);
    ctx.restore();
  }
  board.forEach((symbol, i) => {
    if (symbol === '.' || i === from) return;
    const opacity = i === to ? clamp((0.89 - u) / 0.30) : 1;
    if (opacity) piece(symbol, x(i), y(i), 0, opacity);
  });
  if (impact > 0 && impact < 1) {
    ctx.lineWidth = 2.5 * (1 - impact);
    ctx.strokeStyle = '#fff8d7';
    ctx.beginPath();
    ctx.arc(x(to) + size / 2, y(to) + size / 2, size * (0.26 + impact * 0.45), 0, Math.PI * 2);
    ctx.stroke();
  }
  piece(board[from], x(from) + (x(to) - x(from)) * progress,
    y(from) + (y(to) - y(from)) * progress - lift * (step === 3 ? 13 : 3), lift);
  ctx.restore();
}
