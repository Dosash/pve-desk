const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const base = path.join(__dirname, '..');
const assets = path.join(base, 'app', 'assets');
const generated = path.join(assets, 'generated');
fs.mkdirSync(generated, { recursive: true });
fs.copyFileSync(
  path.join(base, 'node_modules', 'morphdom', 'dist', 'morphdom-umd.min.js'),
  path.join(generated, 'morphdom.js'),
);
const icons = [
  'layout-dashboard',
  'layers',
  'hard-drive',
  'list-checks',
  'archive',
  'settings-2',
  'server',
  'chevron-right',
  'refresh-cw',
  'external-link',
  'cpu',
  'memory-stick',
  'box',
  'network',
  'clock-3',
  'circle-help',
  'activity',
  'arrow-up-right',
  'arrow-up-down',
  'arrow-up',
  'arrow-down',
  'search',
  'star',
  'monitor',
  'container',
  'x',
  'play',
  'power',
  'rotate-cw',
  'log-out',
  'shield-check',
  'key-round',
  'eye',
  'eye-off',
  'lock-keyhole',
  'circle-check',
  'circle-arrow-up',
  'triangle-alert',
  'copy',
  'database',
  'plug',
  'arrow-right',
  'circle-dot',
  'terminal',
  'chevron-down',
  'check',
  'user-round',
  'chart-no-axes-combined',
];
const symbols = icons.map((name) => {
  const svg = fs.readFileSync(
    path.join(base, 'node_modules', 'lucide-static', 'icons', name + '.svg'),
    'utf8',
  );
  const body = svg.slice(svg.indexOf('>', svg.indexOf('<svg')) + 1, svg.lastIndexOf('</svg>'));
  return '<symbol id="icon-' + name + '" viewBox="0 0 24 24">' + body + '</symbol>';
});
const sprite =
  '<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" width="0" height="0" style="position:absolute">' +
  symbols.join('') +
  '</svg>';
fs.writeFileSync(
  path.join(generated, 'icons.js'),
  "document.body.insertAdjacentHTML('afterbegin', " + JSON.stringify(sprite) + ');',
);
for (const subset of ['latin', 'cyrillic']) {
  const name = 'inter-' + subset + '-wght-normal.woff2';
  fs.copyFileSync(
    path.join(base, 'node_modules', '@fontsource-variable', 'inter', 'files', name),
    path.join(generated, name),
  );
}
for (const [pkg, dest] of [
  ['lucide-static', 'Lucide-LICENSE'],
  ['@fontsource-variable/inter', 'Inter-LICENSE'],
  ['morphdom', 'Morphdom-LICENSE'],
]) {
  const dir = path.join(base, 'node_modules', pkg);
  const file = fs.readdirSync(dir).find((n) => /^licen[cs]e/i.test(n));
  fs.copyFileSync(path.join(dir, file), path.join(generated, dest + '.txt'));
}

// Rasterize the stacked-chevron application mark into multiresolution Windows ICO.
function pngChunk(label, data) {
  const type = Buffer.from(label);
  let crc = 0xffffffff;
  for (const value of Buffer.concat([type, data])) {
    crc ^= value;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  const chunk = Buffer.alloc(12 + data.length);
  chunk.writeUInt32BE(data.length);
  type.copy(chunk, 4);
  data.copy(chunk, 8);
  chunk.writeUInt32BE((crc ^ 0xffffffff) >>> 0, 8 + data.length);
  return chunk;
}
function raster(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const offset = y * (size * 4 + 1) + 1 + x * 4;
      const sums = [0, 0, 0, 0];
      for (let sy = 0; sy < 3; sy++)
        for (let sx = 0; sx < 3; sx++) {
          const px = ((x + (sx + 0.5) / 3) / size) * 32;
          const py = ((y + (sy + 0.5) / 3) / size) * 32;
          if (Math.hypot(Math.max(0, Math.abs(px - 16) - 9), Math.max(0, Math.abs(py - 16) - 9)) > 7)
            continue;
          const dy = Math.abs(px - 16) * 0.53;
          const white =
            Math.abs(px - 16) < 10 &&
            ((py >= 6.8 + dy && py <= 11.4 + dy) || (py >= 14.1 + dy && py <= 18.7 + dy));
          const color = white ? [255, 255, 255] : [239, 113, 48];
          for (let i = 0; i < 3; i++) sums[i] += color[i];
          sums[3]++;
        }
      for (let i = 0; i < 3; i++) raw[offset + i] = Math.round(sums[i] / (sums[3] || 1));
      raw[offset + 3] = Math.round((255 * sums[3]) / 9);
    }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', zlib.deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}
const sizes = [16, 24, 32, 48, 64, 128, 256];
const images = sizes.map(raster);
const directory = Buffer.alloc(6 + 16 * sizes.length);
directory.writeUInt16LE(1, 2);
directory.writeUInt16LE(sizes.length, 4);
let pos = directory.length;
sizes.forEach((size, i) => {
  const o = 6 + 16 * i;
  directory[o] = directory[o + 1] = size % 256;
  directory.writeUInt16LE(1, o + 4);
  directory.writeUInt16LE(32, o + 6);
  directory.writeUInt32LE(images[i].length, o + 8);
  directory.writeUInt32LE(pos, o + 12);
  pos += images[i].length;
});
fs.writeFileSync(path.join(assets, 'desk.ico'), Buffer.concat([directory, ...images]));
