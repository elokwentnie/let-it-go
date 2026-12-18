// "Add to Home Screen" support: lets people keep Let It Go on their home screen, apps or dock.
// Adding is done entirely by the browser. Nothing is sent anywhere.
//
// - Chrome / Edge / Android: the browser offers its own install window, which we can open
//   with one tap (the "beforeinstallprompt" event).
// - iPhone / iPad, Safari on Mac, and other Android browsers don't allow that (only the
//   person can do it, from the browser's own menu), so we show short step-by-step instructions.
// - Already added (opened from the home screen)? The option is hidden.

let deferredPrompt = null; // the browser's install window, saved until the person asks for it
let installed = false;
const listeners = new Set();

const ua = navigator.userAgent;
const isIOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
const isAndroid = /Android/.test(ua);
const isMacSafari = /Macintosh/.test(ua) && !isIOS && /Safari/.test(ua)
  && !/Chrome|Chromium|CriOS|Edg|Firefox|FxiOS|OPR/.test(ua);
const isPhoneOrTablet = isIOS || isAndroid;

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
    // What to call it: phones say "home screen", computers say "install".
    label: isPhoneOrTablet ? 'Add to Home Screen' : isMacSafari ? 'Add to Dock' : 'Install app',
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

// A step as plain text, without the picture markers.
export function stepText(step) {
  return step.replace(/\s*\{(share|add)\}/g, '');
}

// Calls fn now and whenever adding becomes possible or not. fn gets { available, oneTap, label }.
export function onInstallChange(fn) {
  listeners.add(fn);
  fn(state());
}

// Opens the browser's install window, or returns instructions where that isn't possible.
// Steps may contain {share} / {add}: places for a picture of that button (see stepText).
// Resolves to { result: 'accepted' | 'dismissed' }
//          or { result: 'instructions', title, note, sections: [{ heading, steps: [...] }, ...] }.
export async function install() {
  if (deferredPrompt) {
    const prompt = deferredPrompt;
    deferredPrompt = null; // the browser only lets each install window be used once
    prompt.prompt();
    const { outcome } = await prompt.userChoice;
    notify();
    return { result: outcome };
  }

  // The device guess can be wrong, so always show both phone types; the likely one comes first.
  // {share} and {add} mark where a picture of Safari's button can go.
  const iphone = {
    heading: 'On iPhone or iPad',
    steps: [
      'In Safari, tap the Share button {share} (on newer iPhones, tap ••• first).',
      'Scroll down and tap "Add to Home Screen" {add}.',
      'Tap "Add".',
    ],
  };
  const android = {
    heading: 'On Android',
    steps: [
      'Open the browser menu (⋮ in Chrome, top right).',
      'Tap "Add to Home screen" or "Install app", then "Add" or "Install".',
    ],
  };
  const mac = {
    heading: 'On a Mac (Safari)',
    steps: ['In the menu bar at the top, choose File.', 'Choose "Add to Dock".'],
  };
  const sections = isMacSafari ? [mac, iphone, android]
    : isAndroid ? [android, iphone]
    : [iphone, android];
  return {
    result: 'instructions',
    title: 'Add Let It Go to your Home Screen',
    note: 'It then opens like an app, even without internet.',
    sections,
  };
}
