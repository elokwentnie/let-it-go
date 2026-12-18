// The modern burn: the words themselves catch fire, glow, and crumble into embers and ash.
//
// Privacy: by the time this runs the text box has already been emptied. This file only ever
// sees a canvas of pixels (a picture of the words), never the text. When the animation ends,
// every pixel buffer is wiped and the canvas is removed. Nothing is stored or sent anywhere.
//
// How it works, in short:
//   1. Find every visible pixel of the words in the picture.
//   2. Give each pixel an "ignition time": a fire front spreads from a spot below the words,
//      and smooth random noise makes its edge ragged, like real burning paper.
//   3. Every frame, pixels close to their ignition time are recoloured: the ink heats up
//      (red, orange, yellow-white), then crumbles away. Some of them turn into particles:
//      embers that glow, cool down to grey ash and drift upward on a warm, wobbly draft.
//   4. A soft glow (dark mode) or a brown scorch (light mode) follows the fire front.

import { parseRGB } from './text-layout.js';

const PRE = 0.5;          // seconds a pixel heats up before it catches
const BURN = 0.32;        // seconds a pixel takes to crumble once it caught
const START_DELAY = 0.08; // a breath before the first spark
const NOISE_AMOUNT = 0.38; // how ragged the fire front is (0 = smooth circle)
const MAX_AREA = 4e6;     // most device pixels we are willing to animate

// Space around the text box the canvas also covers, so ash can rise above the words.
const PAD = { x: 32, top: 220, bottom: 24 };

/**
 * Burns a picture of the words.
 * @param {object} o
 * @param {HTMLElement} o.host       positioned element the canvas is placed in (#m-paper)
 * @param {object} o.m               measurements from measureTextarea()
 * @param {HTMLCanvasElement} o.words picture of the words from drawTextLayer()
 * @param {number} o.dpr             device pixel ratio the picture was drawn at
 * @param {boolean} o.dark           dark colour scheme (additive glow) or light (scorch)
 * @param {boolean} o.reduce         reduced motion: no fire, the words just fade out
 * @param {Function} o.onDone        called once, when everything has disappeared
 * @returns {{ cancel(): void }}
 */
export function burnWords({ host, m, words, dpr, dark, reduce, onDone }) {
  const pad = reduce ? { x: 0, top: 0, bottom: 0 } : PAD;
  const cssW = m.width + pad.x * 2;
  const cssH = m.height + pad.top + pad.bottom;

  const canvas = document.createElement('canvas');
  canvas.className = 'burn-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.width = Math.max(1, Math.round(cssW * dpr));
  canvas.height = Math.max(1, Math.round(cssH * dpr));
  canvas.style.left = `${m.left - pad.x}px`;
  canvas.style.top = `${m.top - pad.top}px`;
  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  host.appendChild(canvas);
  const ctx = canvas.getContext('2d');

  let raf = 0;
  let timer = 0;
  let finished = false;
  const wipers = []; // functions that zero out pixel buffers at the end

  function finish(callDone) {
    if (finished) return;
    finished = true;
    cancelAnimationFrame(raf);
    clearTimeout(timer);
    for (const wipe of wipers) wipe();
    // Shrinking a canvas to 0x0 throws its pixels away.
    words.width = 0;
    words.height = 0;
    canvas.width = 0;
    canvas.height = 0;
    canvas.remove();
    if (callDone) onDone();
  }

  // ---------- Reduced motion: a quiet fade, nothing moves. ----------
  if (reduce) {
    ctx.drawImage(words, 0, 0);
    canvas.style.transition = 'opacity 1s ease';
    canvas.style.opacity = '1';
    raf = requestAnimationFrame(() => {
      raf = requestAnimationFrame(() => { canvas.style.opacity = '0'; });
    });
    timer = setTimeout(() => finish(true), 1050);
    return { cancel: () => finish(false) };
  }

  // ---------- 1. Find the pixels of the words. ----------
  const W = words.width;
  const H = words.height;
  const src = words.getContext('2d').getImageData(0, 0, W, H);
  const sd = src.data;
  wipers.push(() => sd.fill(0));

  let x0 = W, y0 = H, x1 = -1, y1 = -1, n = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0, i = y * W * 4 + 3; x < W; x++, i += 4) {
      if (sd[i] > 8) {
        n++;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (n === 0) {
    // Nothing visible to burn (for example only spaces): finish on the next frame.
    raf = requestAnimationFrame(() => finish(true));
    return { cancel: () => finish(false) };
  }

  const bw = x1 - x0 + 1;
  const bh = y1 - y0 + 1;
  const textColor = parseRGB(m.color, dark ? [237, 230, 221] : [42, 36, 32]);

  // The picture of the words we redraw every frame (just the box around the text).
  const layer = document.createElement('canvas');
  layer.width = bw;
  layer.height = bh;
  const lctx = layer.getContext('2d');
  const out = lctx.createImageData(bw, bh);
  const od = out.data;
  wipers.push(() => { od.fill(0); layer.width = 0; layer.height = 0; });

  const pix = new Uint32Array(n);   // pixel index inside the box
  const alpha0 = new Uint8Array(n); // original coverage (anti-aliasing)
  const ign = new Float32Array(n);  // ignition time in seconds
  const cell = new Uint32Array(n);  // which glow cell the pixel belongs to
  const state = new Uint8Array(n);  // 0 = ink, 1 = caught fire, 2 = gone
  wipers.push(() => { alpha0.fill(0); pix.fill(0); });

  // Glow grid: coarse cells (about 5 CSS px) with a margin so the glow can spill outward.
  const G = Math.max(2, Math.round(5 * dpr));
  const M = 6;
  const gw = Math.ceil(bw / G) + M * 2;
  const gh = Math.ceil(bh / G) + M * 2;

  {
    let k = 0;
    for (let y = 0; y < bh; y++) {
      for (let x = 0; x < bw; x++) {
        const si = ((y + y0) * W + (x + x0)) * 4;
        const a = sd[si + 3];
        if (a <= 8) continue;
        const oi = (y * bw + x) * 4;
        od[oi] = sd[si]; od[oi + 1] = sd[si + 1]; od[oi + 2] = sd[si + 2]; od[oi + 3] = a;
        pix[k] = y * bw + x;
        alpha0[k] = a;
        cell[k] = ((y / G | 0) + M) * gw + ((x / G | 0) + M);
        k++;
      }
    }
  }
  // The full-size copy is no longer needed.
  sd.fill(0);

  // ---------- 2. When does each pixel catch fire? ----------
  const bwCss = bw / dpr;
  const bhCss = bh / dpr;
  const sweep = clamp(1.5 + (bhCss + bwCss * 0.3) / 600, 1.8, 3.0);

  // Where the fire starts: just below the words, at a random spot. Big notes get a second
  // (and third) spark a little later, so the fire doesn't take ages to cross them.
  const origins = [{ x: x0 + Math.random() * bw, y: y1 + bh * 0.12 + 6 * dpr, delay: 0 }];
  if (bhCss > 260) origins.push({ x: x0 + Math.random() * bw, y: y0 + bh * (0.35 + Math.random() * 0.2), delay: bh * 0.3 });
  if (bhCss > 600) origins.push({ x: x0 + Math.random() * bw, y: y0 + bh * (0.05 + Math.random() * 0.2), delay: bh * 0.45 });

  // Smooth noise sampled on the glow grid, then blended per pixel.
  const noiseAt = makeNoise();
  const ng = new Float32Array((gw + 1) * (gh + 1));
  {
    let lo = Infinity, hi = -Infinity;
    for (let gy = 0; gy <= gh; gy++) {
      for (let gx = 0; gx <= gw; gx++) {
        const X = ((gx - M) * G) / dpr; // CSS px
        const Y = ((gy - M) * G) / dpr;
        const v = noiseAt(X / 70, Y / 70) * 0.55 + noiseAt(X / 34, Y / 34) * 0.3 + noiseAt(X / 16, Y / 16) * 0.15;
        ng[gy * (gw + 1) + gx] = v;
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
    }
    const span = hi - lo || 1;
    for (let i = 0; i < ng.length; i++) ng[i] = (ng[i] - lo) / span;
  }

  let dmin = Infinity, dmax = -Infinity;
  for (let k = 0; k < n; k++) {
    const x = (pix[k] % bw) + x0;
    const y = (pix[k] / bw | 0) + y0;
    let d = Infinity;
    for (const o of origins) {
      // Squashed sideways, so the front is a wide arc that climbs up through the lines.
      const v = Math.hypot((x - o.x) * 0.6, y - o.y) + o.delay;
      if (v < d) d = v;
    }
    ign[k] = d;
    if (d < dmin) dmin = d;
    if (d > dmax) dmax = d;
  }
  const dspan = dmax - dmin || 1;
  let tLast = 0;
  for (let k = 0; k < n; k++) {
    const bx = pix[k] % bw;
    const by = pix[k] / bw | 0;
    // Bilinear sample of the noise grid.
    const fx = bx / G + M, fy = by / G + M;
    const ix = fx | 0, iy = fy | 0, tx = fx - ix, ty = fy - iy;
    const r0 = iy * (gw + 1) + ix, r1 = r0 + gw + 1;
    const nz = (ng[r0] * (1 - tx) + ng[r0 + 1] * tx) * (1 - ty) + (ng[r1] * (1 - tx) + ng[r1 + 1] * tx) * ty;
    const front = ((ign[k] - dmin) / dspan) * (1 - NOISE_AMOUNT) + nz * NOISE_AMOUNT;
    // A pinch of per-pixel randomness makes the letters crumble instead of melting.
    ign[k] = START_DELAY + PRE + front * sweep + Math.random() * 0.06;
    if (ign[k] > tLast) tLast = ign[k];
  }
  const tEnd = tLast + BURN;

  // ---------- Colours ----------
  // Heat ramp, from barely warm (0) to white-hot (1).
  const ramp = dark
    ? buildRamp([[0, [90, 18, 8]], [0.35, [190, 44, 14]], [0.65, [255, 118, 28]], [0.85, [255, 188, 80]], [1, [255, 240, 205]]])
    : buildRamp([[0, [70, 40, 30]], [0.45, [122, 44, 14]], [0.75, [205, 88, 22]], [1, [242, 146, 52]]]);
  const charColor = dark ? [40, 22, 16] : [58, 48, 44]; // what a crumbling pixel cools to

  // ---------- Particles: embers that cool to ash ----------
  const coarse = matchMedia('(pointer: coarse)').matches;
  const CAP = coarse ? 4500 : 8000;
  const spawnChance = Math.min(1, (CAP * 0.95) / n);
  const P = {
    x: new Float32Array(CAP), y: new Float32Array(CAP),
    vx: new Float32Array(CAP), vy: new Float32Array(CAP),
    age: new Float32Array(CAP), life: new Float32Array(CAP),
    size: new Float32Array(CAP), seed: new Float32Array(CAP),
  };
  let count = 0;
  const offX = pad.x + x0 / dpr; // CSS px from canvas edge to the box around the words
  const offY = pad.top + y0 / dpr;

  function spawn(k) {
    if (count >= CAP) return;
    const i = count++;
    P.x[i] = offX + (pix[k] % bw) / dpr + (Math.random() - 0.5);
    P.y[i] = offY + (pix[k] / bw | 0) / dpr + (Math.random() - 0.5);
    P.vx[i] = (Math.random() - 0.5) * 24;
    P.vy[i] = -(8 + Math.random() * 30);
    P.age[i] = 0;
    P.life[i] = dark ? 0.9 + Math.random() * 1.3 : 0.8 + Math.random() * 1.1;
    P.size[i] = (dark ? 0.9 : 0.8) + Math.random() * 1.5;
    P.seed[i] = Math.random();
  }

  // Particle colours, pre-made per stage of life so drawing stays cheap.
  const EMBER_PART = dark ? 0.35 : 0.2; // share of a particle's life spent glowing
  const STEPS = 16;
  const emberStyles = [];
  const ashStyles = [];
  for (let s = 0; s < STEPS; s++) {
    const f = s / (STEPS - 1);
    if (dark) {
      const c = rampAt(ramp, 1 - f * 0.75);
      emberStyles.push(`rgb(${c[0]},${c[1]},${c[2]})`);
      ashStyles.push(`rgba(128,118,110,${(0.6 * Math.pow(1 - f, 1.2)).toFixed(3)})`);
    } else {
      const c = mix([232, 118, 40], [120, 48, 22], f);
      emberStyles.push(`rgba(${c[0]},${c[1]},${c[2]},0.95)`);
      const a = mix([70, 62, 57], [150, 142, 135], f);
      ashStyles.push(`rgba(${a[0]},${a[1]},${a[2]},${(0.75 * Math.pow(1 - f, 1.1)).toFixed(3)})`);
    }
  }
  const emberPaths = new Array(STEPS);
  const ashPaths = new Array(STEPS);

  // ---------- Glow / scorch buffers ----------
  const heat = new Float32Array(gw * gh);
  const tmp = new Float32Array(gw * gh);
  const scorch = new Float32Array(gw * gh); // light mode: browning that fades slowly
  const glow = document.createElement('canvas');
  glow.width = gw;
  glow.height = gh;
  const gctx = glow.getContext('2d');
  const gimg = gctx.createImageData(gw, gh);
  const gd = gimg.data;
  const cellArea = G * G;

  // ---------- 3. The animation loop ----------
  let t = 0;
  let last = performance.now();

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); // cap: no jump after a hidden tab
    last = now;
    t += dt;

    // Recolour pixels near the fire front.
    heat.fill(0);
    const [tr, tg, tb] = textColor;
    for (let k = 0; k < n; k++) {
      const s = state[k];
      if (s === 2) continue;
      const u = t - ign[k];
      if (u < -PRE) continue; // fire hasn't reached this pixel yet
      const o = pix[k] * 4;
      if (u >= BURN) { od[o + 3] = 0; state[k] = 2; continue; }

      const a = alpha0[k];
      let r, g, b, al, w;
      if (u < 0) {
        // Heating up: ink turns red, orange, then almost white.
        const h = 1 + u / PRE;
        const e = h * h * (3 - 2 * h);
        const ri = (h * 255 | 0) * 3;
        r = tr + (ramp[ri] - tr) * e;
        g = tg + (ramp[ri + 1] - tg) * e;
        b = tb + (ramp[ri + 2] - tb) * e;
        al = a;
        w = h * h;
      } else {
        // Caught: the pixel cools and crumbles away; some of it flies off as an ember.
        if (s === 0) {
          state[k] = 1;
          if (Math.random() < spawnChance) spawn(k);
        }
        const q = u / BURN;
        const ri = ((1 - q) * 255 | 0) * 3;
        r = ramp[ri] + (charColor[0] - ramp[ri]) * q;
        g = ramp[ri + 1] + (charColor[1] - ramp[ri + 1]) * q;
        b = ramp[ri + 2] + (charColor[2] - ramp[ri + 2]) * q;
        al = a * Math.pow(1 - q, 1.3);
        w = (1 - q) * (1 - q);
      }
      od[o] = r; od[o + 1] = g; od[o + 2] = b; od[o + 3] = al;
      heat[cell[k]] += w * (a / 255);
    }
    lctx.putImageData(out, 0, 0);

    // Soft glow: blur the heat a little and turn it into colour.
    boxBlur(heat, tmp, gw, gh, 2);
    boxBlur(heat, tmp, gw, gh, 2);
    const decay = Math.exp(-dt / 0.9);
    for (let c = 0, p = 0; c < heat.length; c++, p += 4) {
      const I = 1 - Math.exp(-heat[c] / (cellArea * 0.12));
      if (dark) {
        gd[p] = 255; gd[p + 1] = 90 + 130 * I; gd[p + 2] = 20 + 60 * I;
        gd[p + 3] = Math.min(1, I * 0.9) * 255;
      } else {
        const S = (scorch[c] = Math.max(scorch[c] * decay, I));
        const k = S > 0 ? I / S : 0; // 1 = fire right here, 0 = just a fading scorch mark
        gd[p] = 110 + 125 * k; gd[p + 1] = 62 + 58 * k; gd[p + 2] = 32 + 8 * k;
        gd[p + 3] = Math.max(I * 0.4, S * 0.2) * 255;
      }
    }
    gctx.putImageData(gimg, 0, 0);

    // Move particles: they rise faster as they go, wobble on a warm draft, slow down a bit.
    let alive = 0;
    for (let i = 0; i < count; i++) {
      P.age[i] += dt;
      if (P.age[i] >= P.life[i] || P.y[i] < -8) {
        // Remove by moving the last particle into this slot.
        count--;
        for (const key in P) P[key][i] = P[key][count];
        i--;
        continue;
      }
      const sd2 = P.seed[i];
      const ax = (Math.sin(P.y[i] * 0.045 + sd2 * 12 + t * 1.7) + 0.6 * Math.sin(P.x[i] * 0.03 - t * 1.1 + sd2 * 5)) * 38;
      const ay = -55 * (0.6 + sd2 * 0.8);
      const drag = 1 - 1.2 * dt;
      P.vx[i] = (P.vx[i] + ax * dt) * drag;
      P.vy[i] = (P.vy[i] + ay * dt) * drag;
      P.x[i] += P.vx[i] * dt;
      P.y[i] += P.vy[i] * dt;
      alive++;
    }

    draw();

    if (t >= tEnd && alive === 0) return finish(true);
    if (t > tEnd + 4) return finish(true); // safety net
    raf = requestAnimationFrame(frame);
  }

  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;

    const gx = offX - (M * G) / dpr;
    const gy = offY - (M * G) / dpr;
    const gW = (gw * G) / dpr;
    const gH = (gh * G) / dpr;

    if (!dark) ctx.drawImage(glow, gx, gy, gW, gH); // scorch sits under the letters
    ctx.drawImage(layer, offX, offY, bw / dpr, bh / dpr);
    if (dark) {
      ctx.globalCompositeOperation = 'lighter'; // light adds up: real glow
      ctx.drawImage(glow, gx, gy, gW, gH);
      ctx.globalCompositeOperation = 'source-over';
    }

    // Group particles by colour, then fill each group in one go.
    for (let s = 0; s < STEPS; s++) { emberPaths[s] = null; ashPaths[s] = null; }
    for (let i = 0; i < count; i++) {
      const f = P.age[i] / P.life[i];
      const size = P.size[i] * (1 - 0.4 * f);
      let paths, step;
      if (f < EMBER_PART) {
        paths = emberPaths;
        step = Math.min(STEPS - 1, (f / EMBER_PART) * STEPS | 0);
      } else {
        paths = ashPaths;
        step = Math.min(STEPS - 1, ((f - EMBER_PART) / (1 - EMBER_PART)) * STEPS | 0);
      }
      const path = paths[step] || (paths[step] = new Path2D());
      path.rect(P.x[i] - size / 2, P.y[i] - size / 2, size, size);
    }
    for (let s = 0; s < STEPS; s++) {
      if (!ashPaths[s]) continue;
      ctx.fillStyle = ashStyles[s];
      ctx.fill(ashPaths[s]);
    }
    if (dark) ctx.globalCompositeOperation = 'lighter';
    for (let s = 0; s < STEPS; s++) {
      if (!emberPaths[s]) continue;
      ctx.fillStyle = emberStyles[s];
      ctx.fill(emberPaths[s]);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  draw();
  raf = requestAnimationFrame((now) => { last = now; raf = requestAnimationFrame(frame); });
  return { cancel: () => finish(false) };
}

/** Picks a canvas resolution: sharp (up to 2x) but never more than MAX_AREA device pixels. */
export function burnPixelRatio(width, height) {
  let d = Math.min(window.devicePixelRatio || 1, 2);
  const area = Math.max(1, width * height);
  if (area * d * d > MAX_AREA) d = Math.max(1, Math.sqrt(MAX_AREA / area));
  return d;
}

// ---------- small helpers ----------

function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

function mix(a, b, t) {
  return [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t));
}

// 256-step colour lookup table from [position, [r, g, b]] stops.
function buildRamp(stops) {
  const lut = new Uint8ClampedArray(256 * 3);
  for (let i = 0; i < 256; i++) {
    const v = i / 255;
    let j = 0;
    while (j < stops.length - 2 && v > stops[j + 1][0]) j++;
    const [p0, c0] = stops[j];
    const [p1, c1] = stops[j + 1];
    const c = mix(c0, c1, clamp((v - p0) / (p1 - p0), 0, 1));
    lut.set(c, i * 3);
  }
  return lut;
}

function rampAt(lut, v) {
  const i = Math.round(clamp(v, 0, 1) * 255) * 3;
  return [lut[i], lut[i + 1], lut[i + 2]];
}

// Smooth "value noise": random values on a grid, blended smoothly in between. Returns 0..1.
function makeNoise() {
  const perm = new Uint8Array(512);
  const vals = new Float32Array(256);
  for (let i = 0; i < 256; i++) { perm[i] = i; vals[i] = Math.random(); }
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  for (let i = 0; i < 256; i++) perm[i + 256] = perm[i];
  const at = (ix, iy) => vals[perm[(ix & 255) + perm[iy & 255]]];
  const smooth = (f) => f * f * (3 - 2 * f);
  return (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y);
    const sx = smooth(x - ix), sy = smooth(y - iy);
    const a = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * sx;
    const b = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * sx;
    return a + (b - a) * sy;
  };
}

// In-place box blur (horizontal then vertical) of a w*h grid. Two passes look like a soft Gaussian.
function boxBlur(a, tmp, w, h, r) {
  const norm = 1 / (r * 2 + 1);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let d = -r; d <= r; d++) {
        const xx = x + d;
        if (xx >= 0 && xx < w) s += a[row + xx];
      }
      tmp[row + x] = s * norm;
    }
  }
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      let s = 0;
      for (let d = -r; d <= r; d++) {
        const yy = y + d;
        if (yy >= 0 && yy < h) s += tmp[yy * w + x];
      }
      a[y * w + x] = s * norm;
    }
  }
}
