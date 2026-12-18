// Copies what a <textarea> shows onto a canvas, so the words can be burned
// after the text box itself has already been emptied.

// Breaks text into lines the way a textarea soft-wraps it (closely enough to look identical).
export function wrapText(ctx, text, maxWidth) {
  const lines = [];
  const fits = (s) => ctx.measureText(s.replace(/\s+$/, '')).width <= maxWidth;

  // Tabs: drawn as 4 spaces (base.css sets tab-size: 4 on text boxes to match).
  // Words may break after a hyphen or dash, like "self-|esteem", the way text boxes do.
  for (const para of text.replace(/\t/g, '    ').split('\n')) {
    let line = '';
    for (const tok of para.match(/\s+|[^\s\-\u2013\u2014]*[\-\u2013\u2014]+|[^\s\-\u2013\u2014]+/g) || []) {
      if (fits(line + tok) || /^\s+$/.test(tok)) { line += tok; continue; }
      if (line.trim() !== '') { lines.push(line); line = ''; }
      let rest = tok;
      while (rest && !fits(line + rest)) {
        let i = 1;
        while (i < rest.length && fits(line + rest.slice(0, i + 1))) i++;
        lines.push(line + rest.slice(0, i));
        line = '';
        rest = rest.slice(i);
      }
      line += rest;
    }
    lines.push(line);
  }
  return lines;
}

// Reads the textarea's look and returns everything needed to redraw its text.
// Call it BEFORE clearing the textarea (it reads scroll position and size).
export function measureTextarea(textarea) {
  const cs = getComputedStyle(textarea);
  const fontSize = parseFloat(cs.fontSize) || 16;
  const lineHeight = parseFloat(cs.lineHeight) || fontSize * 1.2;
  const padL = parseFloat(cs.paddingLeft) || 0;
  const padR = parseFloat(cs.paddingRight) || 0;
  const padT = parseFloat(cs.paddingTop) || 0;
  return {
    width: textarea.offsetWidth,
    height: textarea.offsetHeight,
    left: textarea.offsetLeft,
    top: textarea.offsetTop,
    font: `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`,
    color: cs.color,
    background: cs.backgroundColor,
    lineHeight,
    padL,
    padT,
    contentWidth: textarea.clientWidth - padL - padR,
    scrollTop: textarea.scrollTop,
    textAlign: cs.textAlign,
  };
}

// Draws the text onto a new canvas (sized in device pixels). Returns
// { canvas, lines: [{ text, x, y, width }] } with positions in CSS pixels,
// so animations can also work letter by letter if they want to.
export function drawTextLayer(m, text, dpr = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(m.width * dpr));
  canvas.height = Math.max(1, Math.round(m.height * dpr));
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.font = m.font;
  ctx.fillStyle = m.color;
  ctx.textBaseline = 'middle';

  const out = [];
  const wrapped = wrapText(ctx, text, m.contentWidth);
  const centered = m.textAlign === 'center';
  wrapped.forEach((line, i) => {
    const y = m.padT - m.scrollTop + i * m.lineHeight + m.lineHeight / 2;
    if (y < -m.lineHeight || y > m.height + m.lineHeight) return;
    const width = ctx.measureText(line).width;
    const x = centered ? m.padL + (m.contentWidth - width) / 2 : m.padL;
    ctx.fillText(line, x, y);
    out.push({ text: line, x, y, width });
  });
  return { canvas, lines: out };
}

// Turns "rgb(r, g, b)" / "rgba(...)" into [r, g, b].
export function parseRGB(color, fallback = [255, 255, 255]) {
  const m = /rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/.exec(color || '');
  return m ? [+m[1], +m[2], +m[3]] : fallback;
}
