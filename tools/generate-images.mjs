// Generates every PNG image the site uses (app icons, favicons and the social preview image),
// plus icons/favicon.svg. Pure Node.js: no packages to install, nothing downloaded.
//
//   node tools/generate-images.mjs
//
// Everything is drawn pixel by pixel from the 16x16 flame below and a tiny bitmap font,
// so the output is identical every time you run it.

import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

// ---------------------------------------------------------------------------
// Colours
// ---------------------------------------------------------------------------
const C = {
  teal: '#008080',
  tealDark: '#005e5e',
  grey: '#c0c0c0',
  greyLight: '#dfdfdf',
  greyDark: '#808080',
  white: '#ffffff',
  black: '#000000',
  navy: '#000080',
  blue: '#1084d0',
};

// The flame. r = dark red, o = orange, y = yellow, w = white, . = transparent
const FLAME_COLORS = { r: '#d42a0c', o: '#ff8c1a', y: '#ffd84a', w: '#ffffff' };
const FLAME = [
  '........r.......',
  '.......rr.......',
  '.......ror......',
  '......roor......',
  '...r..royor.....',
  '...rr.royyor....',
  '...ror.oyyor.r..',
  '..rooorryyyorr..',
  '..royooroyyyor..',
  '.rroyyyooyyyorr.',
  '.royyyyyyyyyyor.',
  '.royyywwwyyyyor.',
  '.rooyywwwwyyoor.',
  '..roooywwyyoor..',
  '...rrooooooorr..',
  '.....rrrrrrr....',
];

// ---------------------------------------------------------------------------
// Tiny bitmap font (only the letters we need). Each glyph is 9 rows tall:
// rows 0-6 sit on the baseline, rows 7-8 are for descenders (the "g", "y").
// Glyph width is the length of its rows.
// ---------------------------------------------------------------------------
const FONT = {
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  I: ['###', '.#.', '.#.', '.#.', '.#.', '.#.', '###'],
  G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.###.'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  N: ['#...#', '##..#', '##..#', '#.#.#', '#..##', '#..##', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  a: ['.....', '.....', '.###.', '....#', '.####', '#...#', '.####'],
  c: ['.....', '.....', '.###.', '#....', '#....', '#....', '.###.'],
  d: ['....#', '....#', '.####', '#...#', '#...#', '#...#', '.####'],
  e: ['.....', '.....', '.###.', '#...#', '#####', '#....', '.###.'],
  g: ['.....', '.....', '.####', '#...#', '#...#', '#...#', '.####', '....#', '.###.'],
  h: ['#....', '#....', '####.', '#...#', '#...#', '#...#', '#...#'],
  i: ['#', '.', '#', '#', '#', '#', '#'],
  n: ['.....', '.....', '####.', '#...#', '#...#', '#...#', '#...#'],
  o: ['.....', '.....', '.###.', '#...#', '#...#', '#...#', '.###.'],
  r: ['.....', '.....', '#.##.', '##..#', '#....', '#....', '#....'],
  s: ['.....', '.....', '.####', '#....', '.###.', '....#', '####.'],
  t: ['.#..', '.#..', '####', '.#..', '.#..', '.#..', '..##'],
  u: ['.....', '.....', '#...#', '#...#', '#...#', '#...#', '.####'],
  v: ['.....', '.....', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  w: ['.....', '.....', '#...#', '#...#', '#.#.#', '#.#.#', '.#.#.'],
  x: ['.....', '.....', '#...#', '.#.#.', '..#..', '.#.#.', '#...#'],
  y: ['.....', '.....', '#...#', '#...#', '#...#', '#...#', '.####', '....#', '.###.'],
  '.': ['.', '.', '.', '.', '.', '.', '#'],
};
const SPACE_WIDTH = 3;
const LETTER_GAP = 1;
const CAP_HEIGHT = 7;

// ---------------------------------------------------------------------------
// A minimal RGBA canvas
// ---------------------------------------------------------------------------
function hexToRgba(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
}

class Canvas {
  constructor(width, height, background = null) {
    this.width = width;
    this.height = height;
    this.data = new Uint8Array(width * height * 4); // starts fully transparent
    if (background) this.rect(0, 0, width, height, background);
  }

  rect(x, y, w, h, color) {
    const [r, g, b, a] = hexToRgba(color);
    const x0 = Math.max(0, Math.round(x)), y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(this.width, Math.round(x + w)), y1 = Math.min(this.height, Math.round(y + h));
    for (let yy = y0; yy < y1; yy++) {
      for (let xx = x0; xx < x1; xx++) {
        const i = (yy * this.width + xx) * 4;
        this.data[i] = r; this.data[i + 1] = g; this.data[i + 2] = b; this.data[i + 3] = a;
      }
    }
  }

  // Horizontal colour gradient, stepped in bands so it looks like old 16-bit colour.
  gradient(x, y, w, h, from, to, steps = 24) {
    const a = hexToRgba(from), b = hexToRgba(to);
    for (let s = 0; s < steps; s++) {
      const t = s / (steps - 1);
      const hex = '#' + [0, 1, 2].map((k) => Math.round(a[k] + (b[k] - a[k]) * t).toString(16).padStart(2, '0')).join('');
      const bx = x + Math.floor((w * s) / steps);
      const bw = x + Math.floor((w * (s + 1)) / steps) - bx;
      this.rect(bx, y, bw, h, hex);
    }
  }

  // Draws a sprite (array of strings) with each sprite pixel as a scale x scale block.
  sprite(rows, colors, x, y, scale) {
    rows.forEach((row, ry) => {
      [...row].forEach((ch, rx) => {
        if (colors[ch]) this.rect(x + rx * scale, y + ry * scale, scale, scale, colors[ch]);
      });
    });
  }

  // Classic early-2000s 3D edge. t = line thickness in pixels.
  // raised: light top/left, dark bottom/right. sunken: the opposite.
  bevel(x, y, w, h, t, sunken = false) {
    const outerTL = sunken ? C.greyDark : C.greyLight;
    const innerTL = sunken ? C.black : C.white;
    const outerBR = sunken ? C.white : C.black;
    const innerBR = sunken ? C.greyLight : C.greyDark;
    // outer ring
    this.rect(x, y, w, t, outerTL);
    this.rect(x, y, t, h, outerTL);
    this.rect(x, y + h - t, w, t, outerBR);
    this.rect(x + w - t, y, t, h, outerBR);
    // inner ring
    this.rect(x + t, y + t, w - 2 * t, t, innerTL);
    this.rect(x + t, y + t, t, h - 2 * t, innerTL);
    this.rect(x + t, y + h - 2 * t, w - 2 * t, t, innerBR);
    this.rect(x + w - 2 * t, y + t, t, h - 2 * t, innerBR);
  }

  toPNG() {
    return encodePNG(this.width, this.height, this.data);
  }
}

function textWidth(text, scale) {
  let w = 0;
  [...text].forEach((ch, i) => {
    if (ch === ' ') w += SPACE_WIDTH;
    else {
      const glyph = FONT[ch];
      if (!glyph) throw new Error(`No glyph for "${ch}". Add it to FONT in tools/generate-images.mjs.`);
      w += glyph[0].length;
    }
    if (i < text.length - 1) w += LETTER_GAP;
  });
  return w * scale;
}

// Draws text with its top (cap height) at y.
function drawText(canvas, text, x, y, scale, color) {
  let cx = x;
  for (const ch of text) {
    if (ch === ' ') { cx += (SPACE_WIDTH + LETTER_GAP) * scale; continue; }
    const glyph = FONT[ch];
    if (!glyph) throw new Error(`No glyph for "${ch}". Add it to FONT in tools/generate-images.mjs.`);
    canvas.sprite(glyph, { '#': color }, cx, y, scale);
    cx += (glyph[0].length + LETTER_GAP) * scale;
  }
}

// ---------------------------------------------------------------------------
// PNG encoder (truecolour + alpha, 8 bits per channel, no filtering)
// ---------------------------------------------------------------------------
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const typeAndData = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(typeAndData));
  return Buffer.concat([len, typeAndData, crc]);
}

function encodePNG(width, height, rgba) {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 6;  // colour type: RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter method
  ihdr[12] = 0; // no interlace
  // Each row starts with a filter-type byte (0 = none).
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    Buffer.from(rgba.buffer, rgba.byteOffset + y * stride, stride).copy(raw, y * (stride + 1) + 1);
  }
  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// The images
// ---------------------------------------------------------------------------
const SHADOW = Object.fromEntries(Object.keys(FLAME_COLORS).map((k) => [k, C.tealDark]));

// Square app icon: teal background, flame in the middle with a soft pixel drop shadow.
// flameScale decides how big the flame is (16 * flameScale pixels wide).
function appIcon(size, flameScale, { shadow = true } = {}) {
  const c = new Canvas(size, size, C.teal);
  const flameSize = 16 * flameScale;
  const x = Math.round((size - flameSize) / 2);
  const y = Math.round((size - flameSize) / 2);
  if (shadow) c.sprite(FLAME, SHADOW, x + flameScale, y + flameScale, flameScale);
  c.sprite(FLAME, FLAME_COLORS, x, y, flameScale);
  return c;
}

function favicon32() {
  const c = new Canvas(32, 32); // transparent
  c.sprite(FLAME, FLAME_COLORS, 0, 0, 2);
  return c;
}

// The flame as an SVG of crisp squares. Neighbouring pixels of the same colour
// on a row are merged into one rectangle to keep the file small.
function faviconSVG() {
  const rects = [];
  FLAME.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      if (!FLAME_COLORS[ch]) { x++; continue; }
      let end = x;
      while (end + 1 < row.length && row[end + 1] === ch) end++;
      rects.push(`<rect x="${x}" y="${y}" width="${end - x + 1}" height="1" fill="${FLAME_COLORS[ch]}"/>`);
      x = end + 1;
    }
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="16" height="16" shape-rendering="crispEdges">\n${rects.join('\n')}\n</svg>\n`;
}

// Social preview image (shown when the link is shared): teal desktop, an old-style window,
// a big flame and the name.
function ogImage() {
  const W = 1200, H = 630;
  const c = new Canvas(W, H, C.teal);
  const t = 3; // bevel thickness, chunky on purpose

  // Taskbar along the bottom.
  const barH = 48;
  c.rect(0, H - barH, W, barH, C.grey);
  c.rect(0, H - barH, W, t, C.greyLight);
  c.rect(0, H - barH + t, W, t, C.white);
  // Start button.
  const sbX = 6, sbY = H - barH + 9, sbW = 132, sbH = 36;
  c.rect(sbX, sbY, sbW, sbH, C.grey);
  c.bevel(sbX, sbY, sbW, sbH, t);
  c.sprite(FLAME, FLAME_COLORS, sbX + 10, sbY + 6, 1.5);
  drawText(c, 'Start', sbX + 44, sbY + 11, 2, C.black);

  // The window.
  const wx = 100, wy = 50, ww = 1000, wh = 482;
  c.rect(wx, wy, ww, wh, C.grey);
  c.bevel(wx, wy, ww, wh, t);

  // Title bar.
  const tbX = wx + 2 * t + 3, tbY = wy + 2 * t + 3, tbW = ww - 4 * t - 6, tbH = 48;
  c.gradient(tbX, tbY, tbW, tbH, C.navy, C.blue);
  c.sprite(FLAME, FLAME_COLORS, tbX + 9, tbY + 8, 2);
  drawText(c, 'Let It Go.exe', tbX + 52, tbY + (tbH - CAP_HEIGHT * 3) / 2, 3, C.white);

  // Title bar buttons: minimise, maximise, close.
  const bw = 40, bh = 34, by = tbY + (tbH - bh) / 2;
  const bx = [tbX + tbW - 3 * bw - 12, tbX + tbW - 2 * bw - 10, tbX + tbW - bw - 4];
  bx.forEach((x) => { c.rect(x, by, bw, bh, C.grey); c.bevel(x, by, bw, bh, t); });
  // minimise: a short bar near the bottom
  c.rect(bx[0] + 11, by + bh - 13, 15, 4, C.black);
  // maximise: a box with a thick top
  c.rect(bx[1] + 10, by + 8, 20, 18, C.black);
  c.rect(bx[1] + 12, by + 13, 16, 11, C.grey);
  // close: a pixel X
  const X = ['#....#', '.#..#.', '..##..', '..##..', '.#..#.', '#....#'];
  c.sprite(X, { '#': C.black }, bx[2] + 9, by + 7, 3.5);

  // Body: big flame on the left, name and tagline on the right.
  const bodyTop = tbY + tbH;
  const statusH = 40;
  const bodyBottom = wy + wh - 2 * t - 3 - statusH - 6;
  const flameScale = 15; // 240 px
  const flameSize = 16 * flameScale;
  const fx = wx + 80;
  const fy = Math.round(bodyTop + (bodyBottom - bodyTop - flameSize) / 2);
  c.sprite(FLAME, FLAME_COLORS, fx, fy, flameScale);

  const textX = fx + flameSize + 70;
  const titleScale = 11;
  const lineScale = 4;
  const titleY = fy + 20;
  drawText(c, 'Let It Go', textX, titleY, titleScale, C.black);
  drawText(c, 'Write it down. Burn it.', textX + 4, titleY + CAP_HEIGHT * titleScale + 44, lineScale, C.black);
  drawText(c, 'Nothing is saved.', textX + 4, titleY + CAP_HEIGHT * titleScale + 44 + 54, lineScale, C.black);

  // Status bar (sunken field).
  const sx = wx + 2 * t + 3, sy = wy + wh - 2 * t - 3 - statusH, sw = ww - 4 * t - 6;
  c.bevel(sx, sy, sw, statusH, 2, true);
  drawText(c, 'Stays on this device. Not saved. Not sent.', sx + 14, sy + (statusH - CAP_HEIGHT * 2) / 2 - 1, 2, C.black);

  return c;
}

// ---------------------------------------------------------------------------
// Write everything
// ---------------------------------------------------------------------------
function write(relPath, content) {
  const full = join(ROOT, relPath);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
  console.log('wrote', relPath);
}

write('icons/icon-192.png', appIcon(192, 7).toPNG());               // flame 112 px
write('icons/icon-512.png', appIcon(512, 20).toPNG());              // flame 320 px
write('icons/icon-maskable-512.png', appIcon(512, 18).toPNG());     // flame 288 px, inside the 60% safe zone
write('icons/apple-touch-icon.png', appIcon(180, 7).toPNG());       // flame 112 px
write('icons/favicon-32.png', favicon32().toPNG());
write('icons/favicon.svg', faviconSVG());
write('og-image.png', ogImage().toPNG());
