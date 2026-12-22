// The retro (2003) design: a pretend desktop with windows, a Start menu and pixel fire.

import { renderIcons, setIcon } from './icons.js';
import { burn } from './retro-burn.js';
import { onInstallChange, install, stepText } from './install.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function initRetro({ sound, about, switchTo }) {
  const root = $('#retro');
  renderIcons(root);

  const desktop = $('#desktop');
  let note = $('#note'); // replaced by a fresh, empty copy after each burn (see replaceTextBox)
  const paper = $('#paper');
  const burnBtn = $('#burn-btn');
  const statusText = $('#status-text');
  const progressEl = $('#progress');
  const aboutSlot = $('#retro-about-slot');
  const DEFAULT_STATUS = statusText.textContent;
  const PLACEHOLDER = note.placeholder;
  const narrow = matchMedia('(max-width: 640px), (max-height: 500px)'); // same as the phone layout in retro.css
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const coarse = matchMedia('(pointer: coarse)');

  /* ---------- Windows ---------- */

  const wins = { main: $('#win-main'), readme: $('#win-readme'), credits: $('#win-credits'), talk: $('#win-talk') };
  const offsets = { main: [0, 0], readme: [60, -30], credits: [30, 10], talk: [110, 20] };
  let zTop = 10;
  let activeWin = null;

  function setActive(win) {
    activeWin = win;
    for (const w of Object.values(wins)) w.classList.toggle('inactive', w !== win);
    if (win) win.style.zIndex = String(++zTop);
    renderTaskbar();
  }

  // Centers a window the first time it opens on a desktop-sized screen.
  // (On phones the CSS makes windows fill the screen, so no position is needed.)
  function place(win, key) {
    if (win.dataset.placed || narrow.matches) return;
    const [dx, dy] = offsets[key];
    const left = Math.round((desktop.clientWidth - win.offsetWidth) / 2 + dx);
    const top = Math.round((desktop.clientHeight - win.offsetHeight) / 2 + dy - 12);
    win.style.left = `${clamp(left, 8, Math.max(8, desktop.clientWidth - win.offsetWidth - 8))}px`;
    win.style.top = `${clamp(top, 8, Math.max(8, desktop.clientHeight - win.offsetHeight - 8))}px`;
    win.dataset.placed = '1';
  }

  function topmostOpen() {
    return Object.values(wins)
      .filter((w) => w.dataset.state === 'open')
      .sort((a, b) => (+b.style.zIndex || 0) - (+a.style.zIndex || 0))[0] || null;
  }

  function openWin(key, { focus = true } = {}) {
    const win = wins[key];
    win.dataset.state = 'open';
    place(win, key);
    setActive(win);
    if (!focus) return;
    if (key === 'main') { if (!note.readOnly && !coarse.matches) note.focus({ preventScroll: true }); }
    else (win.querySelector('.notepad') || win.querySelector('.btn'))?.focus({ preventScroll: true });
  }

  // When a window that holds the keyboard focus disappears, move focus somewhere sensible.
  function refocusAfterHiding(win) {
    if (!win.contains(document.activeElement)) return;
    const next = topmostOpen();
    const target = next
      ? (next === wins.main ? note : next.querySelector('.notepad, .btn'))
      : startBtn;
    if (target && !(target === note && coarse.matches)) target.focus({ preventScroll: true });
    else startBtn.focus({ preventScroll: true });
  }

  function minimizeWin(win) {
    win.dataset.state = 'min';
    setActive(topmostOpen());
    refocusAfterHiding(win);
  }

  function closeWin(win) {
    win.dataset.state = 'closed';
    win.classList.remove('maximized');
    setActive(topmostOpen());
    refocusAfterHiding(win);
  }

  function toggleMax(win) {
    if (narrow.matches) return;
    win.classList.toggle('maximized');
  }

  const keyOf = (win) => Object.keys(wins).find((k) => wins[k] === win);

  root.addEventListener('click', (e) => {
    const ctl = e.target.closest('[data-win]');
    if (!ctl) return;
    const win = ctl.closest('.window');
    if (!win || win.tagName === 'DIALOG') return;
    const action = ctl.dataset.win;
    if (action === 'minimize') minimizeWin(win);
    else if (action === 'maximize') toggleMax(win);
    else if (action === 'close') closeWin(win);
  });

  for (const win of Object.values(wins)) {
    win.addEventListener('pointerdown', () => { if (activeWin !== win) setActive(win); });

    // Drag windows by their title bar (not on phones, where windows fill the screen).
    const bar = $('.title-bar', win);
    bar.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('button') || narrow.matches || win.classList.contains('maximized')) return;
      const sx = e.clientX;
      const sy = e.clientY;
      const l0 = win.offsetLeft;
      const t0 = win.offsetTop;
      bar.setPointerCapture(e.pointerId);
      const move = (ev) => {
        win.style.left = `${clamp(l0 + ev.clientX - sx, 80 - win.offsetWidth, desktop.clientWidth - 80)}px`;
        win.style.top = `${clamp(t0 + ev.clientY - sy, 0, desktop.clientHeight - 24)}px`;
      };
      const up = () => {
        bar.removeEventListener('pointermove', move);
        bar.removeEventListener('pointerup', up);
        bar.removeEventListener('pointercancel', up);
      };
      bar.addEventListener('pointermove', move);
      bar.addEventListener('pointerup', up);
      bar.addEventListener('pointercancel', up);
    });
    bar.addEventListener('dblclick', (e) => { if (!e.target.closest('button')) toggleMax(win); });
  }

  // Going from the phone layout to the desktop layout: center the open windows again.
  narrow.addEventListener('change', () => {
    if (narrow.matches) return;
    for (const [key, win] of Object.entries(wins)) {
      delete win.dataset.placed;
      if (win.dataset.state === 'open') place(win, key);
    }
  });

  // Keep windows reachable when the browser window gets smaller.
  addEventListener('resize', () => {
    for (const win of Object.values(wins)) {
      if (!win.dataset.placed || narrow.matches) continue;
      win.style.left = `${clamp(win.offsetLeft, 0, Math.max(0, desktop.clientWidth - 80))}px`;
      win.style.top = `${clamp(win.offsetTop, 0, Math.max(0, desktop.clientHeight - 24))}px`;
    }
  });

  /* ---------- Taskbar ---------- */

  const taskButtons = $('#task-buttons');
  function renderTaskbar() {
    // Re-drawing the buttons would drop keyboard focus, so remember which one had it.
    const focusedKey = taskButtons.contains(document.activeElement) ? document.activeElement.dataset.key : null;
    taskButtons.replaceChildren();
    for (const [key, win] of Object.entries(wins)) {
      if (win.dataset.state === 'closed') continue;
      const isActive = win === activeWin && win.dataset.state === 'open';
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn task-btn';
      b.dataset.key = key;
      b.setAttribute('aria-pressed', String(isActive));
      const icon = document.createElement('span');
      setIcon(icon, win.dataset.iconName);
      const label = document.createElement('span');
      label.className = 'task-label';
      label.textContent = win.dataset.title;
      b.append(icon, label);
      b.addEventListener('click', () => (isActive ? minimizeWin(win) : openWin(key)));
      taskButtons.append(b);
    }
    if (focusedKey) (taskButtons.querySelector(`[data-key="${focusedKey}"]`) || startBtn).focus({ preventScroll: true });
  }

  const clock = $('#clock');
  const tick = () => {
    clock.textContent = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  };
  tick();
  setInterval(tick, 15000);

  /* ---------- Start menu ---------- */

  const startBtn = $('#start-btn');
  const startMenu = $('#start-menu');

  function openStart() {
    startMenu.hidden = false;
    startBtn.setAttribute('aria-expanded', 'true');
    startBtn.classList.add('pressed');
    startMenu.querySelector('button')?.focus({ preventScroll: true });
  }
  function closeStart() {
    if (startMenu.hidden) return;
    startMenu.hidden = true;
    startBtn.setAttribute('aria-expanded', 'false');
    startBtn.classList.remove('pressed');
  }
  startBtn.addEventListener('click', () => (startMenu.hidden ? openStart() : closeStart()));
  document.addEventListener('pointerdown', (e) => {
    if (!startMenu.hidden && !startMenu.contains(e.target) && !startBtn.contains(e.target)) closeStart();
  });
  startMenu.addEventListener('focusout', (e) => {
    if (e.relatedTarget && !startMenu.contains(e.relatedTarget) && e.relatedTarget !== startBtn) closeStart();
  });
  startMenu.addEventListener('keydown', (e) => {
    const items = $$('button', startMenu);
    const i = items.indexOf(document.activeElement);
    if (e.key === 'Escape') { closeStart(); startBtn.focus(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
  });

  /* ---------- Desktop icons, links and actions ---------- */

  // Desktop icons: click selects, double-click (or Enter, or a tap on touch screens) opens.
  let lastPointer = 'mouse';
  document.addEventListener('pointerdown', (e) => { lastPointer = e.pointerType; }, true);
  for (const icon of $$('.icon', root)) {
    icon.addEventListener('click', (e) => {
      if (e.detail === 0 || lastPointer !== 'mouse') run(icon);
    });
    icon.addEventListener('dblclick', () => run(icon));
  }
  root.addEventListener('click', (e) => {
    const el = e.target.closest('[data-open], [data-action]');
    if (el && !el.classList.contains('icon')) run(el);
  });

  function run(el) {
    closeStart();
    if (el.dataset.open) openWin(el.dataset.open);
    else if (actions[el.dataset.action]) actions[el.dataset.action]();
  }

  const actions = {
    bin: () => showMsg({
      title: 'Ash Bin',
      icon: 'bin',
      text: 'The Ash Bin is empty.',
      sub: "Burned things don't come back. Nothing was ever saved, so there's nothing to restore.",
    }),
    modern: () => switchToModern(),
    sound: () => toggleSound(),
    install: () => installApp(),
  };

  /* ---------- Add to Home Screen (or install on computers) ---------- */
  // A desktop icon on phones, a button next to "Burn it" on tablets, and an item in the Start menu.
  // One tap where the browser allows it; otherwise numbered steps in a dialog.

  const installItem = $('#start-install-item');
  const addHomeBtn = $('#retro-add-home');
  const addHomeIcon = $('#icon-install');
  onInstallChange(({ available, label }) => {
    installItem.hidden = !available;
    addHomeBtn.hidden = !available;
    addHomeIcon.hidden = !available;
    for (const el of $$('.addhome-label', root)) el.textContent = label;
  });

  async function installApp() {
    const r = await install();
    if (r.result === 'instructions') {
      showMsg({
        title: 'Add to Home Screen',
        icon: 'install',
        text: r.title,
        sub: [
          ...r.sections.map((sec) => [
            `${sec.heading}:`,
            ...sec.steps.map((s, i) => `${i + 1}. ${stepText(s)}`),
          ].join('\n')),
          r.note,
        ].join('\n\n'),
      });
    } else if (r.result === 'accepted') {
      showMsg({
        title: 'Add to Home Screen',
        icon: 'info',
        text: 'Let It Go is added.',
        sub: 'You can open it from your home screen or apps, even without internet.',
      });
    }
  }

  /* ---------- Sound ---------- */

  const soundBtn = $('#sound-btn');
  function renderSound() {
    const on = sound.enabled;
    soundBtn.setAttribute('aria-pressed', String(on));
    soundBtn.setAttribute('aria-label', 'Sound'); // on/off is announced through aria-pressed
    soundBtn.title = on ? 'Sound: On' : 'Sound: Off';
    setIcon(soundBtn.firstElementChild, on ? 'speaker' : 'speakerOff');
    setIcon($('#start-sound-icon'), on ? 'speaker' : 'speakerOff');
    $('#start-sound-label').textContent = on ? 'Sound: On' : 'Sound: Off';
  }
  function toggleSound() {
    sound.toggle();
    renderSound();
    sound.beep('ding');
  }
  soundBtn.addEventListener('click', toggleSound);

  /* ---------- Dialogs ---------- */

  const dlgConfirm = $('#dlg-confirm');
  const dlgGone = $('#dlg-gone');
  const dlgMsg = $('#dlg-msg');

  function showDialog(d, beep = 'ding') {
    closeStart();
    if (!d.open) d.showModal();
    sound.beep(beep);
  }

  for (const d of [dlgConfirm, dlgGone, dlgMsg]) {
    d.addEventListener('click', (e) => {
      const b = e.target.closest('[data-dlg]');
      if (b) d.close(b.dataset.dlg);
    });
  }

  function showMsg({ title, icon, text, sub = '' }) {
    $('#msg-title').textContent = title;
    setIcon($('#msg-icon'), icon);
    $('#msg-text').textContent = text;
    $('#msg-sub').textContent = sub;
    showDialog(dlgMsg);
  }

  // Switch to the modern look: just a short fade, nothing that looks like installing.
  let leaving = false;
  function switchToModern() {
    if (leaving || burning) return;
    closeStart();
    if (reduceMotion.matches) { switchTo('modern'); return; }
    leaving = true;
    root.classList.add('is-leaving');
    setTimeout(() => { leaving = false; switchTo('modern'); }, 220);
  }

  /* ---------- Burning ---------- */

  let burning = false;
  const BLOCKS = 14;

  function fillBlocks(el, count) {
    while (el.childElementCount < count) el.append(document.createElement('span'));
    while (el.childElementCount > count) el.lastElementChild.remove();
  }

  function showProgress(p) {
    if (p == null) {
      statusText.textContent = DEFAULT_STATUS;
      progressEl.hidden = true;
      return;
    }
    statusText.textContent = `Burning... ${p}%`;
    progressEl.hidden = false;
    fillBlocks(progressEl, Math.round((p / 100) * BLOCKS));
  }

  function updateBurnBtn() {
    burnBtn.disabled = burning || note.value.trim() === '';
  }

  function requestBurn() {
    if (burnBtn.disabled) return;
    if (coarse.matches) note.blur(); // puts the on-screen keyboard away
    dlgConfirm.returnValue = '';
    showDialog(dlgConfirm, 'warn');
  }

  // Swaps the text box for an identical, empty one. The old one (and its undo history,
  // so Ctrl/Cmd+Z can't bring the words back) is thrown away.
  function replaceTextBox() {
    const fresh = note.cloneNode(false);
    fresh.value = '';
    note.replaceWith(fresh);
    note = fresh;
  }

  async function startBurn() {
    if (burning || note.value.trim() === '') return;
    burning = true;
    updateBurnBtn();
    const crackle = sound.crackle('retro');
    let done;
    try {
      // burn() copies the words onto its canvas right away; then the text box is emptied.
      done = burn({
        paper,
        textarea: note,
        text: note.value,
        reducedMotion: reduceMotion.matches,
        onProgress: showProgress,
      });
    } catch {
      // Drawing failed (for example the browser ran out of canvas memory). Erase anyway.
      paper.querySelectorAll('canvas').forEach((c) => c.remove());
      done = Promise.resolve();
    }
    note.value = '';
    replaceTextBox();
    note.readOnly = true;
    note.placeholder = '';
    await done;
    crackle?.stop();
    showProgress(null);
    showDialog(dlgGone, 'ding');
  }

  // Listening on the paper (not the text box) keeps working after the text box is swapped.
  paper.addEventListener('input', updateBurnBtn);
  burnBtn.addEventListener('click', requestBurn);
  paper.addEventListener('keydown', (e) => {
    if (e.target !== note || e.key !== 'Enter' || !(e.metaKey || e.ctrlKey)) return;
    e.preventDefault();
    if (!e.repeat) requestBurn(); // a held-down key shouldn't also press "Yes"
  });

  dlgConfirm.addEventListener('close', () => {
    if (dlgConfirm.returnValue === 'yes') startBurn();
    else if (!coarse.matches) note.focus({ preventScroll: true });
  });

  dlgGone.addEventListener('close', () => {
    burning = false;
    note.readOnly = false;
    note.placeholder = PLACEHOLDER;
    updateBurnBtn();
    if (!coarse.matches) note.focus({ preventScroll: true });
  });

  /* ---------- On-screen keyboard (phones) ---------- */
  // The keyboard covers the bottom of the page. While it's open, shrink the design to the part
  // you can still see, so your words and "Burn it" both stay visible.

  const view = window.visualViewport;
  function fitAboveKeyboard() {
    const open = narrow.matches && coarse.matches && view.scale < 1.05
      && paper.contains(document.activeElement)
      && view.height < document.documentElement.clientHeight - 120;
    root.classList.toggle('kb', open);
    root.classList.toggle('kb-tight', open && view.height < 280);
    root.style.top = open ? `${view.offsetTop}px` : '';
    root.style.bottom = open ? 'auto' : '';
    root.style.height = open ? `${view.height}px` : '';
  }
  if (view) {
    view.addEventListener('resize', fitAboveKeyboard);
    view.addEventListener('scroll', fitAboveKeyboard);
    paper.addEventListener('focusin', fitAboveKeyboard);
  }

  // Leaving the page forgets everything.
  addEventListener('pagehide', () => {
    if (dlgConfirm.open) dlgConfirm.close('no');
    note.value = '';
    updateBurnBtn();
  });

  /* ---------- Contract with main.js ---------- */

  let firstActivation = true;
  return {
    activate() {
      root.classList.remove('is-leaving');
      aboutSlot.append(about);
      renderSound();
      if (firstActivation) {
        firstActivation = false;
        openWin('main');
      } else {
        renderTaskbar();
        if (wins.main.dataset.state === 'open' && !coarse.matches) note.focus({ preventScroll: true });
      }
    },
    deactivate() {
      closeStart();
      for (const d of [dlgConfirm, dlgGone, dlgMsg]) if (d.open) d.close();
    },
  };
}
