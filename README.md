# Let It Go

Write down whatever is weighing on you, press **Burn it**, and watch your words burn away.

Nothing is saved. Nothing is posted. Nothing is sent. It's just gone.

---

## The privacy promise

- **Your words never leave your device.** They exist only on the open page. When you burn them, they're erased.
- **No cookies. No analytics. No tracking.** No accounts, no ads, no third-party scripts, no external fonts.
- **The only thing remembered** is which design you picked (the 2003 look or the modern one), so the site opens the same way next time. It's stored on your own device in the browser's `localStorage` under the name `letitgo-design`, with the value `retro` or `modern`. Never your words.

### How you can check this yourself

You don't have to take our word for it.

1. **Watch the network.** Open your browser's developer tools (right-click the page, then *Inspect*, then the *Network* tab). Type something and burn it. No new request appears, because nothing is sent.
2. **Turn off your Wi-Fi.** After your first visit, the site keeps working with no internet at all. Your words don't need to go anywhere.
3. **Read the rules the page gives your browser.** The page has a Content-Security-Policy (in `index.html`, and sent by the server from `_headers`). It tells the browser to block the page from sending data with background requests like fetch or XHR (`connect-src 'none'`), from submitting forms (`form-action 'none'`), and from loading scripts, styles, images or fonts from anywhere but this site. So nothing on the page can talk to any other website. (A rule like this can't stop the page loading its own files, which is why the code itself is open for you to read.)
4. **Check what's stored.** In developer tools, open *Application* (Chrome) or *Storage* (Firefox), then *Local Storage*. You'll find only `letitgo-design`. Under *Cache Storage* you'll find a copy of the site's own public files (that's what makes it work offline).
5. **Read the code.** It's short and has no build step: what you see in this repository is exactly what your browser runs.

### One honest note

Like every website, the server that delivers the page sees that someone requested it: an IP address, the time, the browser. That's how the internet works. Your words are never part of that request. The site owner can see how the site shows up in Google search results (searches, clicks), which adds nothing to the page and doesn't track visitors.

Some phone keyboards learn words as you type, and browser extensions you've installed can read any page you type into, including this one. That happens on your own device, and no website can control it.

---

## Two designs

- **2003 (retro)** opens first: an early-2000s fake desktop with a teal background, grey windows, a Start menu and pixel icons.
- **Now (modern)**: a calm, minimal page that follows your device's light or dark mode.

Switch anytime with the **2003 / now** toggle. Sound effects are made right in the browser and are **off** by default.

Works in current browsers. The oldest it supports: Safari / iOS 15.4, Chrome / Edge 98, Firefox 98 (it needs the `<dialog>` element).

---

## Project structure

```
index.html              The page. Both designs live here; only one is shown at a time.
privacy.html            The privacy policy.
404.html                Shown for addresses that don't exist.
css/
  base.css              Shared basics for both designs.
  retro.css             The 2003 look.
  modern.css            The modern look.
  page.css              Plain text pages (the privacy policy).
js/
  era-init.js           Runs first: picks the remembered design before the page is drawn.
  era.js                Reads and saves the design choice (the only thing ever stored).
  main.js               Starts everything and switches between the designs.
  sound.js              Generates the sound effects in the browser (off by default).
  text-layout.js        Copies the words onto a drawing surface so they can burn after the text box is emptied.
  install.js            The "Install" option (add to home screen / apps / dock). Handled by the browser; nothing is sent.
  icons.js              The pixel-art icons for the retro design.
  retro.js              The retro desktop: windows, Start menu, taskbar, dialogs.
  retro-burn.js         The retro burn animation.
  modern.js             The modern design.
  modern-burn.js        The modern burn animation.
sw.js                   Offline support (service worker). Well commented: read it to see it sends nothing.
manifest.webmanifest    Lets people "install" the site on their phone or computer.
icons/                  App icons and favicons (generated, see below).
og-image.png            The preview picture shown when the link is shared.
robots.txt              Tells search engines they're welcome, and where the sitemap is.
sitemap.xml             The list of pages for search engines (just one).
_headers                Security rules the server sends with every page.
tools/
  generate-images.mjs   Draws all the icons and the preview picture.
LICENSE                 MIT license.
```

---

## Run it on your computer

You need Python 3 (already on most Macs). In a terminal, from this folder:

```
python3 -m http.server 8642
```

Then open http://127.0.0.1:8642 in your browser. Press `Ctrl+C` in the terminal to stop.

(Opening `index.html` directly as a file won't work fully, because browsers limit what pages opened from disk can do.)

---

## Change the icons or the preview picture

All icons and `og-image.png` are drawn by a small script, pixel by pixel. To change them, edit `tools/generate-images.mjs` (for example the flame drawing or the text), then run:

```
node tools/generate-images.mjs
```

You need Node.js 18 or newer. Nothing is downloaded or installed.

If you add, remove or rename any file the site uses, also update the list at the top of `sw.js` and bump its version number (for example `letitgo-v3` to `letitgo-v4`), so offline visitors get the new set of files.

---

## License

MIT. See [LICENSE](LICENSE). Copyright (c) 2026 elokwentnie.
