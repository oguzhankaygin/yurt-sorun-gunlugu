import qrcode from './vendor/qrcode.mjs';

export function labelSvg(url, { cihaz, yer, note }) {
  const qr = qrcode(0, 'M');
  qr.addData(url);
  qr.make();
  const code = new DOMParser().parseFromString(qr.createSvgTag({ cellSize: 1, scalable: true }), 'image/svg+xml').documentElement;
  const svg = document.createElementNS(code.namespaceURI, 'svg');
  svg.setAttribute('viewBox', '0 0 860 860');
  svg.setAttribute('width', '86mm');
  svg.setAttribute('height', '86mm');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', [cihaz, yer, 'Arızayı bildirmek için okut', note].join(' '));
  const background = document.createElementNS(svg.namespaceURI, 'rect');
  background.setAttribute('width', '860');
  background.setAttribute('height', '860');
  background.setAttribute('fill', 'white');
  code.setAttribute('x', '210');
  code.setAttribute('width', '440');
  code.setAttribute('height', '440');
  svg.append(background, code);

  // Satırları mümkünse sözcük aralarında böl. Uzun tek sözcükleri de etikete sığdır.
  const context = document.createElement('canvas').getContext('2d');
  let y = 438;
  function lines(value, size, weight, maxLines) {
    context.font = weight + ' ' + size + 'px Arial, sans-serif';
    let rest = [...value];
    while (rest.length) {
      let count = rest.length;
      const minimum = Math.ceil(rest.length / maxLines);
      while (count > minimum && context.measureText(rest.slice(0, count).join('')).width > 790) count--;
      if (count < rest.length) {
        const space = rest.lastIndexOf(' ', count);
        if (space >= minimum) count = space;
      }
      const text = document.createElementNS(svg.namespaceURI, 'text');
      text.textContent = rest.splice(0, count).join('').trim();
      if (rest[0] === ' ') rest.shift();
      text.setAttribute('x', '430');
      text.setAttribute('y', String(y += size + 6));
      text.setAttribute('text-anchor', 'middle');
      text.setAttribute('font-family', 'Arial, sans-serif');
      text.setAttribute('font-weight', weight);
      text.setAttribute('font-size', size);
      if (context.measureText(text.textContent).width > 790) {
        text.setAttribute('textLength', '790');
        text.setAttribute('lengthAdjust', 'spacingAndGlyphs');
      }
      svg.append(text);
      maxLines--;
    }
    y += 8;
  }
  lines(cihaz, 36, 700, 2);
  lines(yer, 30, 400, 2);
  lines('Arızayı bildirmek için okut', 32, 700, 1);
  lines(note, 29, 400, 5);
  return svg;
}
