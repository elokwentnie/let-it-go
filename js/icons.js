// Pixel-art icons for the retro design, drawn as tiny SVGs from text maps.
// Each character is one pixel; '.' is transparent. All original art.

const PAL = {
  k: '#000000', w: '#ffffff', g: '#c0c0c0', d: '#808080',
  r: '#d42a0c', o: '#ff8c1a', y: '#ffd84a',
  b: '#000080', B: '#1060d0', G: '#18a018',
};

const ICONS = {
  flame: [
    '........r.......',
    '.......rr.......',
    '.......ror......',
    '......roor......',
    '...r..royor.....',
    '...rr.royyor....',
    '...ror.oyyor.r..',
    '..rooorryyyorr..',
    '..royooroyyyor..',
    '.rroyyyooyyyorr.',
    '.royyyyyyyyyyor.',
    '.royyywwwyyyyor.',
    '.rooyywwwwyyoor.',
    '..roooywwyyoor..',
    '...rrooooooorr..',
    '.....rrrrrrr....',
  ],
  bin: [
    '......kkkk......',
    '..kkkkkddkkkkk..',
    '.kgggggggggggggk',
    '.kdddddddddddddk',
    '..kwgwgwgwgwgdk.',
    '..kwgdgdgdgdgdk.',
    '..kwgdgdgdgdgdk.',
    '..kwgdgdgdgdgdk.',
    '..kwgdgdgdgdgdk.',
    '..kwgdgdgdgdgdk.',
    '..kwgdgdgdgdgdk.',
    '..kwgdgdgdgdgdk.',
    '..kwgdgdgdgdgdk.',
    '..kggdgdgdgdgdk.',
    '...kdddddddddk..',
    '....kkkkkkkkk...',
  ],
  txt: [
    '..kkkkkkkkkk....',
    '..kwwwwwwwwkk...',
    '..kwwwwwwwwkwk..',
    '..kwddddddwkkkk.',
    '..kwwwwwwwwwwwk.',
    '..kwdddddddddwk.',
    '..kwwwwwwwwwwwk.',
    '..kwddddddddwwk.',
    '..kwwwwwwwwwwwk.',
    '..kwdddddddddwk.',
    '..kwwwwwwwwwwwk.',
    '..kwddddddwwwwk.',
    '..kwwwwwwwwwwwk.',
    '..kwwwwwwwwwwwk.',
    '..kkkkkkkkkkkkk.',
    '................',
  ],
  talk: [
    '................',
    '..kkkkkkkkkkkk..',
    '.kwwwwwwwwwwwwk.',
    '.kwwwrrwwrrwwwk.',
    '.kwwrrrrrrrrwwk.',
    '.kwwrrrrrrrrwwk.',
    '.kwwwrrrrrrwwwk.',
    '.kwwwwrrrrwwwwk.',
    '.kwwwwwrrwwwwwk.',
    '.kwwwwwwwwwwwwk.',
    '..kkkkwkkkkkkk..',
    '.....kwk........',
    '....kwk.........',
    '....kk..........',
    '................',
    '................',
  ],
  // A little screen: "switch to the modern look".
  modern: [
    '................',
    '.kkkkkkkkkkkkkk.',
    '.kggggggggggggk.',
    '.kgkkkkkkkkkkgk.',
    '.kgkBBBBBBBBkgk.',
    '.kgkBwwBBBBBkgk.',
    '.kgkBwBBBBBBkgk.',
    '.kgkBBBBBBBBkgk.',
    '.kgkBBBBBBBBkgk.',
    '.kgkkkkkkkkkkgk.',
    '.kggggggggggggk.',
    '.kkkkkkkkkkkkkk.',
    '......kggk......',
    '.....kkggkk.....',
    '....kggggggk....',
    '....kkkkkkkk....',
  ],
  install: [
    '.....kkkkkk.....',
    '.....kBBBBk.....',
    '.....kBBBBk.....',
    '.....kBBBBk.....',
    '..kkkkBBBBkkkk..',
    '...kBBBBBBBBk...',
    '....kBBBBBBk....',
    '.....kBBBBk.....',
    '......kBBk......',
    '.......kk.......',
    '................',
    '.kk..........kk.',
    '.kGk........kGk.',
    '.kGGkkkkkkkkGGk.',
    '.kGGGGGGGGGGGGk.',
    '.kkkkkkkkkkkkkk.',
  ],
  warn: [
    '.......kk.......',
    '......kyyk......',
    '......kyyk......',
    '.....kyyyyk.....',
    '.....kykkyk.....',
    '....kyykkyyk....',
    '....kyykkyyk....',
    '...kyyykkyyyk...',
    '...kyyykkyyyk...',
    '..kyyyykkyyyyk..',
    '..kyyyyyyyyyyk..',
    '.kyyyyykkyyyyyk.',
    '.kyyyyykkyyyyyk.',
    'kyyyyyyyyyyyyyyk',
    'kkkkkkkkkkkkkkkk',
    '................',
  ],
  info: [
    '.....kkkkkk.....',
    '...kkBBBBBBkk...',
    '..kBBBBwwBBBBk..',
    '.kBBBBBwwBBBBBk.',
    '.kBBBBBBBBBBBBk.',
    'kBBBBBwwwBBBBBBk',
    'kBBBBBBwwBBBBBBk',
    'kBBBBBBwwBBBBBBk',
    'kBBBBBBwwBBBBBBk',
    'kBBBBBBwwBBBBBBk',
    '.kBBBBwwwwBBBBk.',
    '.kBBBBBBBBBBBBk.',
    '..kBBBBBBBBBBk..',
    '...kkBBBBBBkk...',
    '.....kkkkkk.....',
    '................',
  ],
  speaker: [
    '................',
    '......k.........',
    '.....kk....k....',
    '....kgk.....k...',
    'kkkkggk..k...k..',
    'kgggggk...k..k..',
    'kgggggk...k..k..',
    'kgggggk...k..k..',
    'kgggggk...k..k..',
    'kkkkggk..k...k..',
    '....kgk.....k...',
    '.....kk....k....',
    '......k.........',
    '................',
    '................',
    '................',
  ],
  speakerOff: [
    '................',
    '......k.........',
    '.....kk.........',
    '....kgk.........',
    'kkkkggk.........',
    'kgggggk..r...r..',
    'kgggggk...r.r...',
    'kgggggk....r....',
    'kgggggk...r.r...',
    'kkkkggk..r...r..',
    '....kgk.........',
    '.....kk.........',
    '......k.........',
    '................',
    '................',
    '................',
  ],
  // Title-bar button glyphs (drawn at their natural pixel size).
  gMin: [
    '........',
    '........',
    '........',
    '........',
    '........',
    '.kkkkkk.',
    '.kkkkkk.',
  ],
  gMax: [
    'kkkkkkkkk',
    'kkkkkkkkk',
    'k.......k',
    'k.......k',
    'k.......k',
    'k.......k',
    'k.......k',
    'kkkkkkkkk',
  ],
  gClose: [
    'kk....kk',
    '.kk..kk.',
    '..kkkk..',
    '...kk...',
    '..kkkk..',
    '.kk..kk.',
    'kk....kk',
  ],
};

export function iconSVG(name) {
  const rows = ICONS[name];
  if (!rows) return '';
  const w = Math.max(...rows.map((r) => r.length));
  const h = rows.length;
  let rects = '';
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const c = row[x];
      let n = 1;
      while (row[x + n] === c) n++;
      if (PAL[c]) rects += `<rect x="${x}" y="${y}" width="${n}" height="1" fill="${PAL[c]}"/>`;
      x += n;
    }
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" shape-rendering="crispEdges" aria-hidden="true" focusable="false">${rects}</svg>`;
}

export function setIcon(el, name) {
  el.dataset.icon = name;
  el.innerHTML = iconSVG(name);
}

export function renderIcons(root) {
  for (const el of root.querySelectorAll('[data-icon]')) el.innerHTML = iconSVG(el.dataset.icon);
}
