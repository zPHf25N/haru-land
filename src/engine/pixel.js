// Hand-made 12×12 pixel icons for HARU LAND, drawn as crisp SVG (no image files).
// Palette is the village's own (soft, low-saturation) so icons sit next to the voxels.
const C = {
  k: '#4a4239', // outline ink
  c: '#f4ead6', // cream page
  s: '#cdbfa6', // shade
  g: '#8fbf6a', // leaf green
  b: '#8fb8dc', // sky / roof blue
  r: '#df9284', // apple rose
  y: '#e8c46a', // lamp yellow
  w: '#a9784e', // wood
};

export const ICONS = {
  diary: [ // closed book, green cover, page edge, ribbon
    '............',
    '.kkkkkkkkk..',
    '.kgggggggkk.',
    '.kgyyyyygkck',
    '.kgggggggkck',
    '.kgggggggkck',
    '.kgggrgggkck',
    '.kgggrgggkck',
    '.kgggggggkck',
    '.kkkkkkkkkck',
    '..kcccccccck',
    '...kkkkkkkk.',
  ],
  record: [ // calendar page, one green day
    '..kk....kk..',
    '.kkkkkkkkkk.',
    '.krrrrrrrrk.',
    '.kkkkkkkkkk.',
    '.kcccccccck.',
    '.kcscscscck.',
    '.kcccccccck.',
    '.kcscscgcck.',
    '.kcccccccck.',
    '.kcscscscck.',
    '.kkkkkkkkkk.',
    '............',
  ],
  collection: [ // little house: the buildings you've gathered
    '............',
    '.....kk.....',
    '....kbbk....',
    '...kbbbbk...',
    '..kbbbbbbk..',
    '.kbbbbbbbbk.',
    '.kkcccccckk.',
    '..kccwwcck..',
    '..kcywwcck..',
    '..kccwwcck..',
    '.kkkkkkkkkk.',
    '............',
  ],
  stats: [ // growing bars with a sprout on top
    '........g...',
    '.......ggg..',
    '........k...',
    '........k...',
    '.......kkk..',
    '.......kyk..',
    '....kkkkyk..',
    '....kbkkyk..',
    '.kkkkbkkyk..',
    '.kgkkbkkyk..',
    '.kgkkbkkyk..',
    '.kkkkkkkkkk.',
  ],
  settings: [ // gear
    '....kkkk....',
    '.kk.kssk.kk.',
    '.kssssssssk.',
    '..kssssssk..',
    'kksskkkksskk',
    'ksskcccckssk',
    'ksskcccckssk',
    'kksskkkksskk',
    '..kssssssk..',
    '.kssssssssk.',
    '.kk.kssk.kk.',
    '....kkkk....',
  ],
  eye: [ // hide / show the interface
    '............',
    '............',
    '............',
    '...kkkkkk...',
    '..kcccccck..',
    '.kcccbbccck.',
    'kcccbkkbccck',
    '.kcccbbccck.',
    '..kcccccck..',
    '...kkkkkk...',
    '............',
    '............',
  ],
  quill: [ // writing
    '.........kk.',
    '........kck.',
    '.......kcck.',
    '......kcck..',
    '.....kcck...',
    '....kcck....',
    '...kcck.....',
    '...kck......',
    '..kwk.......',
    '..kk........',
    '.k..........',
    '............',
  ],
};
for (const [n, rows] of Object.entries(ICONS)) console.assert(rows.length === 12 && rows.every((r) => r.length === 12), `icon ${n} must be 12×12`);

// One <rect> per horizontal run of the same colour keeps the SVG small.
export function pixelSvg(rows, size = 36, cls = '') {
  let rects = '';
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length;) {
      const ch = row[x]; let n = 1;
      while (row[x + n] === ch) n++;
      if (C[ch]) rects += `<rect x="${x}" y="${y}" width="${n}" height="1" fill="${C[ch]}"/>`;
      x += n;
    }
  });
  return `<svg class="pxi ${cls}" width="${size}" height="${size}" viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`;
}
export const icon = (name, size) => pixelSvg(ICONS[name], size);

// Pixel cursors (arrow, and a warm-filled arrow over interactive things).
const ARROW = [
  'k.........', 'kk........', 'kck.......', 'kcck......', 'kccck.....', 'kcccck....',
  'kccccck...', 'kcccccck..', 'kccckkkk..', 'kckck.....', 'kk.kck....', 'k...kk....',
];
const cursorUrl = (fill) => {
  const rows = ARROW.map((r) => r.replace(/c/g, fill));
  const svg = pixelSvg(rows.map((r) => r.padEnd(12, '.')), 24).replace('class="pxi "', 'xmlns="http://www.w3.org/2000/svg"');
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 1 1`;
};
export function installCursors() {
  const s = document.documentElement.style;
  s.setProperty('--cur', `${cursorUrl('c')}, auto`);
  s.setProperty('--cur-pt', `${cursorUrl('y')}, pointer`);
}
