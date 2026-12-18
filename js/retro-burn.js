// Retro burn: a chunky pixel-art fire rises from the bottom of the text box and eats the words.
//
// How it works:
// - The words are copied onto a canvas (text-layout.js) and the real text box is emptied.
// - A "burn front" moves from the bottom to the top. Its edge wobbles (a few sine waves),
//   so it looks like paper catching fire unevenly.
// - Everything below the front is burned (charred pixels with glowing embers).
// - Flames are a classic cellular "pixel fire": each cell takes the heat of a cell below it,
//   minus a little, with a random sideways nudge. The cells along the front are the heat source.
// - Everything is drawn on a small low-resolution grid and scaled up without smoothing,
//   which gives the chunky pixel look.

import { measureTextarea, drawTextLayer, parseRGB } from './text-layout.js';

const CELL = 4;                 // size of one "fire pixel" in CSS pixels
const MAX_HEAT = 36;
const STEP_MS = 1000 / 30;      // the simulation runs at 30 steps per second, like old games
const FRONT_SECONDS = 3.0;      // time for the fire to climb from bottom to top
const OUT_MAX_SECONDS = 1.6;    // at most this long for the last flames to die down
const DISSOLVE_SECONDS = 0.6;   // the ash dissolves back to a clean white page

const PALETTE = buildPalette();
const CHAR_A = [34, 26, 22];
const CHAR_B = [46, 34, 28];
const SCORCH = [120, 66, 20];

function buildPalette() {
  // [heat, r, g, b, alpha]: smoke at low heat, then red, orange, yellow, almost white.
  const stops = [
    [0, 0, 0, 0, 0],
    [1, 90, 80, 78, 70],
    [5, 45, 35, 32, 200],
    [8, 110, 18, 8, 255],
    [14, 200, 40, 10, 255],
    [20, 240, 100, 12, 255],
    [27, 255, 175, 30, 255],
    [32, 255, 225, 90, 255],
    [36, 255, 250, 215, 255],
  ];
  const pal = [];
  for (let i = 0; i <= MAX_HEAT; i++) {
    let s = 0;
    while (s < stops.length - 2 && i > stops[s + 1][0]) s++;
    const a = stops[s];
    const b = stops[s + 1];
    const t = b[0] === a[0] ? 0 : (i - a[0]) / (b[0] - a[0]);
    pal.push([1, 2, 3, 4].map((k) => Math.round(a[k] + (b[k] - a[k]) * t)));
  }
  pal[0] = [0, 0, 0, 0];
  return pal;
}

/**
 * Burns the textarea's text. Reads everything it needs synchronously, so the caller
 * can (and should) empty the textarea right after calling this.
 * Returns a Promise that resolves when the page is clean again.
 */
export function burn({ paper, textarea, text, reducedMotion = false, onProgress = () => {} }) {
  const m = measureTextarea(textarea);
  const W = m.width;
  const H = m.height;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const paperRGB = parseRGB(m.background);
  const { canvas: textLayer } = drawTextLayer(m, text, dpr);

  const canvas = document.createElement('canvas');
  canvas.className = 'burn-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  canvas.style.left = `${m.left}px`;
  canvas.style.top = `${m.top}px`;
  canvas.style.width = `${W}px`;
  canvas.style.height = `${H}px`;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const paintPaper = (textAlpha = 1) => {
    ctx.globalAlpha = 1;
    ctx.fillStyle = m.background;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = textAlpha;
    ctx.drawImage(textLayer, 0, 0, W, H);
    ctx.globalAlpha = 1;
  };
  paintPaper();
  paper.appendChild(canvas); // drawn before the text box is emptied, so nothing flickers

  // Wipes every pixel copy of the words when the burn is over.
  let low = null;
  let img = null;
  const cleanUp = () => {
    canvas.remove();
    for (const c of [canvas, textLayer, low]) if (c) { c.width = 0; c.height = 0; }
    if (img) img.data.fill(0);
  };

  // Gentle version for people who turned on "Reduce motion": the words just fade out in steps.
  if (reducedMotion) {
    return new Promise((resolve) => {
      const steps = [0.66, 0.33, 0];
      let i = 0;
      onProgress(0);
      const timer = setInterval(() => {
        paintPaper(steps[i]);
        i++;
        onProgress(Math.round((i / steps.length) * 100));
        if (i === steps.length) {
          clearInterval(timer);
          setTimeout(() => { cleanUp(); resolve(); }, 250);
        }
      }, 350);
    });
  }

  const cols = Math.ceil(W / CELL);
  const rows = Math.ceil(H / CELL);
  const n = cols * rows;
  const heat = new Uint8Array(n);
  const burnedAt = new Float32Array(n).fill(-1);
  const seed = new Float32Array(n);
  for (let i = 0; i < n; i++) seed[i] = Math.random();
  const colTop = new Int32Array(cols).fill(rows); // highest burned row per column
  const front = new Float32Array(cols);
  const jitter = new Float32Array(cols);
  for (let x = 0; x < cols; x++) jitter[x] = Math.random() * 2 - 1;

  low = document.createElement('canvas');
  low.width = cols;
  low.height = rows;
  const lctx = low.getContext('2d');
  img = lctx.createImageData(cols, rows);
  const px = img.data;

  // Flames reach roughly half the box height, whatever its size.
  const decay = Math.min(2.5, Math.max(0.45, MAX_HEAT / Math.max(12, rows * 0.55)));
  const decayInt = Math.floor(decay);
  const decayFrac = decay - decayInt;
  const amp = Math.min(5, 1.5 + rows * 0.05);
  const p1 = Math.random() * Math.PI * 2;
  const p2 = Math.random() * Math.PI * 2;
  const startRow = rows + amp + 2;
  const endRow = -amp - 3;
  const baseAt = (t) => {
    const p = Math.min(1, t / FRONT_SECONDS);
    const eased = 0.5 * p + 0.5 * p * p * (3 - 2 * p);
    return startRow + (endRow - startRow) * eased;
  };

  let phase = 'front';
  let outStart = 0;
  let dissolveStart = 0;

  function simulate(t) {
    // 1. Flames rise: each cell takes the heat from below, cooled a little, nudged sideways.
    for (let x = 0; x < cols; x++) {
      for (let y = 1; y < rows; y++) {
        const src = y * cols + x;
        const v = heat[src];
        if (v === 0) { heat[src - cols] = 0; continue; }
        const r = (Math.random() * 3) | 0;
        let dx = x - r + 1;
        if (dx < 0) dx = 0; else if (dx >= cols) dx = cols - 1;
        const d = decayInt + (Math.random() < decayFrac ? 1 : 0);
        heat[(y - 1) * cols + dx] = v > d ? v - d : 0;
      }
    }

    // 2. Move the burn front, mark burned cells and feed the flames along the front.
    const base = baseAt(t);
    const feeding = phase === 'front';
    for (let x = 0; x < cols; x++) {
      const f = base
        + amp * (0.6 * Math.sin(x * 0.35 + p1 + t * 2.1) + 0.4 * Math.sin(x * 0.13 + p2 - t * 1.3))
        + jitter[x] * 0.8;
      front[x] = f;

      const bottom = (rows - 1) * cols + x; // the bottom row is never refilled, so cool it down
      heat[bottom] = heat[bottom] > 3 ? heat[bottom] - 3 : 0;

      const fy = Math.max(0, Math.floor(f));
      if (fy < colTop[x]) {
        for (let y = fy; y < colTop[x]; y++) burnedAt[y * cols + x] = t;
        colTop[x] = fy;
      }
      if (feeding && fy < rows) {
        const end = Math.min(rows, fy + 2);
        for (let y = fy; y < end; y++) heat[y * cols + x] = MAX_HEAT - ((Math.random() * 5) | 0);
      }
    }

    // 3. Phases: fire climbing → last flames dying → ash dissolving → done.
    if (phase === 'front' && t >= FRONT_SECONDS) {
      phase = 'out';
      outStart = t;
      for (let x = 0; x < cols; x++) { // make sure every cell is burned
        for (let y = 0; y < colTop[x]; y++) burnedAt[y * cols + x] = t;
        colTop[x] = 0;
      }
    }
    if (phase === 'out') {
      let burning = false;
      for (let i = 0; i < n; i++) if (heat[i]) { burning = true; break; }
      if (!burning || t - outStart > OUT_MAX_SECONDS) {
        phase = 'dissolve';
        dissolveStart = t;
        heat.fill(0);
      }
    }
    if (phase === 'dissolve' && t - dissolveStart >= DISSOLVE_SECONDS) phase = 'done';
  }

  function progressAt(t) {
    if (phase === 'front') return Math.floor(85 * Math.min(1, t / FRONT_SECONDS));
    if (phase === 'out') return Math.min(98, 85 + Math.floor((14 * (t - outStart)) / OUT_MAX_SECONDS));
    return 99; // every good old progress bar waits at 99%
  }

  function render(t) {
    const dissolve = phase === 'dissolve' ? (t - dissolveStart) / DISSOLVE_SECONDS : -1;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        const o = i * 4;
        let r = 0, g = 0, b = 0, a = 0;

        if (dissolve >= 0 && seed[i] < dissolve) {
          [r, g, b] = paperRGB;
          a = 255;
        } else {
          const bt = burnedAt[i];
          if (bt >= 0) {
            // Charred paper with a checkerboard dither, plus embers that flicker and fade.
            const age = t - bt;
            const c = (x + y) & 1 ? CHAR_A : CHAR_B;
            r = c[0]; g = c[1]; b = c[2]; a = 255;
            if (age < 1.4 && seed[i] > 0.6 + age * 0.28) {
              if (Math.sin(t * 18 + seed[i] * 40) > 0) { r = 255; g = 140; b = 30; }
              else { r = 190; g = 50; b = 12; }
            }
          } else {
            // Brown scorch band just above the fire.
            const d = front[x] - y;
            if (d > 0 && d < 4) {
              r = SCORCH[0]; g = SCORCH[1]; b = SCORCH[2];
              a = d < 1.5 ? 150 : d < 3 ? 90 : 40;
            }
          }
          const h = heat[i];
          if (h) {
            const p = PALETTE[h];
            if (a === 0) { r = p[0]; g = p[1]; b = p[2]; a = p[3]; }
            else {
              const k = p[3] / 255;
              r += (p[0] - r) * k; g += (p[1] - g) * k; b += (p[2] - b) * k;
              a = Math.max(a, p[3]);
            }
          }
        }
        px[o] = r; px[o + 1] = g; px[o + 2] = b; px[o + 3] = a;
      }
    }
    lctx.putImageData(img, 0, 0);
    paintPaper();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(low, 0, 0, cols * CELL, rows * CELL);
  }

  return new Promise((resolve) => {
    let last = performance.now();
    let acc = 0;
    let t = 0;
    let shown = -1;
    onProgress(0);

    function frame(now) {
      acc += Math.min(250, now - last);
      last = now;
      let stepped = false;
      while (acc >= STEP_MS && phase !== 'done') {
        acc -= STEP_MS;
        t += STEP_MS / 1000;
        simulate(t);
        stepped = true;
      }
      if (stepped) {
        render(t);
        const p = progressAt(t);
        if (p !== shown) { shown = p; onProgress(p); }
      }
      if (phase === 'done') {
        onProgress(100);
        cleanUp();
        resolve();
        return;
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
}
