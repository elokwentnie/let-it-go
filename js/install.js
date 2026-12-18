// "Install" support: lets people add Let It Go to their home screen, apps or dock.
// Installing is done entirely by the browser. Nothing is sent anywhere.
//
// - Chrome / Edge / Android: the browser offers its own install window, which we can open
//   with one tap (the "beforeinstallprompt" event).
// - iPhone / iPad, Safari on Mac, and other Android browsers don't allow that,
//   so we show short instructions instead.
// - Already installed (opened from the home screen)? The option is hidden.

let deferredPrompt = null; // the browser's install window, saved until the person asks for it
let installed = false;
const listeners = new Set();

const ua = navigator.userAgent;
const isIOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
const isAndroid = /Android/.test(ua);
const isMacSafari = /Macintosh/.test(ua) && !isIOS && /Safari/.test(ua)
  && !/Chrome|Chromium|CriOS|Edg|Firefox|FxiOS|OPR/.test(ua);

function isStandalone() {
  return installed
    || matchMedia('(display-mode: standalone)').matches
    || navigator.standalone === true; // iPhone home-screen apps
}

function state() {
  const canPrompt = !!deferredPrompt;
  return {
    available: !isStandalone() && (canPrompt || isIOS || isAndroid || isMacSafari),
    oneTap: canPrompt,
  };
}

function notify() {
  const s = state();
  listeners.forEach((fn) => fn(s));
}

addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); // don't show the browser's banner on its own; wait for our button
  deferredPrompt = e;
  notify();
});

addEventListener('appinstalled', () => {
  installed = true;
  deferredPrompt = null;
  notify();
});

matchMedia('(display-mode: standalone)').addEventListener?.('change', notify);

// Calls fn now and whenever installing becomes possible or not. fn gets { available, oneTap }.
export function onInstallChange(fn) {
  listeners.add(fn);
  fn(state());
}

// Opens the browser's install window, or returns instructions where that isn't possible.
// Resolves to { result: 'accepted' | 'dismissed' } or { result: 'instructions', title, steps }.
export async function install() {
  if (deferredPrompt) {
    const prompt = deferredPrompt;
    deferredPrompt = null; // the browser only lets each install window be used once
    prompt.prompt();
    const { outcome } = await prompt.userChoice;
    notify();
    return { result: outcome };
  }

  const title = 'To install Let It Go:';
  if (isIOS) {
    return { result: 'instructions', title, steps: 'Tap the Share button (the square with an arrow), then choose "Add to Home Screen".' };
  }
  if (isMacSafari) {
    return { result: 'instructions', title, steps: 'In the menu bar, choose File, then "Add to Dock".' };
  }
  return { result: 'instructions', title, steps: 'Open your browser\'s menu (⋮), then choose "Add to Home screen" or "Install app".' };
}
