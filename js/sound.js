// All sounds are generated in the browser with Web Audio: no audio files, nothing loaded.
// Sound is OFF by default and is not remembered between visits.
// iPhones mute these sounds in silent mode. That is on purpose: silent means silent.

let ac = null;

function audio() {
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ac = new AC();
  }
  // Not only 'suspended': iPhones also use 'interrupted' (after a call, a lock, another app).
  if (ac.state !== 'running') ac.resume().catch(() => {});
  return ac;
}

// After the page has been in the background, iPhones can leave the sound engine stuck and silent.
// Throw it away when the page is hidden; the next sound starts a fresh one.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden || !ac) return;
  ac.close().catch(() => {});
  ac = null;
});

function envelope(gain, t0, peak, attack, hold, release) {
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(peak, t0 + attack);
  gain.gain.setValueAtTime(peak, t0 + attack + hold);
  gain.gain.linearRampToValueAtTime(0.0001, t0 + attack + hold + release);
}

// Fills `d` with a fire-like crackle: low rumble plus random pops.
function fillCrackle(d, sr, { popsPerSecond, rumble, popMin, popMax }) {
  const len = d.length;
  let brown = 0;
  for (let i = 0; i < len; i++) {
    brown = (brown + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    d[i] = brown * rumble;
  }
  const pops = Math.floor((len / sr) * popsPerSecond);
  for (let p = 0; p < pops; p++) {
    const at = Math.floor(Math.random() * len);
    const plen = popMin + Math.floor(Math.random() * (popMax - popMin));
    const amp = 0.15 + Math.random() * 0.6;
    for (let j = 0; j < plen && at + j < len; j++) {
      const k = 1 - j / plen;
      d[at + j] += (Math.random() * 2 - 1) * amp * k * k;
    }
  }
}

export const sound = {
  enabled: false,

  toggle() {
    this.enabled = !this.enabled;
    if (this.enabled) audio(); // must start inside the click that turned it on
    return this.enabled;
  },

  // Short UI sounds. Retro: 'ding' / 'warn' (square-wave beeps). Modern: 'soft' (gentle chime).
  beep(kind = 'ding') {
    if (!this.enabled) return;
    const c = audio();
    if (!c) return;
    const now = c.currentTime;

    if (kind === 'soft') {
      for (const [f, at] of [[523.25, 0], [783.99, 0.09]]) {
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = 'sine';
        o.frequency.value = f;
        envelope(g, now + at, 0.14, 0.02, 0.05, 0.9);
        o.connect(g).connect(c.destination);
        o.start(now + at);
        o.stop(now + at + 1.1);
      }
      return;
    }

    const notes = kind === 'warn'
      ? [[523, 0, 0.09], [392, 0.1, 0.14]]
      : [[784, 0, 0.07], [1047, 0.08, 0.12]];
    for (const [f, at, len] of notes) {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'square';
      o.frequency.value = f;
      envelope(g, now + at, 0.08, 0.005, len - 0.03, 0.02);
      o.connect(g).connect(c.destination);
      o.start(now + at);
      o.stop(now + at + len + 0.03);
    }
  },

  // Fire crackle while burning. style: 'retro' (crunchy 8-bit) or 'modern' (soft, natural).
  // Returns { stop() } or null when sound is off.
  crackle(style = 'retro', seconds = 8) {
    if (!this.enabled) return null;
    const c = audio();
    if (!c) return null;

    const sr = c.sampleRate;
    const buf = c.createBuffer(1, Math.floor(seconds * sr), sr);
    const d = buf.getChannelData(0);
    const src = c.createBufferSource();
    src.buffer = buf;
    const g = c.createGain();
    const now = c.currentTime;

    if (style === 'retro') {
      fillCrackle(d, sr, { popsPerSecond: 45, rumble: 2.5, popMin: 80, popMax: 900 });
      // 8-bit feel: hold every 4th sample and squash to a few volume steps.
      for (let i = 0; i < d.length; i++) {
        const v = Math.max(-1, Math.min(1, d[i - (i % 4)]));
        d[i] = Math.round(v * 12) / 12;
      }
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.65, now + 0.4);
      src.connect(g).connect(c.destination);
    } else {
      fillCrackle(d, sr, { popsPerSecond: 28, rumble: 4, popMin: 40, popMax: 400 });
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2400;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.6, now + 0.8);
      src.connect(lp).connect(g).connect(c.destination);
    }
    src.start(now);

    let stopped = false;
    return {
      stop(fade = 0.5) {
        if (stopped) return;
        stopped = true;
        const t = c.currentTime;
        g.gain.cancelScheduledValues(t);
        g.gain.setValueAtTime(Math.max(g.gain.value, 0.0001), t);
        g.gain.linearRampToValueAtTime(0.0001, t + fade);
        src.stop(t + fade + 0.05);
      },
    };
  },
};
