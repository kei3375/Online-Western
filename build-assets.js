// Packs the game's models and sound (from assets/) into one compressed, scrambled bundle: assets.bin
//   node build-assets.js
// The server then serves no model files at all, only this bundle, which only the game
// knows how to unpack (see loadBundle in index.html). Re-run after changing any model.
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = __dirname;
const ANIMS = ['breathing_idle', 'walking', 'standard_run', 'jump', 'crouch_idle', 'crouch_walk_forward',
  'pistol_idle', 'pistol_walk', 'pistol_walk_backward', 'pistol_strafe', 'pistol_strafe_2', 'pistol_run'];
const FILES = ['sounds/low.mp3', 'sounds/high.mp3', 'sounds/eagle.mp3', 'models/joe.fbx', 'models/erika.fbx', 'models/revolver/GLTF/RevolverExport.gltf',
  'models/town/saloon.glb', 'models/town/store.glb', 'models/town/sheriff.glb', 'models/town/church.glb', 'models/town/church_props.glb', 'models/horse_model/horse_game.glb',
  'models/poncho/poncho_game.glb', 'models/western_house/house_game.glb',
  'models/animals/deer.glb', 'models/animals/lion.glb', 'models/animals/wolf.glb', ...ANIMS.map(a => `models/anims/${a}.fbx`)];

// The scrambling seed lives in index.html so the two always match
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const seedMatch = html.match(/const BUNDLE_SEED = (0x[0-9a-f]+);/i);
if (!seedMatch) throw new Error('BUNDLE_SEED not found in index.html');
const SEED = Number(seedMatch[1]) >>> 0;

// Layout before compression: "OWB1" | u32 header length | header JSON | file data...
const entries = [], chunks = [];
let offset = 0;
for (const f of FILES) {
  const data = fs.readFileSync(path.join(ROOT, 'assets', f));   // bundle names stay without the assets/ prefix
  entries.push({ name: f, offset, size: data.length });
  chunks.push(data);
  offset += data.length;
}
const header = Buffer.from(JSON.stringify(entries));
const head = Buffer.alloc(8);
head.write('OWB1', 0, 'ascii');
head.writeUInt32LE(header.length, 4);
const raw = Buffer.concat([head, header, ...chunks]);
const packed = zlib.gzipSync(raw, { level: 9 });

// Scramble with an xorshift32 keystream, one 32-bit word at a time (mirrors unscramble() in index.html)
let x = SEED || 1;
const out = Buffer.from(packed);
for (let i = 0; i < out.length; i += 4) {
  x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0;
  for (let b = 0; b < 4 && i + b < out.length; b++) out[i + b] ^= (x >>> (8 * b)) & 0xff;
}
fs.writeFileSync(path.join(ROOT, 'assets.bin'), out);
console.log(`assets.bin: ${FILES.length} files, ${(raw.length / 1e6).toFixed(1)} MB -> ${(out.length / 1e6).toFixed(1)} MB`);
