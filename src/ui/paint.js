export const ink = '#0a0b20';
export const paper = '#fff0ca';
export const gold = '#ffc968';
export const brass = '#99643d';
export const soft = '#b9bdd9';
export const ice = '#76eff1';
export const red = '#ff6b6b';
export const mint = '#6ee7b7';
export const face = 'Georgia, "Times New Roman", serif';
export const mono = 'Consolas, "Courier New", monospace';

export function rect(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

export function label(ctx, text, x, y, size, color = paper, align = 'center', font = mono, bold = true) {
  ctx.font = `${bold ? 'bold ' : ''}${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

export function line(ctx, x, y, endX, endY, color, width = 2) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(endX, endY);
  ctx.stroke();
}

export function glow(ctx, x, y, radius, color) {
  if (!ctx.createRadialGradient) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
  g.addColorStop(0, color);
  g.addColorStop(1, color.slice(0, 7) + '00');
  rect(ctx, x - radius, y - radius, radius * 2, radius * 2, g);
}

export function tile(ctx, x, y, w, h, color, cut = 4) {
  rect(ctx, x + cut, y, w - cut * 2, h, color);
  rect(ctx, x, y + cut, cut, h - cut * 2, color);
  rect(ctx, x + w - cut, y + cut, cut, h - cut * 2, color);
}

export function frame(ctx, x, y, w, h, border = brass, fill = '#10132b') {
  tile(ctx, x - 3, y - 3, w + 6, h + 9, '#060719', 8);
  tile(ctx, x, y, w, h, border, 6);
  tile(ctx, x + 2, y + 2, w - 4, h - 4, fill, 5);
  for (const dx of [x + 6, x + w - 10]) {
    for (const dy of [y + 6, y + h - 10]) {
      const sx = dx < x + w / 2 ? 1 : -1, sy = dy < y + h / 2 ? 1 : -1;
      rect(ctx, dx + 2, dy + 1, sx * 40, 2, brass);
      rect(ctx, dx + 1, dy + 2, 2, sy * 40, brass);
      star(ctx, dx + 2 + sx * 10, dy + 2 + sy * 10, 5, gold);
      rect(ctx, dx, dy, 4, 4, gold);
    }
  }
}

export function star(ctx, x, y, s, color) {
  rect(ctx, x - 1, y - s, 2, 2 * s, color);
  rect(ctx, x - s, y - 1, 2 * s, 2, color);
  if (s > 5) rect(ctx, x - 3, y - 3, 6, 6, color);
}

export function rule(ctx, y, radius = 160) {
  for (const side of [-1, 1]) {
    rect(ctx, 400 + (side < 0 ? -radius : 15), y, radius - 15, 1, brass);
    rect(ctx, 398 + side * radius, y - 1, 4, 3, gold);
  }
  star(ctx, 400, y, 7, gold);
}

const ICONS = {
  sound: ['    #    ', '   ##  # ', '  ###   #', '##### # #', '##### # #', '##### # #', '  ###   #', '   ##  # ', '    #    '],
  muted: ['    #    ', '   ##    ', '  ###    ', '##### # #', '#####  # ', '##### # #', '  ###    ', '   ##    ', '    #    '],
  pause: [' ##  ##',' ##  ##',' ##  ##',' ##  ##',' ##  ##',' ##  ##',' ##  ##'],
  close: ['#     #','##   ##',' ## ## ','  ###  ',' ## ## ','##   ##','#     #'],
  heart: [' ##   ## ','#### ####','#########','#########',' ####### ','  #####  ','   ###   ','    #    '],
  shield: ['   ###   ','#########','#       #','#       #','#       #',' #     # ','  #   #  ','   ###   ','    #    '],
  sword: ['       ##','      ###','     ### ','    ###  ','#  ###   ','# ###    ',' ###     ',' ###     ','#  ##    '],
  quill: ['      ###','    #####','   ######','  ###### ','  ###    ',' ###     ',' ##      ','#        '],
  chain: ['    #### ','   ##  ##','   #   ##','     ### ','   ###   ','  ###    ','##   #   ','##  ##   ',' ####    '],
  book: [' ### ### ','#   #   #','#   #   #','#   #   #','#   #   #','#   #   #',' ### ### ','    #    '],
  trophy: [' ####### ','#########','# ##### #',' ####### ','  #####  ','   ###   ','    #    ','  #####  '],
  back: ['   #######','  #      #',' #  #  # #','#    ##  #',' #  #  # #','  #      #','   #######'],
  enter: ['        #','        #','  #     #',' #      #','#########',' #       ','  #      '],
};

export function icon(ctx, key, cx, cy, color = gold, size = 2) {
  const rows = ICONS[key];
  const x = Math.round(cx - rows[0].length * size / 2);
  const y = Math.round(cy - rows.length * size / 2);
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      if (row[i] === '#') rect(ctx, x + i * size, y + j * size, size, size, color);
    }
  });
}

export function region(view, action, x, y, w, h, hint = '') {
  view.regions?.push({ action, x, y, w, h, hint });
  return view.hover === action;
}

export function primary(ctx, view, title, y = 490, action = 'advance') {
  const hover = region(view, action, 255, y, 290, 52);
  const top = y - (hover ? 2 : 0);
  tile(ctx, 251, top - 4, 298, 62, '#120f21', 8);
  tile(ctx, 255, top + 4, 290, 49, '#924125');
  tile(ctx, 255, top, 290, 48, hover ? '#fff1ab' : '#ffca63');
  rect(ctx, 259, top, 282, 3, '#fff4c8');
  rect(ctx, 259, top + 44, 282, 4, '#e68636');
  label(ctx, title, 366, top + 25, 21, '#361822');
  tile(ctx, 459, top + 10, 70, 28, '#572a29', 3);
  label(ctx, 'ENTER', 494, top + 25, 15, paper);
  const dx = Math.round(3 * Math.sin(view.time / 260));
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      rect(ctx, 398 + s * (158 + i * 3 + dx), top + 22 - i * 2, 3, 4 + 4 * i, gold);
    }
  }
}
