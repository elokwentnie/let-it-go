// The modern design ("now"): a calm page where your words catch fire and crumble away.
//
// Privacy, in this file:
//   - When you press "Burn it", the words are copied onto a canvas as pixels, and the text
//     box is emptied in the very next line. The text box is then swapped for a fresh, empty
//     copy, so the browser's undo (Ctrl/Cmd+Z) has nothing to bring back.
//   - Nothing is stored (no cookies, no storage) and nothing is sent (no network requests).
//   - Leaving the page (pagehide) empties the text box.

import { measureTextarea, drawTextLayer } from './text-layout.js';
import { burnWords, burnPixelRatio } from './modern-burn.js';
import { onInstallChange, install } from './install.js';

const ICON_SOUND_ON = `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6"/><path d="M18 6.5a7.5 7.5 0 0 1 0 11"/></svg>`;
const ICON_SOUND_OFF = `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>`;

const GONE_HOLD = 2000; // ms "It's gone." stays visible
const FADE = 700;       // ms for fades (keep in step with modern.css)

export function initModern({ sound, about, switchTo }) {
  const root = document.getElementById('modern');
  const paper = document.getElementById('m-paper');
  const burnBtn = document.getElementById('m-burn');
  const gone = document.getElementById('m-gone');
  const soundBtn = document.getElementById('m-sound');
  const aboutSlot = document.getElementById('modern-about-slot');
  const hint = document.getElementById('m-hint');
  let note = document.getElementById('m-note'); // replaced by a fresh copy after each burn

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const darkScheme = matchMedia('(prefers-color-scheme: dark)');
  // A mouse or trackpad: safe to put the cursor in the text box (no phone keyboard pops up).
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');

  let burning = false; // from "Burn it" until the text box is ready again
  let burn = null;     // the running animation, if any
  let crackle = null;  // the running fire sound, if any
  let timers = [];

  function later(fn, ms) {
    const id = setTimeout(() => { timers = timers.filter((t) => t !== id); fn(); }, ms);
    timers.push(id);
  }

  // ---------- Burn button ----------
  function updateBurnButton() {
    burnBtn.disabled = burning || note.value.trim() === '';
  }

  // Show the right shortcut on Apple keyboards.
  if (hint && /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent)) {
    hint.innerHTML = '<kbd>&#8984;</kbd> + <kbd>Return</kbd> also burns it';
  }

  // Input events bubble, so listening on the paper keeps working after the text box is swapped.
  paper.addEventListener('input', updateBurnButton);
  paper.addEventListener('keydown', (e) => {
    if (e.target === note && e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      startBurn();
    }
  });
  burnBtn.addEventListener('click', startBurn);

  function startBurn() {
    if (burning || note.value.trim() === '') return;
    burning = true;
    const hadFocus = document.activeElement === note || document.activeElement === burnBtn;

    // 1. Copy what the text box shows onto a canvas. This reads its size and scroll
    //    position, so it has to happen before the text box is emptied.
    const m = measureTextarea(note);
    const dpr = burnPixelRatio(m.width, m.height);
    const { canvas: words } = drawTextLayer(m, note.value, dpr);

    // 2. Empty the text box straight away. From here on the words exist only as pixels.
    note.value = '';
    replaceTextBox();

    note.readOnly = true;
    paper.classList.add('is-burning'); // hides the placeholder while the words burn
    updateBurnButton();
    // Keep keyboard focus in a sensible place. With a mouse/trackpad: the text box.
    // On touch screens: the writing area itself, so no phone keyboard pops up.
    if (hadFocus) (finePointer.matches ? note : paper).focus({ preventScroll: true });

    // 3. Burn the picture of the words.
    crackle = sound.crackle('modern');
    try {
      burn = burnWords({
        host: paper,
        m,
        words,
        dpr,
        dark: darkScheme.matches,
        reduce: reducedMotion.matches,
        onDone: showGone,
      });
    } catch {
      // Drawing failed (for example the browser ran out of canvas memory).
      // The words are already gone from the text box, so just finish normally.
      paper.querySelectorAll('canvas').forEach((c) => { c.width = 0; c.height = 0; c.remove(); });
      showGone();
    }
  }

  // Swaps the text box for an identical, empty one. The old one (and its undo history) is dropped.
  function replaceTextBox() {
    const fresh = note.cloneNode(false);
    fresh.value = '';
    note.replaceWith(fresh);
    note = fresh;
  }

  function showGone() {
    burn = null;
    crackle?.stop();
    crackle = null;
    gone.textContent = "It's gone.";
    gone.classList.add('is-visible');
    sound.beep('soft');
    later(() => {
      gone.classList.remove('is-visible');
      later(ready, FADE);
    }, GONE_HOLD);
  }

  // Back to an empty, writable text box.
  function ready() {
    gone.textContent = '';
    gone.classList.remove('is-visible');
    paper.classList.remove('is-burning');
    note.readOnly = false;
    burning = false;
    updateBurnButton();
  }

  // Stops everything at once (switching design, leaving the page).
  function stopAll() {
    timers.forEach(clearTimeout);
    timers = [];
    burn?.cancel();
    burn = null;
    crackle?.stop(0.15);
    crackle = null;
    if (burning) ready();
  }

  // ---------- Sound ----------
  function syncSound() {
    const on = sound.enabled;
    soundBtn.setAttribute('aria-pressed', String(on));
    soundBtn.setAttribute('aria-label', 'Sound'); // on/off is announced through aria-pressed
    soundBtn.innerHTML = on ? ICON_SOUND_ON : ICON_SOUND_OFF;
  }

  soundBtn.addEventListener('click', () => {
    sound.toggle();
    if (!sound.enabled) { crackle?.stop(0.2); crackle = null; }
    syncSound();
  });

  // ---------- Switching to the 2003 design ----------
  root.querySelectorAll('[data-era="retro"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (reducedMotion.matches) return switchTo('retro');
      root.classList.add('is-leaving'); // short fade-out, see modern.css
      later(() => switchTo('retro'), 220);
    });
  });

  // ---------- Install (add to home screen / apps / dock) ----------
  const installBtn = document.getElementById('m-install');
  const installHelp = document.getElementById('m-install-help');
  onInstallChange(({ available }) => { installBtn.hidden = !available; });
  installBtn.addEventListener('click', async () => {
    const r = await install();
    if (r.result === 'instructions') {
      installHelp.textContent = `${r.title} ${r.steps}`;
      installHelp.hidden = false;
    } else if (r.result === 'accepted') {
      installHelp.textContent = 'Installed. You can open Let It Go from your home screen or apps, even without internet.';
      installHelp.hidden = false;
    }
  });

  // ---------- Leaving the page ----------
  window.addEventListener('pagehide', () => {
    stopAll();
    note.value = '';
    updateBurnButton();
  });
  // Coming back from the back/forward cache: make sure the button matches the empty box.
  window.addEventListener('pageshow', updateBurnButton);

  syncSound();

  return {
    activate() {
      aboutSlot.appendChild(about);
      root.classList.remove('is-leaving');
      syncSound();
      updateBurnButton();
      if (finePointer.matches) note.focus({ preventScroll: true });
    },
    deactivate() {
      stopAll();
      root.classList.remove('is-leaving');
    },
  };
}
