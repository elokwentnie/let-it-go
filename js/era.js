// Which design is showing, and remembering it on this device.
const KEY = 'letitgo-design';

export function getEra() {
  return document.documentElement.dataset.era === 'modern' ? 'modern' : 'retro';
}

export function saveEra(era) {
  try { localStorage.setItem(KEY, era); } catch { /* storage blocked: nothing to do */ }
}
