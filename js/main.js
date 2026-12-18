// Starts the site: sets up both designs and shows the remembered one.
//
// Each design module exports init(api) and returns { activate(), deactivate() }.
// api = { sound, about, switchTo(era) }
//   sound    - shared sound object (off by default, see sound.js)
//   about    - the shared "why / FAQ" article; the active design moves it into its own slot
//   switchTo - call with 'retro' or 'modern' to change design (remembered on this device)

import { getEra, saveEra } from './era.js';
import { sound } from './sound.js';
import { initRetro } from './retro.js';
import { initModern } from './modern.js';

const about = document.getElementById('about');
const themeMeta = document.querySelector('meta[name="theme-color"]');

let current = null;
const api = { sound, about, switchTo };
const designs = {
  retro: initRetro(api),
  modern: initModern(api),
};

function activate(era) {
  if (current) designs[current].deactivate();
  current = era;
  document.documentElement.dataset.era = era;
  designs[era].activate();
  updateThemeColor();
}

function switchTo(era) {
  if (era !== 'retro' && era !== 'modern') return;
  saveEra(era);
  if (era !== current) activate(era);
}

function updateThemeColor() {
  const root = document.getElementById(current);
  if (root && themeMeta) themeMeta.content = getComputedStyle(root).backgroundColor;
}

matchMedia('(prefers-color-scheme: dark)').addEventListener('change', updateThemeColor);

activate(getEra());

// Offline support: lets the page open and work with no internet after the first visit.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => { /* offline mode is a bonus, not required */ });
}
