// The town the server runs for everyone: NPCs (townsfolk, the merchant, the clergyperson in the church, three bandits, a gang of six extreme bandits), their combat,
// and each player's money, kills and satchel (inventory), loot on bodies, the eagle pickup and the
// leaderboard. Players' own movement and shooting stay in their browsers; the server only hears about it.
// Written for Node 12 (no ?. or ??).
'use strict';
const fs = require('fs');
const path = require('path');

const TICK = 0.1;                     // s between NPC updates (sent to players 10x a second)
const TOWN_R = 45;                    // flat ground around town; beyond it the dunes start
const SLOTS = 81;                     // 9x9 satchel
// the merchant's prices
const SHOP = {
  hat_brown: 10, hat_white: 15, hat_red: 20, hat_black: 25, hat_blue: 20, hat_green: 20, hat_purple: 30, hat_pink: 30, hat_rainbow: 75,
  glasses: 100, compass: 75, tent: 200, poncho: 25, poncho_black: 50, horse: 1000, house: 6000, bandage: 25,
};
const HEAL_PRICE = { leg: 75, heart: 200 };   // what the clergyperson asks to stop a bleeding wound
const isPoncho = k => k === 'poncho' || k === 'poncho_black';
const HORSE_HP = 100;                 // a body shot takes 34, the head 100
const WHISTLE = { speed: 9, near: 2.6, giveUp: 8 };      // a whistled horse: m/s, how close it comes (m), and it stops after this long (s) without getting any nearer
const HORSE_COLOURS = 6;              // coats the game can paint a horse in
const isHat = k => typeof k === 'string' && k.indexOf('hat_') === 0 && !!SHOP[k];
const USABLE = k => isHat(k) || k === 'glasses' || k === 'compass' || k === 'tent' || k === 'house' || k === 'bandage' || isPoncho(k);   // can go on the 1-9 bar
const BAR = 9;
const CHAT_R = 15;                    // chat reaches players within 15 m
const AIM_R = 15, AIM_TIME = 0.4;      // aim at a bandit this close (m) for this long (s) and he turns on you, if he sees you
const SIGHT = Math.cos(80 * Math.PI / 180);      // he sees what's within 80 degrees of where he faces
const SMOKE_R = 50;                   // the gang's fire smokes while no player is this close
const NOTICES = { all: 12, length: 140, x: -5, z: -7.5 };   // the bulletin board: how many notes it holds, and how long they can be
const SELL = { eagle: 25, deer: 75, lion: 125, wolf: 50 };      // what the merchant pays
// The animals. hp: a body shot takes 34, the head 100; back: s until a dead one is replaced; hunts: m at which it goes for a player;
// walk, run: m/s (a player sprints at 6.5, a horse gallops at 11)
const BEASTS = {
  deer: { count: 8, hp: 60, back: [10, 20], walk: 1.1 },
  lion: { count: 1, hp: 100, back: [30, 30], walk: 1.2, run: 17, hunts: 40 },
  wolf: { count: 3, hp: 60, back: [30, 30], walk: 1.3, run: 7.5, hunts: 20 },
};
const DEER_LAND = [80, 260, -260, -80];       // north-east of town (x0, x1, z0, z1; north is -z)
const LION_LAND = [110, 270, -120, 120];      // the east
const WOLF_MIN = TOWN_R + 50;                 // wolves keep this far from the middle of town: 50 m from its edge
const BODY_STAYS = 90;                        // s a dead animal can be picked up
const NPC_COUNT = 7, BANDIT_COUNT = 3, GANG_COUNT = 6
const GANG_MIN = 150, GANG_MAX = 280;   // the extreme bandits' country, far out in the desert;

// Walls of the town (x0, x1, z0, z1, top): the game's TOWN_BUILDINGS boxes turned into world boxes, plus barrels and cacti.
// Tall ones block walking and bullets; the low porches (top 0.3) can be walked onto.
const TOWN_BOXES = [
  [-13.2, -5.8, -1.7, 5.7, 6.9], [-5.8, -4, -1.7, 5.7, 0.15],                                        // saloon
  [6.6, 13.6, 6.95, 13.05, 5.5], [4.2, 6.6, 6.9, 13.1, 0.32],                                         // general store
  [-13.3, -6.1, -19.1, -13.4, 5.6], [-13, -9, -23, -19.1, 3.6], [-6.1, -3.6, -19.2, -13.4, 0.21],     // sheriff
  [-3.6, -3.15, -39.6, -29.7, 10.1], [3.15, 3.6, -39.6, -29.7, 10.1], [-3.6, 3.6, -39.6, -39.39, 10.1], [-3.6, -0.8, -29.84, -29.7, 10.1],   // church (walls, floors, steps, altar)
  [0.8, 3.6, -29.84, -29.7, 10.1], [-1.05, -0.84, -29.7, -28.5, 4.5], [0.84, 1.05, -29.7, -28.5, 4.5], [-0.84, -0.5, -28.62, -28.5, 4.5],
  [0.5, 0.84, -28.62, -28.5, 4.5], [-3.15, 3.15, -39.39, -29.84, 0.96], [-0.84, 0.84, -29.84, -28.5, 0.96], [-0.7, 0.7, -28.5, -27.95, 0.92],
  [-0.7, 0.7, -27.95, -27.65, 0.71], [-0.7, 0.7, -27.65, -27.45, 0.47], [-0.7, 0.7, -27.45, -27.12, 0.24], [-1.5, 1.5, -39.39, -37.55, 1.08],
  [-0.35, 0.35, -38.3, -37.55, 2.3],
  [-3.68, -2.92, 8.12, 8.88, 1], [-3.98, -3.22, 9.02, 9.78, 1], [3.22, 3.98, 1.82, 2.58, 1],       // barrels
  [-5.2, -4.8, -8.75, -6.25, 2.5],                                                                   // bulletin board
  [50.67, 51.39, -26.32, -25.6, 50], [14.53, 15.33, 48.22, 49.03, 50], [26.78, 27.47, 38.16, 38.85, 50], // cacti
  [-32.87, -32.11, -13.53, -12.77, 50], [33.74, 34.42, 11.55, 12.23, 50],
];
const CHURCH = [-3.6, 3.6, -39.6, -27.1, 10.1];                                                      // all of it, steps included: nobody who walks around goes in
const PORCHES = TOWN_BOXES.filter(b => b[4] <= 0.5);
const STORE_SPOT = { x: 5.3, z: 10 };        // on the general store's porch, by the door
const STORE_FRONT = { x: 2.2, z: 10 };       // in the street just in front of it
const PULPIT = { x: 0, y: 0.96, z: -37.1 };  // inside the church, in front of the lectern, facing the door

function terrainHeight(x, z) {               // same formula as the game
  const r = Math.hypot(x, z);
  const t = Math.min(1, Math.max(0, (r - TOWN_R) / 60));
  const blend = t * t * (3 - 2 * t);
  const dunes =
    Math.sin(x * 0.018 + 0.7) * Math.sin(z * 0.022) * 7 +
    Math.sin(x * 0.047 + z * 0.031) * 2.5 +
    Math.cos(z * 0.061 - x * 0.013) * 1.2;
  return blend * (dunes + 3);
}
function groundAt(x, z) {
  for (const b of PORCHES) if (x > b[0] && x < b[1] && z > b[2] && z < b[3]) return b[4];
  return terrainHeight(x, z);
}
// the floor someone standing at height y drops things onto (the church's is too high to count as a porch)
function floorAt(x, y, z) {
  let top = groundAt(x, z);
  for (const b of TOWN_BOXES) if (b[4] <= y + 0.35 && b[4] > top && x > b[0] && x < b[1] && z > b[2] && z < b[3]) top = b[4];
  return top;
}
// ---------- Player houses ----------
// A house stands at any angle: its own frame has the front door facing +z, like a tent. The game uses the same numbers.
const HOUSE = {
  plot: [-4.6, 4.6, -5.5, 5.5],       // everything it stands on, porch included (x0, x1, z0, z1)
  walls: [-4.1, 4.1, -5.45, 2.6],     // the house itself
  room: [-3.2, 3.2, -4.8, 1.6],       // the room inside
  floor: 0.14, door: [0, 2.6], slope: 1.6, guests: 30,
};
const toHouse = (h, x, z) => { const c = Math.cos(h.ry), s = Math.sin(h.ry), dx = x - h.x, dz = z - h.z; return [dx * c - dz * s, dx * s + dz * c]; };
const fromHouse = (h, lx, lz) => { const c = Math.cos(h.ry), s = Math.sin(h.ry); return [h.x + lx * c + lz * s, h.z - lx * s + lz * c]; };
// points a metre apart all over a house's plot
function plotPoints(h) {
  const l = [], [x0, x1, z0, z1] = HOUSE.plot;
  for (let i = 0; i <= 10; i++) for (let j = 0; j <= 12; j++) l.push(fromHouse(h, x0 + (x1 - x0) * i / 10, z0 + (z1 - z0) * j / 12));
  return l;
}
// it stands level on the highest ground under it
const houseY = h => Math.max(...plotPoints(h).map(q => terrainHeight(q[0], q[1])));

// A new eagle turns up 25-60 s after the shot; same formula as the game, so everyone agrees
const eagleWait = when => 25000 + (Math.imul(Math.floor(when / 7) | 0, 2654435761) >>> 0) % 35001;

const ITEM_NAMES = {
  eagle: 'bald eagle', deer: 'deer', lion: 'mountain lion', wolf: 'wolf', glasses: 'field glasses', compass: 'compass', tent: 'tent', house: 'house', bandage: 'bandage', hat_brown: 'brown hat', hat_white: 'white hat', hat_red: 'red hat',
  hat_black: 'black hat', hat_blue: 'blue hat', hat_green: 'green hat', hat_purple: 'purple hat', hat_pink: 'pink hat', hat_rainbow: 'rainbow hat', poncho: 'poncho', poncho_black: 'black poncho',
};
const itemName = k => ITEM_NAMES[k] || k;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = list => list[Math.floor(Math.random() * list.length)];
const now = () => Date.now() / 1000;
const r3 = v => Math.round(v * 1000) / 1000;

// Does the straight line a->b cross any of the boxes (grown by `pad`)?
// A box with a house on it (b.house) is in that house's own frame.
function blocked(wax, waz, wbx, wbz, boxes, pad) {
  for (const b of boxes) {
    const [ax, az] = b.house ? toHouse(b.house, wax, waz) : [wax, waz];
    const [bx, bz] = b.house ? toHouse(b.house, wbx, wbz) : [wbx, wbz];
    const x0 = b[0] - pad, x1 = b[1] + pad, z0 = b[2] - pad, z1 = b[3] + pad;
    let t0 = 0, t1 = 1;
    const dx = bx - ax, dz = bz - az;
    const clip = (p, q) => {               // Liang-Barsky
      if (p === 0) return q >= 0;
      const r = q / p;
      if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; }
      return true;
    };
    if (clip(-dx, ax - x0) && clip(dx, x1 - ax) && clip(-dz, az - z0) && clip(dz, z1 - az) && t0 <= t1) return true;
  }
  return false;
}
const inside = (wx, wz, boxes, pad) => boxes.some(b => {
  const [x, z] = b.house ? toHouse(b.house, wx, wz) : [wx, wz];
  return x > b[0] - pad && x < b[1] + pad && z > b[2] - pad && z < b[3] + pad;
});

function readNames(file, fallback) {
  try {
    const list = fs.readFileSync(file, 'utf8').split(/\r?\n/).map(s => s.trim()).filter(s => s && s.length <= 16);
    return list.length ? list : fallback;
  } catch (e) { return fallback; }
}

const isUid = v => typeof v === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(v);

// saveFile: where the players' belongings are kept between visits and server restarts (none: only in memory)
module.exports = function createTown({ root, broadcast, sendTo, saveFile }) {
  const NAMES = {
    joe: readNames(path.join(root, 'assets', 'man-names.txt'), ['Tex', 'Slim', 'Dusty', 'Hank']),
    erika: readNames(path.join(root, 'assets', 'women-names.txt'), ['Annie', 'Belle', 'Pearl', 'Ruby']),
  };
  // what the townsfolk say, one line each; read anew every time, so the file can be edited while the server runs
  function readSayings() {
    try {
      return fs.readFileSync(path.join(root, 'assets', 'npc_texts.txt'), 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).map(s => s.trim().slice(0, 200)).filter(Boolean);
    } catch (e) { return ['Howdy.']; }
  }
  const players = new Map();          // id -> player
  const npcs = new Map();             // 'npc:N' -> npc
  const loots = new Map();            // money left on the ground: 'p:<player>' (a body) or 'bag:N' (a dropped bag, money or an item)
  const tents = new Map();            // 'tent:N' -> a player's tent, where they wake up
  const horses = new Map();           // 'horse:N' -> a player's horse (one each): stands where it was left, anyone can ride it
  const beasts = new Map();           // 'beast:N' -> an animal (deer, mountain lion, wolf)
  const beastsBack = [];              // { kind, at }: the dead ones' replacements
  const houses = new Map();           // 'house:N' -> a player's house (one each); stands on while its owner is away
  let BOXES = TOWN_BOXES.concat([CHURCH]), WALLS = TOWN_BOXES.filter(b => b[4] > 0.5);   // what NPCs walk around / what stops bullets, houses included
  let SOLID = WALLS.concat([CHURCH]);     // what no NPC can walk into: the walls, the whole church and the houses' plots (porches they can step onto)
  const respawns = [];                // { role, at }
  let gangDeathAt = null, gangBackAt = 0, gangFewSince = 0;   // where the last gang member fell; when the next gang rides in
  let seq = 0, eagle = null, boardJson = '', lootsDirty = true;

  // ---------- saved players ----------
  // Each browser has a secret UUID; what its player owns is kept under it. The UUID is never sent to other
  // players: they only see the id of the current visit (p.id), which also marks whose tent or horse it is.
  const profiles = new Map();         // uid -> { name, kind, money, kills, inv, bar, hat, poncho, tent, horse, house, spawnAt, seen }
  let notices = [];                   // { n, uid, owner, name, text, at }: newest first; saved with the players
  let savedJson = '', saving = false;
  if (saveFile && fs.existsSync(saveFile)) {
    try {
      savedJson = fs.readFileSync(saveFile, 'utf8');
      const all = JSON.parse(savedJson);
      for (const uid of Object.keys(all)) if (isUid(uid)) profiles.set(uid, all[uid]);
      // saved before the brown hat was an item (no hat meant the brown one): they get theirs, once
      for (const f of profiles.values()) if (!f.brownHat) {
        f.brownHat = true; f.inv = f.inv || {}; f.inv.hat_brown = (f.inv.hat_brown || 0) + 1;
        if (!f.hat) f.hat = 'hat_brown';
      }
      if (Array.isArray(all.notices)) notices = all.notices.map(v => ({ n: ++seq, uid: v.uid, owner: null, name: v.name, text: v.text, at: v.at }));
    } catch (e) {                     // never overwrite a file we couldn't read: put it aside
      console.error('Could not read the saved players:', e.message);
      savedJson = '';
      try { fs.renameSync(saveFile, saveFile + '.bad-' + Date.now()); } catch (err) { console.error(err.message); }
    }
  }
  const packTent = v => ({ x: r3(v.x), z: r3(v.z), ry: r3(v.ry) });
  const packHouse = v => ({ x: r3(v.x), z: r3(v.z), ry: r3(v.ry), guests: v.guests.map(g => ({ uid: g.uid, name: g.name, spawn: g.spawn })),
    chest: { money: v.chest.money, items: Object.assign({}, v.chest.items) } });
  const packHorse = v => ({ x: r3(v.x), z: r3(v.z), ry: r3(v.ry), c: v.c, hp: v.hp });
  function remember(p) {
    if (!p.uid) return;
    let tent = null, horse = null, house = null;
    for (const v of houses.values()) if (v.uid === p.uid) house = packHouse(v);
    for (const v of tents.values()) if (v.owner === p.id) tent = packTent(v);
    for (const v of horses.values()) if (v.owner === p.id && !v.dead) horse = packHorse(v);
    profiles.set(p.uid, { name: p.name, kind: p.kind, money: p.money, kills: p.kills, inv: Object.assign({}, p.inv), bar: p.bar.slice(),
      hat: p.hat, brownHat: true, poncho: p.poncho, tent, horse, house, spawnAt: p.spawnAt, seen: Math.floor(now()) });
  }
  // the owner is away: their tent or horse changed (null: it's gone for good)
  function rememberAway(v, what, value) {
    const f = v.uid && v.goneAt ? profiles.get(v.uid) : null;
    if (f) f[what] = value;
  }
  function saveText() {
    for (const p of players.values()) remember(p);
    for (const v of horses.values()) if (!v.dead) rememberAway(v, 'horse', packHorse(v));   // someone may have ridden it off
    for (const v of houses.values()) { const f = v.uid && profiles.get(v.uid); if (f) f.house = packHouse(v); }
    const all = {};
    for (const [uid, f] of profiles) {
      const empty = !f.money && !f.kills && !f.tent && !f.horse && !f.house && !Object.keys(f.inv).some(k => k !== 'hat_brown');
      if (empty && now() - f.seen > 30 * 86400) { profiles.delete(uid); continue; }         // looked in once, owns nothing but the hat they came with
      all[uid] = f;
    }
    if (notices.length) all.notices = notices.map(v => ({ uid: v.uid, name: v.name, text: v.text, at: v.at }));
    return JSON.stringify(all);
  }
  function save() {                    // written next to the file first, so a crash can't leave half of it
    if (!saveFile || saving) return;
    const text = saveText();
    if (text === savedJson) return;
    saving = true;
    fs.writeFile(saveFile + '.tmp', text, { mode: 0o600 }, err => {
      if (err) { saving = false; console.error('Could not save the players:', err.message); return; }
      fs.rename(saveFile + '.tmp', saveFile, err2 => {
        saving = false;
        if (err2) console.error('Could not save the players:', err2.message); else savedJson = text;
      });
    });
  }
  function saveNow() {                 // the server is shutting down
    if (!saveFile) return;
    try { fs.writeFileSync(saveFile + '.last', saveText(), { mode: 0o600 }); fs.renameSync(saveFile + '.last', saveFile); }
    catch (e) { console.error('Could not save the players:', e.message); }
  }
  if (saveFile) { fs.mkdirSync(path.dirname(saveFile), { recursive: true }); setInterval(save, 5000); }
  // what the join screen suggests to a returning player
  function profile(uid) {
    if (!isUid(uid)) return null;
    for (const p of players.values()) if (p.uid === uid && p.name) return { name: p.name, kind: p.kind };
    const f = profiles.get(uid);
    return f && f.name ? { name: f.name, kind: f.kind } : null;
  }
  // a browser with a UUID connects: hand back what it had, including a tent or horse still standing in town
  function onJoin(id, uid) {
    if (!isUid(uid) || players.has(id)) return;
    const f = profiles.get(uid);
    let tent = null, horse = null;
    for (const v of tents.values()) if (v.uid === uid) { v.owner = id; v.goneAt = 0; tent = v; }
    for (const v of horses.values()) if (v.uid === uid) { v.owner = id; v.goneAt = 0; if (!v.dead) horse = v; }
    if (f && f.tent && !tent) {
      const tid = 'tent:' + (++seq);
      tents.set(tid, { id: tid, owner: id, uid, name: f.name, x: f.tent.x, y: groundAt(f.tent.x, f.tent.z), z: f.tent.z, ry: f.tent.ry, goneAt: 0 });
    }
    if (f && f.horse && !horse) {
      const hid = 'horse:' + (++seq);
      horses.set(hid, { id: hid, owner: id, uid, name: f.name, x: f.horse.x, y: groundAt(f.horse.x, f.horse.z), z: f.horse.z, ry: f.horse.ry,
        c: f.horse.c, hp: f.horse.hp, dead: false, diedAt: 0, rider: null, mountedAt: 0, goneAt: 0 });
    }
    for (const v of houses.values()) if (v.uid === uid) v.owner = id;
    player(id, uid);
    sendTents(); sendHorses(); sendHouses();         // they belong to this visit's id now
  }

  // ---------- players ----------
  function player(id, uid) {
    let p = players.get(id);
    if (!p) {
      p = { id, name: '', money: 0, kills: 0, inv: { hat_brown: 1 }, bar: [null, null, null, null, null, null, null, null, null], hat: 'hat_brown', poncho: null, p: [0, 0, 0], dead: false, seen: false, lastShot: 0, lastChat: 0, lastPin: 0,
        uid: uid || null, kind: 'joe', house: null, spawnAt: null };   // house: the one they're inside; spawnAt: whose house they chose to wake up in
      const f = uid && profiles.get(uid);
      if (f) {
        p.name = f.name; p.kind = f.kind; p.money = f.money; p.kills = f.kills; p.hat = f.hat; p.poncho = f.poncho;
        p.inv = Object.assign({}, f.inv); p.bar = f.bar.slice(); p.spawnAt = f.spawnAt || null;
      }
      players.set(id, p);
      sendMe(p);
      sendTo(id, { t: 'loots', l: lootList() });
      for (const v of tents.values()) if (v.owner === id) v.goneAt = 0;   // back after a dropped connection
      sendTo(id, { t: 'tents', l: tentList() });
      for (const v of horses.values()) if (v.owner === id) v.goneAt = 0;
      sendTo(id, { t: 'horses', l: horseList() });
      sendTo(id, { t: 'houses', l: houseList(p) });
      sendTo(id, { t: 'notices', l: noticeList(p) });
      if (eagle && eagle.taken && Date.now() < eagle.backAt) sendTo(id, { t: 'eagleTaken', et: eagle.et });
      boardJson = '';                  // resend the board so the newcomer gets it
    }
    return p;
  }
  function sendMe(p) {
    // the bar only holds items the player still has; a hat that's gone comes off
    for (let i = 0; i < BAR; i++) if (p.bar[i] && !(p.inv[p.bar[i]] > 0)) p.bar[i] = null;
    if (p.hat && !(p.inv[p.hat] > 0)) p.hat = null;
    if (p.poncho && !(p.inv[p.poncho] > 0)) p.poncho = null;
    sendTo(p.id, { t: 'me', money: p.money, kills: p.kills, inv: p.inv, bar: p.bar, hat: p.hat, poncho: p.poncho });
  }
  // a new name goes onto their tent and horse too
  function rename(p, name) {
    p.name = name;
    let tent = false, horse = false;
    for (const v of tents.values()) if (v.owner === p.id && v.name !== name) { v.name = name; tent = true; }
    for (const v of horses.values()) if (v.owner === p.id && v.name !== name) { v.name = name; horse = true; }
    if (tent) sendTents();
    if (horse) sendHorses();
    let house = false;
    for (const v of houses.values()) {
      if (ownsHouse(p, v)) v.name = name;
      const g = guestOf(p, v); if (g) g.name = name;
      house = house || ownsHouse(p, v) || !!g;
    }
    if (house) sendHouses();
  }
  function addItem(p, item, n) {
    p.inv[item] = (p.inv[item] || 0) + n;       // (onto the 1-9 bar only when the player puts it there)
  }
  const slotsUsed = p => Object.keys(p.inv).filter(k => p.inv[k] > 0).length;
  const canHold = (p, item) => (p.inv[item] || 0) > 0 || slotsUsed(p) < SLOTS;
  function tell(p, text) { sendTo(p.id, { t: 'note', text }); }

  // ---------- loot ----------
  function lootList() {
    const l = [];
    for (const v of loots.values()) l.push({ id: v.id, p: [r3(v.x), r3(v.y), r3(v.z)], amount: v.amount, body: !!v.body, item: v.item || undefined, n: v.n || undefined });
    return l;
  }
  function dropBag(x, y, z, amount) {
    if (amount <= 0) return;
    const id = 'bag:' + (++seq);
    loots.set(id, { id, x, y, z, amount, body: false, until: now() + 300 });
    lootsDirty = true;
  }
  function dropItem(x, y, z, item, n) {
    const id = 'bag:' + (++seq);
    loots.set(id, { id, x, y, z, amount: 0, item, n, body: false, until: now() + 300 });
    lootsDirty = true;
  }

  // ---------- tents ----------
  function tentList() {
    const l = [];
    for (const v of tents.values()) l.push({ id: v.id, owner: v.owner, name: v.name, p: [r3(v.x), r3(v.y), r3(v.z)], ry: r3(v.ry) });
    return l;
  }
  const sendTents = () => broadcast({ t: 'tents', l: tentList() });

  // ---------- the bulletin board ----------
  const wrote = (p, v) => (v.uid ? v.uid === p.uid : v.owner === p.id);
  const noticeList = p => notices.map(v => ({ n: v.n, name: v.name, text: v.text, at: v.at, mine: wrote(p, v) }));
  const sendNotices = () => { for (const p of players.values()) sendTo(p.id, { t: 'notices', l: noticeList(p) }); };

  // ---------- houses ----------
  // Only the owner and the guests they allow can go in. Guests are kept by UUID, which the owner never sees: they get a number (g) instead.
  const ownsHouse = (p, v) => (v.uid ? v.uid === p.uid : v.owner === p.id);
  const guestOf = (p, v) => (p.uid ? v.guests.find(g => g.uid === p.uid) : undefined);
  const maySleep = (p, v) => { const g = guestOf(p, v); return ownsHouse(p, v) || !!(g && g.spawn); };       // wake up there, and use the chest
  const mayEnter = (p, v) => ownsHouse(p, v) || !!guestOf(p, v);
  // where someone wakes up (when they have no tent): the house they chose as a guest, or else their own
  function homeOf(p) {
    let own = null;
    for (const v of houses.values()) {
      if (ownsHouse(p, v)) own = v;
      else if (p.spawnAt && v.uid === p.spawnAt) { const g = guestOf(p, v); if (g && g.spawn) return v; }
    }
    return own;
  }
  function houseList(p) {              // every player gets their own list: what they may do there, and the guests of their own house
    const l = [], home = homeOf(p);
    for (const v of houses.values()) {
      const mine = ownsHouse(p, v), g = guestOf(p, v);
      const h = { id: v.id, name: v.name, p: [r3(v.x), r3(v.y), r3(v.z)], ry: r3(v.ry), mine, can: mine || !!g, sleep: mine || !!(g && g.spawn), home: v === home, in: p.house === v.id };
      if (h.sleep) h.chest = v.chest;    // seen and used by the owner and the guests who may wake up there
      if (mine) h.guests = v.guests.map(q => {
        let on = null;
        for (const o of players.values()) if (o.uid === q.uid) on = o.id;
        return { g: q.g, name: q.name, spawn: q.spawn, on };
      });
      l.push(h);
    }
    return l;
  }
  const sendHouses = () => { for (const p of players.values()) sendTo(p.id, { t: 'houses', l: houseList(p) }); };
  function builtUp() {                 // walls changed: NPCs walk round the plots, bullets stop at the walls
    const box = (b, v) => { const a = [b[0], b[1], b[2], b[3], v.y + 8.7]; a.house = v; return a; };
    BOXES = TOWN_BOXES.concat([CHURCH], [...houses.values()].map(v => box(HOUSE.plot, v)));
    WALLS = TOWN_BOXES.filter(b => b[4] > 0.5).concat([...houses.values()].map(v => box(HOUSE.walls, v)));
    SOLID = TOWN_BOXES.filter(b => b[4] > 0.5).concat([CHURCH], [...houses.values()].map(v => box(HOUSE.plot, v)));
  }
  function addHouse(v) {
    v.id = 'house:' + (++seq); v.y = houseY(v);
    if (!v.chest) v.chest = { money: 0, items: {} };
    for (const g of v.guests) g.g = ++seq;
    houses.set(v.id, v); builtUp();
    for (const n of npcs.values()) {   // anyone standing on the plot steps aside
      const [lx, lz] = toHouse(v, n.x, n.z);
      if (Math.abs(lx) > 5.4 || Math.abs(lz) > 6.3) continue;
      const at = fromHouse(v, lx < 0 ? -6.2 : 6.2, lz);
      n.x = at[0]; n.z = at[1]; stepOut(n); n.y = groundAt(n.x, n.z); n.target = null;
    }
    return v;
  }
  function removeHouse(v) {
    houses.delete(v.id); builtUp();
    for (const q of players.values()) if (q.house === v.id) q.house = null;
    const f = v.uid && profiles.get(v.uid);
    if (f) f.house = null;
  }
  function dropSpawn(hostUid, guestUid) {              // they can't wake up there any more (guestUid null: nobody can)
    if (!hostUid) return;
    for (const q of players.values()) if (q.spawnAt === hostUid && (!guestUid || q.uid === guestUid)) q.spawnAt = null;
    for (const [uid, f] of profiles) if (f.spawnAt === hostUid && (!guestUid || uid === guestUid)) f.spawnAt = null;
  }
  // why a house can't stand there (null: it can)
  function houseProblem(p, h) {
    const pts = plotPoints(h);
    if (pts.some(q => Math.max(Math.abs(q[0]), Math.abs(q[1])) > 290)) return "You can't build out here";
    if (pts.some(q => Math.abs(q[0]) < 5 && Math.abs(q[1]) < 56)) return "You can't build on the main street";
    if (pts.some(q => inside(q[0], q[1], TOWN_BOXES, 1))) return "You can't build a house here";
    for (const v of houses.values()) if (!ownsHouse(p, v)) {
      const mine = { x: v.x, z: v.z, ry: v.ry };
      if (pts.some(q => inside(q[0], q[1], [Object.assign(HOUSE.plot.slice(), { house: mine })], 2))) return 'Too close to another house';
    }
    for (const v of tents.values()) { const l = toHouse(h, v.x, v.z); if (Math.abs(l[0]) < 6 && Math.abs(l[1]) < 7) return 'There is a tent in the way'; }
    for (const v of horses.values()) { const l = toHouse(h, v.x, v.z); if (!v.dead && Math.abs(l[0]) < 5.8 && Math.abs(l[1]) < 6.7) return 'There is a horse in the way'; }
    const ys = pts.map(q => terrainHeight(q[0], q[1]));
    if (Math.max(...ys) - Math.min(...ys) > HOUSE.slope) return 'The ground is too steep for a house';
    return null;
  }
  // in front of someone, where what they drop lands (in a house it stays in the room)
  function dropSpot(p, ry) {
    const a = Number(ry) || 0, v = houses.get(p.house);
    let x = p.p[0] - Math.sin(a) * 0.9, z = p.p[2] - Math.cos(a) * 0.9;
    if (!v) return [x, floorAt(x, p.p[1], z), z];
    const l = toHouse(v, x, z), R = HOUSE.room;
    [x, z] = fromHouse(v, Math.min(R[1] - 0.3, Math.max(R[0] + 0.3, l[0])), Math.min(R[3] - 0.3, Math.max(R[2] + 0.3, l[1])));
    return [x, v.y + HOUSE.floor, z];
  }
  for (const [uid, f] of profiles) if (f.house) {      // the houses that stood when the server stopped
    addHouse({ owner: null, uid, name: f.name, x: f.house.x, z: f.house.z, ry: f.house.ry, guests: (f.house.guests || []).map(g => Object.assign({}, g)), chest: f.house.chest });
  }

  // ---------- horses ----------
  // Each player owns at most one horse, but anyone can ride any free one. A ridden horse moves with its rider: the rider's state updates carry its position, so other players
  // place it under them. The list below is sent whenever a horse is bought, mounted, left, shot dead or taken away.
  function horseList() {
    const l = [];
    for (const v of horses.values()) l.push({ id: v.id, owner: v.owner, name: v.name, p: [r3(v.x), r3(v.y), r3(v.z)], ry: r3(v.ry), c: v.c, rider: v.rider, pass: v.pass || null, dead: v.dead });
    return l;
  }
  const sendHorses = () => broadcast({ t: 'horses', l: horseList() });
  function getOff(v, at, ry) {                      // the rider gets off: the horse stays where they left it
    if (at) { v.x = at[0]; v.y = at[1]; v.z = at[2]; }
    if (typeof ry === 'number' && isFinite(ry)) v.ry = ry;
    v.rider = null; v.pass = null;                  // whoever sat behind gets off too
  }
  // a whistled horse runs to its owner, wherever they are by now (v.come: { best, at, target, repath })
  function horseTick(v, dt) {
    const c = v.come, t = now(), p = players.get(v.owner);
    if (!p || p.dead || v.dead || v.rider) { v.come = null; return; }
    const h = houses.get(p.house);
    const [tx, tz] = h ? fromHouse(h, 0, 7.5) : [p.p[0], p.p[2]], d = Math.hypot(tx - v.x, tz - v.z);      // (indoors: it waits at the door)
    if (d < c.best - 0.5) { c.best = d; c.at = t; }
    if (d < WHISTLE.near || t - c.at > WHISTLE.giveUp) { v.come = null; return; }
    const tp = { x: tx, z: tz };
    if (walkable(v, tx, tz, SOLID)) c.target = null;
    else if (!c.target || t > c.repath || Math.hypot(c.target.x - v.x, c.target.z - v.z) < 1) { c.target = detourTarget(v, tp) || tp; c.repath = t + 2; }
    const g = c.target || tp, gd = Math.hypot(g.x - v.x, g.z - v.z);
    const step = Math.min(gd, dt * Math.min(WHISTLE.speed, 2 + d * 0.9));          // slows down as it gets there
    const way = wayRound(v, Math.atan2(g.x - v.x, g.z - v.z), step, 0.5);
    if (way === null) { if (inside(v.x, v.z, SOLID, 0.5)) stepOut(v); return; }
    v.x += Math.sin(way) * step; v.z += Math.cos(way) * step; v.y = groundAt(v.x, v.z);
    const ry = Math.atan2(-Math.sin(way), -Math.cos(way)), turn = Math.atan2(Math.sin(ry - v.ry), Math.cos(ry - v.ry));
    v.ry += Math.max(-6 * dt, Math.min(6 * dt, turn));
    broadcast({ t: 'horseAt', hid: v.id, p: [r3(v.x), r3(v.y), r3(v.z)], ry: r3(v.ry) });
  }
  // a spot in the street in front of the general store for a newly bought horse, clear of walls and other horses
  function horseSpot() {
    for (let k = 0; k < 40; k++) {
      const x = STORE_FRONT.x - rand(0.5, 2.5), z = STORE_FRONT.z + rand(-5, 5);
      if (inside(x, z, BOXES, 1.4)) continue;
      if ([...horses.values()].some(v => Math.hypot(v.x - x, v.z - z) < 2.2)) continue;
      return { x, z };
    }
    return { x: STORE_FRONT.x - 1.5, z: STORE_FRONT.z };
  }

  // ---------- NPCs ----------
  function usedNames() { const s = new Set(); for (const n of npcs.values()) s.add(n.name); return s; }
  const isBandit = n => n.role === 'bandit' || n.role === 'extreme';
  const retired = new Set();          // names of dead bandits: a dead bandit never comes back
  function newName(kind, role) {
    const used = usedNames();
    let list = NAMES[kind].filter(n => !used.has(n) && !((role === 'bandit' || role === 'extreme') && retired.has(n)));
    if (!list.length) list = NAMES[kind].filter(n => !used.has(n));
    return pick(list.length ? list : NAMES[kind]);
  }
  function clearSpot(rMin, rMax) {
    for (let k = 0; k < 60; k++) {
      const a = rand(0, Math.PI * 2), r = rand(rMin, rMax);
      const x = Math.sin(a) * r, z = Math.cos(a) * r;
      if (!inside(x, z, BOXES, 1.2)) return { x, z };
    }
    return { x: 0, z: rMax };
  }
  function spawn(role) {
    const kind = Math.random() < (role === 'bandit' || role === 'extreme' ? 0.9 : 0.5) ? 'joe' : 'erika';   // bandits: 9 men to 1 woman
    const name = newName(kind, role);
    const at = role === 'bandit' ? clearSpot(65, 80) : role === 'extreme' ? gangSpot() : clearSpot(30, 38);
    const n = {
      id: 'npc:' + (++seq), role, kind, name, x: at.x, z: at.z, y: groundAt(at.x, at.z), ry: 0,
      st: 'idle', ts: 1, eq: false, aimT: 0, recoil: 0, aimYaw: 0, hat: 'hat_brown',
      target: null, waitUntil: now() + rand(0, 3), fleeUntil: 0,
      dead: false, diedAt: 0, bleedOuts: [], noRunUntil: 0, legsBadUntil: 0, thigh: false, noShootUntil: 0,
      attacker: null, money: 0, loot: 0, bounty: 0,
    };
    if (role === 'civ') { n.money = Math.floor(rand(0, 36)); n.tag = name; }
    if (role === 'merchant') { n.hat = 'hat_blue'; n.tag = 'Merchant\n' + name; n.target = { x: STORE_FRONT.x, z: STORE_FRONT.z }; n.atStore = false; }
    if (role === 'clergy') {          // stands at the pulpit and never leaves it
      n.hat = 'hat_black'; n.pon = 'poncho_black'; n.tag = (kind === 'joe' ? 'Clergyman\n' : 'Clergywoman\n') + name;
      n.x = PULPIT.x; n.y = PULPIT.y; n.z = PULPIT.z; n.ry = Math.PI;
    }
    if (role === 'bandit' || role === 'extreme') {
      n.hat = 'hat_black'; n.bounty = role === 'extreme' ? Math.floor(rand(1, 501)) : Math.floor(rand(10, 101));
      n.tag = '$' + n.bounty + '\n' + name;
      n.mode = 'roam'; n.nextRaid = now() + rand(40, 90); n.nextLook = now() + rand(1, 3); n.shotIdx = 0;
    }
    npcs.set(n.id, n);
    return n;
  }
  for (let i = 0; i < NPC_COUNT; i++) { const n = spawn('civ'); const p = clearSpot(5, 30); n.x = p.x; n.z = p.z; }
  spawn('merchant');
  spawn('clergy');
  for (let i = 0; i < BANDIT_COUNT; i++) spawn('bandit');
  spawnGang();

  // can they walk straight there? Round town the porches are avoided too, unless they're on one already; from right beside a wall a narrower path will do
  function walkable(n, x, z, boxes) {
    if (boxes === BOXES && inside(n.x, n.z, BOXES, 0.3)) boxes = SOLID;
    return !blocked(n.x, n.z, x, z, boxes, inside(n.x, n.z, boxes, 0.7) ? 0.3 : 0.7);
  }
  // whoever is inside something solid is put just outside it
  function stepOut(n) {
    if (!inside(n.x, n.z, SOLID, 0.3)) return;
    for (let r = 0.5; r < 20; r += 0.5) for (let k = 0; k < 16; k++) {
      const x = n.x + Math.sin(k * Math.PI / 8) * r, z = n.z + Math.cos(k * Math.PI / 8) * r;
      if (!inside(x, z, SOLID, 0.6)) { n.x = x; n.z = z; n.y = groundAt(x, z); return; }
    }
  }
  // where to wander next: a clear spot in town reachable in a straight line
  function wanderTarget(n) {
    for (let k = 0; k < 30; k++) {
      const a = rand(0, Math.PI * 2), r = rand(3, 32);
      const x = Math.sin(a) * r, z = Math.cos(a) * r;
      if (inside(x, z, BOXES, 1.0)) continue;
      if (!walkable(n, x, z, BOXES)) continue;
      return { x, z };
    }
    return null;
  }
  // somewhere to run to, away from danger
  function fleeTarget(n, fromX, fromZ) {
    let best = null, bestD = -1;
    for (let k = 0; k < 25; k++) {
      const a = rand(0, Math.PI * 2), r = rand(5, 38);
      const x = Math.sin(a) * r, z = Math.cos(a) * r;
      if (inside(x, z, BOXES, 1.0) || !walkable(n, x, z, BOXES)) continue;
      const d = Math.hypot(x - fromX, z - fromZ);
      if (d > bestD) { bestD = d; best = { x, z }; }
    }
    return best;
  }
  function scare(n, fromX, fromZ, secs) {
    if (n.dead || isBandit(n)) return;
    n.fleeUntil = Math.max(n.fleeUntil, now() + secs);
    n.target = fleeTarget(n, fromX, fromZ);
    if (n.role === 'merchant') n.atStore = false;
  }

  // the heading for the next step: straight on, or along whatever is in the way, keeping to the side already taken (null: stuck)
  function wayRound(n, want, step, pad) {
    const side = n.side || 1;
    for (const off of [0, 0.4, 0.8, 1.2, 1.6, 2, -0.4, -0.8, -1.2, -1.6, -2]) {
      const a = want + off * side;
      if (inside(n.x + Math.sin(a) * step, n.z + Math.cos(a) * step, SOLID, pad)) continue;
      if (off < 0) n.side = -side;
      return a;
    }
    return null;
  }
  function walkTo(n, speedWanted, dt) {
    const t = now();
    let speed = speedWanted;
    if (t < (n.calmUntil || 0)) speed = Math.min(speed, 1.6);
    if (n.thigh || t < n.legsBadUntil) speed = Math.min(speed, 1.0);           // a bad leg: limp along
    else if (t < n.noRunUntil) speed = Math.min(speed, 1.5);
    const dx = n.target.x - n.x, dz = n.target.z - n.z, d = Math.hypot(dx, dz);
    if (d < 0.15) { n.target = null; return true; }
    const step = Math.min(d, speed * dt), want = Math.atan2(dx, dz);
    stepOut(n);
    const side = n.side || 1, way = wayRound(n, want, step, 0.35);
    n.stuck = way === want ? 0 : (n.stuck || 0) + dt;
    if (way === null || n.stuck > 8) { n.stuck = 0; n.side = -side; n.target = null; return true; }       // no way through: think of somewhere else to go
    n.x += Math.sin(way) * step; n.z += Math.cos(way) * step;
    n.y = groundAt(n.x, n.z);
    const ry = Math.atan2(-Math.sin(way), -Math.cos(way));
    if (isBandit(n) && n.lastRy !== undefined) {
      let turn = Math.abs(ry - n.lastRy) % (Math.PI * 2); if (turn > Math.PI) turn = Math.PI * 2 - turn;
      if (turn > 0.6) n.calmUntil = t + 2.5;        // a sharp change of direction: no sprinting for a bit
    }
    n.lastRy = n.ry = ry;
    const run = speed > 2.5;
    n.st = n.eq ? (run ? 'aimRun' : 'aimWalk') : (run ? 'run' : 'walk');
    n.ts = Math.min(2, Math.max(0.5, speed / (run ? 4.6 : n.eq ? 2.56 : 1.5)));
    return false;
  }

  // ---------- NPC combat: the same wounds as players ----------
  function npcHit(n, part, by) {
    if (n.dead) return;
    const t = now();
    n.attacker = by; n.hitAt = t;
    // shoot one of the gang (even dead with one bullet) and the rest come for you
    if (n.role === 'extreme' && by && by.type === 'player') gangAlert(n, { type: 'player', id: by.id });
    switch (part) {
      case 'head': npcDie(n); return;
      case 'heart': n.bleedOuts.push({ start: t, dur: rand(1, 15) }); break;
      case 'lthigh': case 'rthigh': n.bleedOuts.push({ start: t, dur: rand(15, 60) }); n.thigh = true; break;
      case 'lshin': case 'rshin': n.legsBadUntil = Math.max(n.legsBadUntil, t + rand(10, 20)); break;
      case 'body': n.noRunUntil = Math.max(n.noRunUntil, t + 5); break;
      case 'rarm': n.noShootUntil = Math.max(n.noShootUntil, t + rand(5, 10)); break;
      default: break;                                  // left arm: just a flesh wound
    }
    const from = by && by.type === 'player' ? players.get(by.id) : by && by.type === 'npc' ? npcs.get(by.id) : null;
    const fx = from ? (from.p ? from.p[0] : from.x) : n.x, fz = from ? (from.p ? from.p[2] : from.z) : n.z;
    if (isBandit(n)) {
      if (by && by.type === 'player') {
        huntFor(n, { type: 'player', id: by.id });
        if (n.role === 'extreme') gangAlert(n, { type: 'player', id: by.id });   // shoot one, the gang comes for you
      }
    }
    else scare(n, fx, fz, rand(10, 15));
  }
  function npcDie(n) {
    if (n.dead) return;
    n.dead = true; n.diedAt = now(); n.target = null; n.eq = false; n.aimT = 0; n.st = 'idle'; n.ts = 1;
    n.loot = n.role === 'civ' ? n.money : isBandit(n) ? Math.floor(rand(2, 51)) : 0;
    if (isBandit(n)) retired.add(n.name);   // his replacement is a brand-new bandit: new name, face, bounty
    if (n.role === 'extreme') { gangDeathAt = { x: n.x, z: n.z }; checkGang(); }   // the gang comes back as a whole
    else respawns.push({ role: n.role, at: now() + (isBandit(n) ? rand(10, 20) : rand(10, 15)) });
    const by = n.attacker;
    if (by && by.type === 'player' && players.has(by.id)) {
      const p = players.get(by.id);
      p.kills++;
      if (isBandit(n)) p.money += n.bounty;
      sendMe(p);
      sendTo(p.id, { t: 'kill', role: n.role, name: n.name, bounty: isBandit(n) ? n.bounty : 0 });
      boardJson = '';
    }
    broadcast({ t: 'npcDied', id: n.id, name: n.name, role: n.role, by: by ? by.id : null });
  }

  // ---------- the extreme bandits: a gang far out in the desert that sticks together ----------
  function gangCentre(except) {
    let x = 0, z = 0, k = 0;
    for (const n of npcs.values()) if (n.role === 'extreme' && !n.dead && n !== except) { x += n.x; z += n.z; k++; }
    if (!k) return null;
    // the average of men spread round the town can land near town: pull it back out into their country
    x /= k; z /= k;
    const r = Math.hypot(x, z), want = Math.min(GANG_MAX - 25, Math.max(GANG_MIN + 25, r));
    if (r < 1) { const a = rand(0, Math.PI * 2); return { x: Math.sin(a) * want, z: Math.cos(a) * want }; }
    return { x: x / r * want, z: z / r * want };
  }
  function inGangLand(x, z) { const r = Math.hypot(x, z); return r >= GANG_MIN && r <= GANG_MAX; }
  function gangSpot() {               // a new one usually turns up near the rest of the gang
    const c = gangCentre();
    if (c && Math.random() < 0.85) {
      for (let k = 0; k < 30; k++) {
        const a = rand(0, Math.PI * 2), d = rand(8, 30), x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d;
        if (inGangLand(x, z)) return { x, z };
      }
    }
    return clearSpot(GANG_MIN + 10, GANG_MAX - 10);
  }
  function gangWander(b) {
    // mostly drift toward the others, so they tend to end up close together; sometimes stray on their own
    const c = gangCentre(b);
    for (let k = 0; k < 30; k++) {
      let x, z;
      if (c && Math.random() < 0.8) {
        const a = rand(0, Math.PI * 2), d = rand(3, 15);
        x = c.x + Math.sin(a) * d; z = c.z + Math.cos(a) * d;
      } else {
        const a = Math.atan2(b.x, b.z) + rand(-0.35, 0.35), r = rand(GANG_MIN + 5, GANG_MAX - 5);
        x = Math.sin(a) * r; z = Math.cos(a) * r;
      }
      if (inGangLand(x, z) && !inside(x, z, SOLID, 1)) return { x, z };
    }
    return null;
  }
  // A new gang rides in at a fresh camp, well away from any player. Survivors of the old gang (stragglers who ran
  // off) head over to join it, so there are always six.
  function spawnGang() {
    let camp = null;
    for (let k = 0; k < 40 && !camp; k++) {
      const a = rand(0, Math.PI * 2), r = rand(GANG_MIN + 30, GANG_MAX - 30), x = Math.sin(a) * r, z = Math.cos(a) * r;
      let ok = !inside(x, z, BOXES, 1.2);
      for (const p of players.values()) if (p.seen && !p.dead && Math.hypot(p.p[0] - x, p.p[2] - z) < 120) ok = false;
      if (ok) camp = { x, z };
    }
    if (!camp) { const a = rand(0, Math.PI * 2); camp = { x: Math.sin(a) * 215, z: Math.cos(a) * 215 }; }
    const survivors = [...npcs.values()].filter(n => n.role === 'extreme' && !n.dead);
    for (let i = survivors.length; i < GANG_COUNT; i++) {
      const n = spawn('extreme'), a = rand(0, Math.PI * 2), d = i === survivors.length ? 0 : rand(5, 25);
      n.x = camp.x + Math.sin(a) * d; n.z = camp.z + Math.cos(a) * d; stepOut(n); n.y = groundAt(n.x, n.z);
    }
    for (const n of survivors) if (n.mode !== 'hunt') { n.mode = 'roam'; n.target = { x: camp.x + rand(-8, 8), z: camp.z + rand(-8, 8) }; }
    gangDeathAt = null; gangBackAt = 0; gangFewSince = 0;
  }
  // Beaten: everyone dead, or only one or two left and they've scattered well away from where the last of them
  // fell, or they've been down to one or two for a minute
  function checkGang() {
    if (gangBackAt) return;
    const alive = [...npcs.values()].filter(n => n.role === 'extreme' && !n.dead);
    if (alive.length <= 2 && !gangFewSince) gangFewSince = now();
    const beaten = !alive.length || (alive.length <= 2 && gangDeathAt &&
      (alive.every(n => Math.hypot(n.x - gangDeathAt.x, n.z - gangDeathAt.z) > 60) || now() - gangFewSince > 60));
    if (beaten) gangBackAt = now() + rand(30, 60);
  }
  function gangAlert(b, tg) {
    for (const n of npcs.values()) {
      if (n.role !== 'extreme' || n.dead || n === b || n.mode === 'hunt') continue;
      if (Math.hypot(n.x - b.x, n.z - b.z) < 60) huntFor(n, tg);
    }
  }

  // ---------- the bandit ----------
  function targetPos(tg) {
    if (!tg) return null;
    if (tg.type === 'player') { const p = players.get(tg.id); return p && !p.dead && p.seen && !p.house ? { x: p.p[0], y: p.p[1], z: p.p[2] } : null; }
    const n = npcs.get(tg.id);
    return n && !n.dead ? { x: n.x, y: n.y, z: n.z } : null;
  }
  // somewhere round the edge of town a bandit can walk straight to (or the first leg of the way there)
  function outskirts(b, rMin, rMax) {
    let out = null;
    for (let k = 0; k < 40; k++) {
      const a = k < 15 ? Math.atan2(b.x, b.z) + rand(-0.8, 0.8) : rand(0, Math.PI * 2), r = rand(rMin, rMax), x = Math.sin(a) * r, z = Math.cos(a) * r;
      if (inside(x, z, SOLID, 1)) continue;
      out = out || { x, z };
      if (walkable(b, x, z, SOLID)) return { x, z };
    }
    return (out && detourTarget(b, out)) || out;
  }
  // A point beside whatever is in the way: reachable in a straight line, as close to the target as possible
  function detourTarget(b, tp) {
    const base = Math.atan2(tp.x - b.x, tp.z - b.z);
    let best = null, bestScore = Infinity;
    for (const off of [0.5, -0.5, 0.9, -0.9, 1.3, -1.3, 1.8, -1.8]) {
      for (const r of [6, 10, 14]) {
        const x = b.x + Math.sin(base + off) * r, z = b.z + Math.cos(base + off) * r;
        if (inside(x, z, SOLID, 1.0) || !walkable(b, x, z, SOLID)) continue;
        const score = Math.hypot(tp.x - x, tp.z - z) + (blocked(x, z, tp.x, tp.z, SOLID, 0.7) ? 8 : 0);
        if (score < bestScore) { bestScore = score; best = { x, z }; }
      }
    }
    return best;
  }
  function huntFor(b, tg) {
    if (b.dead) return;
    b.mode = 'hunt'; b.sawAt = now(); b.prey = tg; b.standing = false; b.detour = false; b.shotsLeft = Math.floor(rand(2, 5)); b.nextShot = now() + rand(0.9, 1.4);
  }
  // the bandit close by someone is holding their gun on, if any (and if he sees them: in front of him, nothing in between)
  function aimedAt(p, m) {
    if (!m.eq || !(m.aimT > 0.7) || p.dead || p.house || !isFinite(m.yaw) || !isFinite(m.pitch)) return null;
    const dx = -Math.sin(m.yaw), dz = -Math.cos(m.yaw);
    let best = null, bestD = AIM_R;
    for (const b of npcs.values()) {
      if (!isBandit(b) || b.dead) continue;
      const bx = b.x - p.p[0], bz = b.z - p.p[2], d = Math.hypot(bx, bz);
      if (d > bestD || bx * dx + bz * dz <= 0 || Math.abs(bx * dz - bz * dx) > 0.9) continue;
      if (Math.abs(p.p[1] + 1.6 + Math.tan(m.pitch) * d - (b.y + 1)) > 1.4) continue;        // over his head, or at the ground
      if (d > 0.5 && (bx * Math.sin(b.ry) + bz * Math.cos(b.ry)) / d < SIGHT) continue;       // behind his back
      if (blocked(p.p[0], p.p[2], b.x, b.z, WALLS, 0)) continue;
      best = b; bestD = d;
    }
    return best;
  }
  function chooseRaid(b) {
    // players out in the open are much more likely to be picked than folk in town
    const options = [];
    for (const p of players.values()) {
      if (!p.seen || p.dead || p.house) continue;
      const out = Math.hypot(p.p[0], p.p[2]) > TOWN_R;
      options.push({ w: out ? 6 : 1.5, tg: { type: 'player', id: p.id } });
    }
    for (const n of npcs.values()) if (!n.dead && !isBandit(n)) options.push({ w: 0.6, tg: { type: 'npc', id: n.id } });
    let sum = 0; for (const o of options) sum += o.w;
    let r = Math.random() * sum;
    for (const o of options) { r -= o.w; if (r <= 0) return o.tg; }
    return null;
  }
  const PARTS = [['body', 32], ['heart', 12], ['larm', 10], ['rarm', 10], ['lthigh', 7], ['rthigh', 7], ['lshin', 5], ['rshin', 5], ['head', 7]];
  function randomPart() {
    let r = Math.random() * 95;   // the weights add up to 95
    for (const [part, w] of PARTS) { r -= w; if (r <= 0) return part; }
    return 'body';
  }
  function banditFire(b, tp) {
    const d = Math.hypot(tp.x - b.x, tp.z - b.z);
    const hit = Math.random() < Math.min(0.85, Math.max(0.4, 0.97 - d / 55));
    const i = b.shotIdx % 6; b.shotIdx++;
    b.recoil = 1;
    const m = { t: 'shot', id: b.id, i };
    if (hit) {
      const part = randomPart();
      m.target = b.prey.type === 'player' ? b.prey.id : b.prey.id; m.part = part; m.k = 'body';
      m.h = [r3(tp.x), r3(tp.y + 1.2), r3(tp.z)]; m.nv = [r3((b.x - tp.x) / (d || 1)), 0, r3((b.z - tp.z) / (d || 1))];
      if (b.prey.type === 'npc') npcHit(npcs.get(b.prey.id), part, { type: 'npc', id: b.id });
    } else {
      const gx = tp.x + rand(-1.8, 1.8), gz = tp.z + rand(-1.8, 1.8);
      m.h = [r3(gx), r3(groundAt(gx, gz)), r3(gz)]; m.nv = [0, 1, 0]; m.k = 'sand'; m.c = 0xd8b27c;
    }
    broadcast(m);
  }
  function banditTick(b, dt) {
    const t = now();
    b.recoil = Math.max(0, b.recoil - dt * 6);
    if (b.mode === 'roam' && b.role === 'extreme') {
      b.eq = false; b.aimT = Math.max(0, b.aimT - dt * 3);
      if (t > b.nextLook) {           // anyone riding into gang country gets noticed
        b.nextLook = t + 2;
        for (const p of players.values()) {
          if (!p.seen || p.dead || p.house) continue;
          if (Math.hypot(p.p[0] - b.x, p.p[2] - b.z) < 45 && Math.random() < 0.5) {
            const tg = { type: 'player', id: p.id };
            huntFor(b, tg); gangAlert(b, tg); return;
          }
        }
      }
      if (!b.target && t > b.waitUntil) b.target = gangWander(b);
      if (b.target) { if (walkTo(b, 1.4, dt)) b.waitUntil = t + rand(3, 12); } else { b.st = 'idle'; b.ts = 1; }
      return;
    }
    if (b.mode === 'roam') {
      b.eq = false; b.aimT = Math.max(0, b.aimT - dt * 3);
      if (t > b.nextLook) {           // keeps an eye out for anyone wandering out of town
        b.nextLook = t + 5;
        for (const p of players.values()) {
          if (!p.seen || p.dead || p.house) continue;
          const pr = Math.hypot(p.p[0], p.p[2]), d = Math.hypot(p.p[0] - b.x, p.p[2] - b.z);
          if (pr > TOWN_R && d < 70 && Math.random() < 0.25) { huntFor(b, { type: 'player', id: p.id }); return; }
        }
      }
      if (t > b.nextRaid) {
        b.nextRaid = t + rand(40, 90);
        const tg = chooseRaid(b);
        if (tg && Math.random() < 0.6) { huntFor(b, tg); return; }
      }
      if (!b.target && t > b.waitUntil) b.target = outskirts(b, 60, 80);
      if (b.target) { if (walkTo(b, 1.4, dt)) b.waitUntil = t + rand(3, 10); } else { b.st = 'idle'; b.ts = 1; }
      return;
    }
    if (b.mode === 'hunt') {
      const tp = targetPos(b.prey);
      if (!tp || (b.role === 'extreme' && Math.hypot(tp.x, tp.z) < GANG_MIN - 50)) { b.mode = 'retreat'; b.target = null; return; }
      const d = Math.hypot(tp.x - b.x, tp.z - b.z);
      const clear = !blocked(b.x, b.z, tp.x, tp.z, WALLS, 0.1);
      if (clear) b.sawAt = t;
      else if (t - b.sawAt > 30) { b.mode = 'retreat'; b.target = null; b.standing = false; return; }      // can't get at them (in the church, say): gives up
      b.eq = d < (b.role === 'extreme' ? 60 : 35);
      // stand and shoot within 18 m; once standing, only move again when they get past 24 m (no stop-start dance)
      const inRange = clear && d <= (b.standing ? 24 : 18);
      if (!inRange) {                  // close in (around buildings if they're in the way)
        b.standing = false;
        b.aimT = Math.max(0, b.aimT - dt * 3);
        const direct = walkable(b, tp.x, tp.z, SOLID);
        if (direct) {                  // straight at them, following as they move
          if (b.detour || !b.target || Math.hypot(b.target.x - tp.x, b.target.z - tp.z) > 2) { b.target = { x: tp.x, z: tp.z }; b.detour = false; }
        } else if (!b.detour || !b.target || t > (b.repath || 0)) {   // pick one way round the building and stick to it
          b.target = detourTarget(b, tp) || { x: tp.x, z: tp.z };
          b.detour = true; b.repath = t + 3;
        }
        // run only with a reason: a clear run at someone far off, or a fresh bullet wound
        const hurt = t - (b.hitAt || 0) < 6;
        const run = direct && (d > 30 || hurt);
        if (walkTo(b, run ? 4.2 : 1.6, dt)) b.detour = false;
        b.nextShot = Math.max(b.nextShot, t + 0.8);
        return;
      }
      // in range with a clear line: stand, aim, fire a few shots
      b.standing = true; b.detour = false;
      b.target = null;
      b.ry = Math.atan2(-(tp.x - b.x), -(tp.z - b.z));
      b.st = 'aimIdle'; b.ts = 1;
      b.aimT = Math.min(1, b.aimT + dt * 2.5);
      if (t >= b.nextShot && b.aimT > 0.9 && t >= b.noShootUntil) {
        banditFire(b, tp);
        b.shotsLeft--;
        b.nextShot = t + rand(1.1, 1.6);
        if (b.shotsLeft <= 0) { b.mode = 'retreat'; b.target = null; b.standing = false; }
      }
      return;
    }
    // retreat: back out of town, gun away after a bit
    if (!b.target) {
      b.target = b.role === 'extreme' ? gangWander(b) || outskirts(b, GANG_MIN + 10, GANG_MAX - 10) : outskirts(b, 65, 80);
      if (!b.leaving) { b.leaving = true; b.holsterAt = t + 2; }
    }
    if (t > (b.holsterAt || 0)) b.eq = false;
    b.aimT = Math.max(0, b.aimT - dt * 3);
    const hurt = t - (b.hitAt || 0) < 6;
    const away = b.role === 'extreme' ? GANG_MIN : 58;
    if (b.target && walkTo(b, hurt ? 4.2 : 1.4, dt) && Math.hypot(b.x, b.z) > away) { b.mode = 'roam'; b.leaving = false; b.eq = false; b.waitUntil = t + rand(3, 8); }
  }

  // ---------- townsfolk + merchant ----------
  function folkTick(n, dt) {
    const t = now();
    if (n.role === 'clergy') { n.st = 'idle'; n.ts = 1; n.ry = Math.PI; return; }   // keeps to the pulpit, even when shooting starts
    if (t < n.fleeUntil) {
      if (!n.target) n.target = fleeTarget(n, n.x, n.z);
      if (n.target) { if (walkTo(n, 4.2, dt)) n.target = fleeTarget(n, n.x, n.z); } else { n.st = 'idle'; n.ts = 1; }
      return;
    }
    if (n.role === 'merchant') {
      if (n.atStore) { n.st = 'idle'; n.ts = 1; n.ry = Math.PI / 2; return; }      // on the porch, facing the street
      if (!n.target) n.target = Math.hypot(n.x - STORE_FRONT.x, n.z - STORE_FRONT.z) < 0.5 ? { x: STORE_SPOT.x, z: STORE_SPOT.z } : { x: STORE_FRONT.x, z: STORE_FRONT.z };
      if (blocked(n.x, n.z, n.target.x, n.target.z, WALLS, 0.6) && n.target.x === STORE_FRONT.x) {
        n.target = wanderTarget(n);      // something in the way: step round it first
        if (!n.target) return;
      }
      if (walkTo(n, 1.4, dt)) {
        if (Math.hypot(n.x - STORE_SPOT.x, n.z - STORE_SPOT.z) < 0.3) n.atStore = true;
      }
      return;
    }
    if (t < (n.talkUntil || 0)) {          // someone is talking to them: they stop and face them
      const q = players.get(n.talkTo);
      if (q) n.ry = Math.atan2(n.x - q.p[0], n.z - q.p[2]);
      n.st = 'idle'; n.ts = 1;
      return;
    }
    if (n.target) { if (walkTo(n, 1.4, dt)) n.waitUntil = t + rand(2, 9); return; }
    n.st = 'idle'; n.ts = 1;
    if (t > n.waitUntil) n.target = wanderTarget(n);
  }

  // ---------- animals ----------
  const herd = { x: 0, z: 0, moveAt: 0 };          // where the deer tend to be
  function beastSpot(kind) {                       // somewhere for a new one, out of reach of any player
    let x = 0, z = 0;
    for (let k = 0; k < 200; k++) {
      const L = kind === 'deer' ? DEER_LAND : kind === 'lion' ? LION_LAND : [-280, 280, -280, 280];
      x = rand(L[0], L[1]); z = rand(L[2], L[3]);
      if (inside(x, z, SOLID, 1.2) || (kind === 'wolf' && Math.hypot(x, z) < WOLF_MIN)) continue;
      if (kind === 'deer' && Math.hypot(x - herd.x, z - herd.z) < 50) continue;       // (it walks over to the others)
      if (k < 100 && [...players.values()].some(p => p.seen && !p.dead && Math.hypot(p.p[0] - x, p.p[2] - z) < 60)) continue;
      break;
    }
    return { x, z };
  }
  function spawnBeast(kind, at) {
    const q = at || beastSpot(kind), id = 'beast:' + (++seq);
    beasts.set(id, { id, kind, x: q.x, z: q.z, y: groundAt(q.x, q.z), ry: rand(0, Math.PI * 2), hp: BEASTS[kind].hp, st: 'idle', target: null, waitUntil: now() + rand(0, 6),
      dead: false, diedAt: 0, prey: null, lostAt: 0, path: null, leap: null, runUntil: 0, wary: new Map() });      // wary: players it leaves alone for now -> until when
  }
  herd.x = rand(DEER_LAND[0] + 40, DEER_LAND[1] - 40); herd.z = rand(DEER_LAND[2] + 40, DEER_LAND[3] - 40);
  for (let i = 0; i < BEASTS.deer.count; i++) {
    const a = rand(0, Math.PI * 2), d = rand(2, 14), q = { x: herd.x + Math.sin(a) * d, z: herd.z + Math.cos(a) * d };
    spawnBeast('deer', q); stepOut([...beasts.values()].pop());
  }
  for (const kind of ['lion', 'wolf']) for (let i = 0; i < BEASTS[kind].count; i++) spawnBeast(kind);
  function beastHit(v, part, p) {
    if (v.dead) return;
    v.hp -= part === 'head' ? 100 : 34;
    if (v.hp > 0) return;
    v.dead = true; v.diedAt = now(); v.st = 'dead'; v.target = null; v.prey = null; v.leap = null; v.y = groundAt(v.x, v.z);
    beastsBack.push({ kind: v.kind, at: now() + rand(BEASTS[v.kind].back[0], BEASTS[v.kind].back[1]) });
    sendTo(p.id, { t: 'beastKill', kind: v.kind });
  }
  // a step at a run towards a spot, round whatever is in the way; false: it's not a straight run
  function chase(v, tx, tz, speed, dt) {
    const t = now(), tp = { x: tx, z: tz }, direct = walkable(v, tx, tz, SOLID);
    if (direct) v.path = null;
    else if (!v.path || t > v.repath || Math.hypot(v.path.x - v.x, v.path.z - v.z) < 1) { v.path = detourTarget(v, tp) || tp; v.repath = t + 2; }
    const g = v.path || tp, gd = Math.hypot(g.x - v.x, g.z - v.z), step = Math.min(gd, speed * dt);
    if (inside(v.x, v.z, SOLID, 0.3)) stepOut(v);
    const way = gd > 0.05 ? wayRound(v, Math.atan2(g.x - v.x, g.z - v.z), step, 0.4) : null;
    if (way === null) { v.st = 'idle'; return direct; }
    v.x += Math.sin(way) * step; v.z += Math.cos(way) * step; v.y = groundAt(v.x, v.z);
    v.ry = Math.atan2(-Math.sin(way), -Math.cos(way)); v.st = 'run';
    return direct;
  }
  const prey = id => { const p = players.get(id); return p && p.seen && !p.dead && !p.house ? p : null; };
  // the mountain lion and the wolves: go for a player who comes close. True while they are at it.
  function hunt(v, dt) {
    const t = now(), K = BEASTS[v.kind];
    let p = prey(v.prey);
    const dist = q => Math.hypot(q.p[0] - v.x, q.p[2] - v.z);
    if (v.leap) {                      // in the air: it follows whoever it jumped at
      const L = v.leap, k = Math.min(1, (t - L.at) / 0.45);
      if (p) {
        const d = Math.hypot(p.p[0] - L.x, p.p[2] - L.z) || 1, far = Math.max(0, Math.min(8, d - 0.7)) * k;
        const nx = L.x + (p.p[0] - L.x) / d * far, nz = L.z + (p.p[2] - L.z) / d * far;
        if (!inside(nx, nz, SOLID, 0.2)) { v.x = nx; v.z = nz; }
        v.ry = Math.atan2(v.x - p.p[0], v.z - p.p[2]);
      }
      v.y = groundAt(v.x, v.z) + Math.sin(k * Math.PI) * 0.9; v.st = 'leap';
      if (k < 1) return true;
      v.leap = null; v.y = groundAt(v.x, v.z);
      if (p && dist(p) < 2.2) {
        sendTo(p.id, { t: 'mauled' });
        v.wary.set(p.id, t + 15); v.prey = null; v.waitUntil = t + 4;
        return false;
      }
      return true;
    }
    if (p && dist(p) > K.hunts * 1.6) p = null;
    if (!p) {
      let best = K.hunts;
      for (const q of players.values()) if (prey(q.id) && !(v.wary.get(q.id) > t) && dist(q) <= best) { best = dist(q); p = q; }
      v.lostAt = t; v.path = null;
    }
    v.prey = p ? p.id : null;
    if (!p) return false;
    v.target = null;
    const d = dist(p), high = p.p[1] - groundAt(p.p[0], p.p[2]) > 2.5, reach = v.kind === 'lion' ? 5 : 1.5;
    const clear = !high && !blocked(v.x, v.z, p.p[0], p.p[2], WALLS, 0);
    if (clear && d < reach) {
      v.ry = Math.atan2(v.x - p.p[0], v.z - p.p[2]);
      if (v.kind === 'lion') { v.leap = { at: t, x: v.x, z: v.z }; v.st = 'leap'; return true; }
      sendTo(p.id, { t: 'bitten', part: (Math.random() < 0.5 ? 'l' : 'r') + (Math.random() < 0.5 ? 'thigh' : 'shin') });     // half the bites are deadly
      v.wary.set(p.id, t + 20); v.prey = null; v.runUntil = t + 6;         // one bite, then it makes off
      const a = Math.atan2(v.x - p.p[0], v.z - p.p[2]);
      v.target = { x: v.x + Math.sin(a) * 45, z: v.z + Math.cos(a) * 45 };
      return false;
    }
    if (chase(v, p.p[0], p.p[2], K.run, dt) && clear) v.lostAt = t;
    else if (t - v.lostAt > 12) { v.wary.set(p.id, t + 20); v.prey = null; }           // can't get at them (in the church, say)
    return true;
  }
  function beastTick(v, dt) {
    const t = now(), K = BEASTS[v.kind];
    if (K.hunts && t > v.runUntil && hunt(v, dt)) return;
    if (t < v.runUntil && v.target) { if (Math.hypot(v.target.x - v.x, v.target.z - v.z) < 2) v.runUntil = 0; else { chase(v, v.target.x, v.target.z, K.run, dt); return; } }
    else if (v.runUntil) { v.runUntil = 0; v.target = null; }
    if (v.target) { if (walkTo(v, K.walk, dt)) v.waitUntil = t + (v.kind === 'deer' ? rand(4, 20) : rand(2, 8)); return; }
    v.st = 'idle';
    if (t < v.waitUntil) return;
    v.waitUntil = t + 1;                                   // (nowhere to go found: try again soon)
    if (v.kind === 'deer') {                               // near the others, now and then a little way off
      for (let k = 0; k < 12; k++) {
        const a = rand(0, Math.PI * 2), d = Math.random() < 0.15 ? rand(18, 35) : rand(1, 13), x = herd.x + Math.sin(a) * d, z = herd.z + Math.cos(a) * d;
        if (!inside(x, z, SOLID, 1.2)) { v.target = { x, z }; return; }
      }
    } else if (v.kind === 'lion') {                        // slowly towards the deer, and then it prowls round them
      let near = null, best = Infinity;
      for (const q of beasts.values()) if (q.kind === 'deer' && !q.dead) { const d = Math.hypot(q.x - v.x, q.z - v.z); if (d < best) { best = d; near = q; } }
      if (near) {
        const a = Math.atan2(v.x - near.x, v.z - near.z) + (best < 25 ? rand(-1, 1) : 0);
        const x = near.x + Math.sin(a) * rand(9, 14), z = near.z + Math.cos(a) * rand(9, 14), d = Math.hypot(x - v.x, z - v.z) || 1, far = Math.min(1, 25 / d);      // (a stretch at a time: they move)
        v.target = { x: v.x + (x - v.x) * far, z: v.z + (z - v.z) * far };
        if (best > 25) v.waitUntil = 0;
      }
    } else {
      for (let k = 0; k < 20; k++) {
        const a = rand(0, Math.PI * 2), d = rand(10, 45), x = v.x + Math.sin(a) * d, z = v.z + Math.cos(a) * d;
        if (Math.max(Math.abs(x), Math.abs(z)) > 285 || (Math.hypot(x, z) < WOLF_MIN && Math.hypot(x, z) < Math.hypot(v.x, v.z)) || inside(x, z, SOLID, 1.2)) continue;
        v.target = { x, z }; return;
      }
    }
  }
  function beastsTick(t) {
    if (t > herd.moveAt) {                                 // the whole herd drifts about its country
      if (herd.moveAt) {
        herd.x = Math.min(DEER_LAND[1] - 20, Math.max(DEER_LAND[0] + 20, herd.x + rand(-35, 35)));
        herd.z = Math.min(DEER_LAND[3] - 20, Math.max(DEER_LAND[2] + 20, herd.z + rand(-35, 35)));
      }
      herd.moveAt = t + rand(60, 120);
    }
    for (const v of beasts.values()) {
      if (!v.dead) beastTick(v, TICK);
      else if (t - v.diedAt > BODY_STAYS) beasts.delete(v.id);
    }
    const live = [...beasts.values()].filter(v => !v.dead && !v.leap);      // they don't stand in one another
    for (let i = 0; i < live.length; i++) for (let j = 0; j < i; j++) {
      const v = live[i], w = live[j], dx = v.x - w.x, dz = v.z - w.z, d = Math.hypot(dx, dz);
      if (d >= 1.9) continue;
      const push = Math.min(0.03, (1.9 - d) / 2), ux = d > 0.01 ? dx / d : 1, uz = d > 0.01 ? dz / d : 0;
      for (const [q, k] of [[v, push], [w, -push]]) {
        const x = q.x + ux * k, z = q.z + uz * k;
        if (!inside(x, z, SOLID, 0.4)) { q.x = x; q.z = z; q.y = groundAt(x, z); }
      }
    }
    for (let i = beastsBack.length - 1; i >= 0; i--) if (t >= beastsBack[i].at) { spawnBeast(beastsBack[i].kind); beastsBack.splice(i, 1); }
    broadcast({ t: 'beasts', l: [...beasts.values()].map(v => ({ id: v.id, kind: v.kind, p: [r3(v.x), r3(v.y), r3(v.z)], ry: r3(v.ry), st: v.st })) });
  }

  function tick() {
    const t = now();
    beastsTick(t);
    for (const n of npcs.values()) {
      if (n.dead) {
        if (t - n.diedAt > 90) {        // the body is gone; any money left on it stays as a bag
          dropBag(n.x, n.y, n.z, n.loot);
          npcs.delete(n.id);
        }
        continue;
      }
      let loss = 0;
      for (const b of n.bleedOuts) loss += (t - b.start) / b.dur;
      if (loss >= 1) { npcDie(n); continue; }
      if (isBandit(n)) banditTick(n, TICK); else folkTick(n, TICK);
    }
    for (const v of horses.values()) if (v.come) horseTick(v, TICK);
    if (gangBackAt && t >= gangBackAt) spawnGang();
    else if (gangDeathAt) checkGang();               // a straggler may wander off later
    for (let i = respawns.length - 1; i >= 0; i--) if (t >= respawns[i].at) { spawn(respawns[i].role); respawns.splice(i, 1); }
    for (const v of loots.values()) if (v.until && t > v.until) { loots.delete(v.id); lootsDirty = true; }
    let tentsGone = false;
    for (const v of tents.values()) if (v.goneAt && t > v.goneAt) { rememberAway(v, 'tent', packTent(v)); tents.delete(v.id); tentsGone = true; }   // owner still away: it's back when they are
    if (tentsGone) sendTents();
    let horsesGone = false;
    for (const v of horses.values()) {
      const away = v.goneAt && t > v.goneAt && !v.rider;       // owner still away (and nobody riding it): it's back when they are
      if (away && !v.dead) rememberAway(v, 'horse', packHorse(v));
      if (away || (v.dead && t > v.diedAt + 30)) { horses.delete(v.id); horsesGone = true; }   // (or a dead one's body is taken away)
    }
    if (horsesGone) sendHorses();

    // the gang's camp fire smokes while nobody is near them
    let smoke = null;
    const gang = [...npcs.values()].filter(n => n.role === 'extreme' && !n.dead);
    if (gang.length) {
      let near = false;
      for (const q of players.values()) {
        if (!q.seen || q.dead) continue;
        if (gang.some(n => Math.hypot(n.x - q.p[0], n.z - q.p[2]) < SMOKE_R)) { near = true; break; }
      }
      if (!near) {
        let sx = 0, sz = 0;
        for (const n of gang) { sx += n.x; sz += n.z; }
        sx /= gang.length; sz /= gang.length;
        smoke = [r3(sx), r3(groundAt(sx, sz)), r3(sz)];
      }
    }

    const l = [];
    for (const n of npcs.values()) {
      l.push({
        id: n.id, nm: n.name, tg: n.tag, r: n.role, g: n.kind, hat: n.hat, pon: n.pon || 0,
        p: [r3(n.x), r3(n.y), r3(n.z)], ry: r3(n.ry), yaw: r3(n.ry), pitch: 0,
        st: n.st, ts: r3(n.ts), eq: n.eq, aimT: r3(n.aimT), recoil: r3(n.recoil || 0), reloadT: 0,
        dead: n.dead, loot: n.dead ? n.loot : 0, bl: !n.dead && n.bleedOuts.length ? 1 : undefined,      // bl: leaves a trail of blood
      });
    }
    broadcast({ t: 'npcs', l, smoke });
    if (lootsDirty) { lootsDirty = false; broadcast({ t: 'loots', l: lootList() }); }
  }
  setInterval(tick, TICK * 1000);

  setInterval(() => {                  // leaderboard: most kills, then most money
    const rows = [];
    for (const p of players.values()) if (p.seen && p.name) rows.push({ id: p.id, name: p.name, kills: p.kills, money: p.money });
    rows.sort((a, b) => b.kills - a.kills || b.money - a.money);
    const json = JSON.stringify(rows.slice(0, 8));
    if (json !== boardJson) { boardJson = json; broadcast({ t: 'board', rows: rows.slice(0, 8) }); }
  }, 1000);

  // ---------- messages from players ----------
  // Returns true when the message is for the server only (not passed on to other players).
  function onMessage(id, m) {
    const p = player(id);
    const t = now();
    // requests carry where the player stands right now (state updates come only 20 times a second)
    if (m.t !== 's' && Array.isArray(m.p) && m.p.length === 3 && m.p.every(v => typeof v === 'number' && isFinite(v))) p.p = m.p;
    switch (m.t) {
      case 's': {
        if (Array.isArray(m.p) && m.p.length === 3 && m.p.every(v => typeof v === 'number' && isFinite(v))) p.p = m.p;
        if (typeof m.n === 'string' && m.n !== p.name) rename(p, m.n);
        if (m.g === 'joe' || m.g === 'erika') p.kind = m.g;
        const wasDead = p.dead;
        p.dead = !!m.dead;
        for (const v of horses.values()) if (v.pass === id && (p.dead || (!m.mt && t - v.passAt > 1.5))) { v.pass = null; sendHorses(); }
        for (const v of horses.values()) if (v.rider === id) {
          if (p.dead || (!m.mt && t - v.mountedAt > 1.5)) { getOff(v); sendHorses(); }   // died in the saddle (or the client says it got off; not a state sent before it knew)
          else { v.x = p.p[0]; v.y = p.p[1]; v.z = p.p[2]; if (typeof m.ry === 'number' && isFinite(m.ry)) v.ry = m.ry; }
        }
        p.seen = true;
        const b = aimedAt(p, m);
        if (!b) p.aimAt = null;
        else if (p.aimAt !== b.id) { p.aimAt = b.id; p.aimSince = t; }
        else if (t - p.aimSince > AIM_TIME && !(b.mode === 'hunt' && b.prey && b.prey.type === 'player')) {      // (already fighting a player: he sticks with them)
          const tg = { type: 'player', id };
          huntFor(b, tg);
          if (b.role === 'extreme') gangAlert(b, tg);
        }
        const hs = houses.get(p.house);
        if (hs && Math.hypot(p.p[0] - hs.x, p.p[2] - hs.z) > 12) p.house = null;
        const body = loots.get('p:' + id);
        if (wasDead && !p.dead && body) { body.body = false; body.until = t + 300; lootsDirty = true; }   // they rode on: the money stays as a bag
        return false;
      }
      case 'shot': {
        if (typeof m.target === 'string' && m.target.indexOf('npc:') === 0 && typeof m.part === 'string') {
          const n = npcs.get(m.target);
          if (n) npcHit(n, m.part, { type: 'player', id });
        }
        if (typeof m.target === 'string' && m.target.indexOf('horse:') === 0) {
          const v = horses.get(m.target);
          if (v && !v.dead) {
            v.hp -= m.part === 'head' ? 100 : 34;
            if (v.hp <= 0) {
              v.dead = true; v.diedAt = t; v.rider = null; v.pass = null;
              rememberAway(v, 'horse', null);
              const o = players.get(v.owner);
              if (o && o.id !== id) tell(o, `${p.name || 'Someone'} shot your horse dead`);
              else if (o) tell(o, 'You shot your own horse');
              sendHorses();
            }
          }
        }
        if (typeof m.target === 'string' && m.target.indexOf('beast:') === 0 && beasts.has(m.target)) beastHit(beasts.get(m.target), m.part, p);
        if (m.k === 'eagle' && typeof m.et === 'number' && (!eagle || Date.now() > eagle.backAt)) {
          eagle = { et: m.et, taken: false, backAt: m.et + eagleWait(m.et) };
        }
        // folk near a gunshot run for cover
        for (const n of npcs.values()) if (Math.hypot(n.x - p.p[0], n.z - p.p[2]) < 20) scare(n, p.p[0], p.p[2], rand(5, 8));
        // a bandit close by who sees the shot aimed his way shoots back (and his gang with him)
        if (Array.isArray(m.d) && m.d.length === 3 && m.d.every(v => typeof v === 'number' && isFinite(v)) && !p.dead) {
          const dl = Math.hypot(m.d[0], m.d[2]);
          if (dl > 0.05) {
            const dx = m.d[0] / dl, dz = m.d[2] / dl;
            for (const b of npcs.values()) {
              if (!isBandit(b) || b.dead || (b.mode === 'hunt' && b.prey && b.prey.id === id)) continue;
              const bx = b.x - p.p[0], bz = b.z - p.p[2], d = Math.hypot(bx, bz);
              if (d > 30 || d < 0.1) continue;
              const along = bx * dx + bz * dz, off = Math.abs(bx * dz - bz * dx);
              if (along > 0 && (off < 3 || off / d < Math.sin(0.44))) {     // within ~25 degrees, or 3 m of the line
                huntFor(b, { type: 'player', id });
                b.nextShot = Math.min(b.nextShot, now() + rand(0.5, 0.9));
                if (b.role === 'extreme') gangAlert(b, { type: 'player', id });
              }
            }
          }
        }
        return false;
      }
      case 'died': {
        if (p.dead) return false;
        p.dead = true; p.house = null;
        if (typeof m.by === 'string' && players.has(m.by) && m.by !== id) {
          const k = players.get(m.by); k.kills++; sendMe(k); boardJson = '';
        }
        if (p.money > 0) {             // whatever they carried stays on the body for someone to take
          loots.set('p:' + id, { id: 'p:' + id, x: p.p[0], y: p.p[1], z: p.p[2], amount: p.money, body: true });
          p.money = 0; sendMe(p); lootsDirty = true; boardJson = '';
        }
        return false;
      }
      case 'loot': {
        if (typeof m.lid !== 'string') return true;
        let amount = 0;
        const n = npcs.get(m.lid);
        if (n && n.dead && n.loot > 0 && Math.hypot(n.x - p.p[0], n.z - p.p[2]) < 3.5) { amount = n.loot; n.loot = 0; }
        const v = loots.get(m.lid);
        if (v && v.item && !p.dead && Math.hypot(v.x - p.p[0], v.z - p.p[2]) < 3.5) {      // a dropped item
          if (!canHold(p, v.item)) { tell(p, 'Your satchel is full'); return true; }
          addItem(p, v.item, v.n); loots.delete(v.id); lootsDirty = true; sendMe(p);
          tell(p, v.n > 1 ? `Picked up ${v.n} ${itemName(v.item)}` : `Picked up the ${itemName(v.item)}`);
          return true;
        }
        if (v && v.amount > 0 && Math.hypot(v.x - p.p[0], v.z - p.p[2]) < 3.5) { amount = v.amount; loots.delete(v.id); lootsDirty = true; }
        if (amount > 0 && !p.dead) { p.money += amount; sendMe(p); tell(p, `Looted $${amount}`); boardJson = ''; }
        return true;
      }
      case 'pickupEagle': {
        if (!eagle || eagle.taken || eagle.et !== m.et || Date.now() > eagle.backAt || p.dead) return true;
        if (!canHold(p, 'eagle')) { tell(p, 'Your satchel is full'); return true; }
        eagle.taken = true;
        p.inv.eagle = (p.inv.eagle || 0) + 1;
        sendMe(p);
        broadcast({ t: 'eagleTaken', et: eagle.et, by: id });
        return true;
      }
      case 'pickBeast': {              // a dead animal goes into the satchel
        const v = beasts.get(m.bid);
        if (!v || !v.dead || p.dead || Math.hypot(v.x - p.p[0], v.z - p.p[2]) > 4) return true;
        if (!canHold(p, v.kind)) { tell(p, 'Your satchel is full'); return true; }
        addItem(p, v.kind, 1); beasts.delete(v.id);
        sendMe(p); tell(p, `Picked up the ${itemName(v.kind)}`);
        return true;
      }
      case 'buy': case 'sell': {
        let merchant = null;
        for (const n of npcs.values()) if (n.role === 'merchant' && !n.dead) merchant = n;
        if (!merchant || Math.hypot(merchant.x - p.p[0], merchant.z - p.p[2]) > 5 || p.dead) { tell(p, 'The merchant is not here'); return true; }
        if (m.t === 'buy') {
          const price = SHOP[m.item];
          if (!price) return true;
          if (p.money < price) { tell(p, 'Not enough money'); return true; }
          if (m.item === 'horse') {    // not carried: it waits in the street; one each, a new one replaces the old
            let replaced = false;
            for (const v of horses.values()) if (v.owner === id) { horses.delete(v.id); replaced = !v.dead || replaced; }
            const sp = horseSpot(), hid = 'horse:' + (++seq);
            horses.set(hid, { id: hid, owner: id, uid: p.uid, name: p.name, x: sp.x, y: groundAt(sp.x, sp.z), z: sp.z, ry: Math.PI / 2,
              c: Math.floor(rand(0, HORSE_COLOURS)), hp: HORSE_HP, dead: false, diedAt: 0, rider: null, mountedAt: 0, goneAt: 0 });
            p.money -= price; sendMe(p); boardJson = ''; sendHorses();
            tell(p, replaced ? 'Your new horse waits in front of the store; the old one was sent off' : 'Your horse waits in front of the store');
            return true;
          }
          if (!canHold(p, m.item)) { tell(p, 'Your satchel is full'); return true; }
          p.money -= price; addItem(p, m.item, 1);
        } else {
          const k = m.item, pays = typeof k === 'string' && Object.prototype.hasOwnProperty.call(SELL, k) ? SELL[k] : 0;
          if (!pays) return true;
          const count = Math.min(p.inv[k] || 0, Math.max(1, Math.floor(Number(m.count) || 1)));
          if (!count) return true;
          p.inv[k] -= count; if (!p.inv[k]) delete p.inv[k];
          p.money += count * pays;
        }
        sendMe(p); boardJson = '';
        return true;
      }
      case 'heal': {                   // the clergyperson stops a bleeding wound: first the price, then (pay) the help
        let cl = null;
        for (const n of npcs.values()) if (n.role === 'clergy' && !n.dead) cl = n;
        if (!cl || p.dead || Math.hypot(cl.x - p.p[0], cl.z - p.p[2]) > 4) return true;
        const say = text => sendTo(id, { t: 'chat', name: cl.tag.replace('\n', ' '), text, from: cl.id });
        const price = HEAL_PRICE[m.need];
        if (!price) { say('You look fine to me. Go in peace.'); return true; }
        if (!m.pay) { say(price >= 200 ? `This looks difficult to fix. I can help you for no less then $${price}.` : `It's gonna be $${price}`); return true; }
        if (p.money < price) { say('You don\'t have enough money.'); return true; }
        p.money -= price; sendMe(p); boardJson = '';
        sendTo(id, { t: 'healed', need: m.need });
        say('There. Go in peace.');
        return true;
      }
      case 'talk': {                   // E next to one of the townsfolk: they say something, heard like any chat
        const n = npcs.get(m.npc);
        if (!n || n.dead || n.role !== 'civ' || p.dead || t < n.fleeUntil || t - (n.saidAt || 0) < 1.5 || Math.hypot(n.x - p.p[0], n.z - p.p[2]) > 4) return true;
        const lines = readSayings(), fresh = lines.filter(v => v !== n.said);
        if (!lines.length) return true;
        n.said = pick(fresh.length ? fresh : lines); n.saidAt = t; n.talkUntil = t + 4; n.talkTo = id;
        for (const q of players.values()) if (q === p || Math.hypot(q.p[0] - n.x, q.p[2] - n.z) <= CHAT_R) sendTo(q.id, { t: 'chat', name: n.name, text: n.said, from: n.id });
        return true;
      }
      case 'give': {
        const q = players.get(m.to);
        const amount = Math.floor(Number(m.amount));
        if (!q || q === p || !q.seen || q.dead || p.dead) { tell(p, 'They are not here'); return true; }
        if (Math.hypot(q.p[0] - p.p[0], q.p[2] - p.p[2]) > 4) { tell(p, `${q.name || 'They'} is too far away`); return true; }
        if (!(amount >= 1)) return true;
        if (amount > p.money) { tell(p, 'Not enough money'); return true; }
        p.money -= amount; q.money += amount;
        sendMe(p); sendMe(q); boardJson = '';
        tell(p, `You gave $${amount} to ${q.name || 'them'}`);
        tell(q, `${p.name || 'Someone'} gave you $${amount}`);
        return true;
      }
      case 'equip': {
        if (m.item === null) p.hat = null;
        else if (isHat(m.item) && p.inv[m.item] > 0) p.hat = m.item;
        sendMe(p);
        return true;
      }
      case 'wear': {                   // a poncho on or off (one at a time)
        const k = isPoncho(m.item) ? m.item : 'poncho';
        if (m.on && p.inv[k] > 0) p.poncho = k;
        else if (p.poncho === k) p.poncho = null;
        sendMe(p);
        return true;
      }
      case 'bar': {                    // put an item on a 1-9 slot (null clears the slot)
        const i = Math.floor(Number(m.slot));
        if (!(i >= 0 && i < BAR)) return true;
        if (m.item === null) p.bar[i] = null;
        else if (USABLE(m.item) && p.inv[m.item] > 0) {
          const was = p.bar.indexOf(m.item);
          if (was >= 0) p.bar[was] = p.bar[i];       // it was on another slot: the two swap
          p.bar[i] = m.item;
        }
        sendMe(p);
        return true;
      }
      case 'drop': {                   // leave an item on the ground, in a bag anyone can pick up
        const item = m.item, have = typeof item === 'string' ? (p.inv[item] || 0) : 0;
        if (!have || p.dead) return true;
        const n = Math.min(have, Math.max(1, Math.floor(Number(m.count) || 1)));
        p.inv[item] -= n; if (!p.inv[item]) delete p.inv[item];
        const at = dropSpot(p, m.ry);          // just in front of them
        dropItem(at[0], at[1], at[2], item, n);
        sendMe(p);
        return true;
      }
      case 'dropMoney': {              // leave some of their money on the ground, in a pouch anyone can pick up
        const n = Math.floor(Number(m.amount));
        if (!(n >= 1) || p.dead) return true;
        if (n > p.money) { tell(p, 'Not enough money'); return true; }
        p.money -= n;
        const at = dropSpot(p, m.ry);
        dropBag(at[0], at[1], at[2], n);
        sendMe(p); boardJson = '';
        tell(p, `Dropped $${n}`);
        return true;
      }
      case 'use': {                    // pitch a tent (at: just in front of them): they wake up there until it is torn down
        if (m.item === 'bandage') {    // the browser knows its player's wounds: it only asks when one can take a bandage
          if (!(p.inv.bandage > 0) || p.dead) return true;
          p.inv.bandage--; if (!p.inv.bandage) delete p.inv.bandage;
          sendMe(p); sendTo(id, { t: 'bandaged' });
          return true;
        }
        if (m.item === 'house' && p.inv.house > 0 && !p.dead && !p.house) { buildHouse(p, m); return true; }
        if (m.item !== 'tent' || !(p.inv.tent > 0) || p.dead || p.house) return true;
        let x = p.p[0], z = p.p[2];
        if (Array.isArray(m.at) && m.at.length === 2 && m.at.every(v => typeof v === 'number' && isFinite(v)) &&
            Math.hypot(m.at[0] - x, m.at[1] - z) < 4) { x = m.at[0]; z = m.at[1]; }
        if (inside(x, z, BOXES.filter(b => b !== CHURCH), 1.6) || inside(x, z, PORCHES, 1.6)) { tell(p, "You can't pitch a tent here"); return true; }
        for (const v of tents.values()) if (v.owner !== id && Math.hypot(v.x - x, v.z - z) < 4) { tell(p, 'Too close to another tent'); return true; }
        let replaced = false;
        for (const v of tents.values()) if (v.owner === id) { tents.delete(v.id); replaced = true; }   // one tent each: the old one comes down
        p.inv.tent--; if (!p.inv.tent) delete p.inv.tent;
        const tid = 'tent:' + (++seq);
        tents.set(tid, { id: tid, owner: id, uid: p.uid, name: p.name, x, y: groundAt(x, z), z, ry: Number(m.ry) || 0, goneAt: 0 });
        sendMe(p); sendTents();
        tell(p, replaced ? 'Tent pitched; your old tent came down' : 'Tent pitched: you will wake up here');
        return true;
      }
      case 'enter': {                  // E at a house's door (spawn: waking up in it)
        const v = houses.get(m.hid);
        const door = v && fromHouse(v, HOUSE.door[0], HOUSE.door[1]);
        const near = !!v && Math.hypot(door[0] - p.p[0], door[1] - p.p[2]) < 6;
        if (!v || !mayEnter(p, v) || !(m.spawn ? v === homeOf(p) : near && !p.dead || p.house === v.id)) {
          if (p.house === m.hid) p.house = null;
          sendTo(id, { t: 'houseOut', hid: m.hid });
          if (v && !mayEnter(p, v)) tell(p, `This is ${v.name || 'someone'}'s house`);
          return true;
        }
        p.house = v.id;
        return true;
      }
      case 'exit': p.house = null; return true;
      case 'sleepHere': {              // at the desk: wake up in this house from now on (on: false: not here)
        const v = houses.get(p.house);
        if (!v || p.dead) return true;
        if (ownsHouse(p, v)) p.spawnAt = null;
        else {
          const g = guestOf(p, v);
          if (!g || !g.spawn) { tell(p, `${v.name || 'The owner'} doesn't let you wake up here`); return true; }
          p.spawnAt = m.on === false ? null : v.uid;
        }
        sendTo(id, { t: 'houses', l: houseList(p) });
        tell(p, homeOf(p) === v ? 'You will wake up in this house (a tent comes first)' : 'You will no longer wake up here');
        return true;
      }
      case 'chest': {                  // someone who may wake up here puts something in the chest by the bed, or takes it out (put: true/false; item and n, or money)
        const v = houses.get(p.house);
        if (!v || p.dead || !maySleep(p, v)) return true;
        const c = v.chest;
        if (m.money !== undefined) {
          const n = Math.floor(Number(m.money));
          if (!(n >= 1)) return true;
          if (n > (m.put ? p.money : c.money)) { tell(p, m.put ? 'Not enough money' : 'There is not that much in the chest'); return true; }
          p.money += m.put ? -n : n; c.money += m.put ? n : -n;
          boardJson = '';
        } else {
          const from = m.put ? p.inv : c.items, to = m.put ? c.items : p.inv, k = m.item;
          if (typeof k !== 'string' || !ITEM_NAMES[k] || !(from[k] > 0)) return true;
          const n = Math.min(from[k], Math.max(1, Math.floor(Number(m.count) || 1)));
          if (!m.put && !canHold(p, k)) { tell(p, 'Your satchel is full'); return true; }
          from[k] -= n; if (!from[k]) delete from[k];
          to[k] = (to[k] || 0) + n;
        }
        sendMe(p);
        for (const q of players.values()) if (maySleep(q, v)) sendTo(q.id, { t: 'houses', l: houseList(q) });
        return true;
      }
      case 'houseAllow': case 'houseGuest': case 'houseDestroy': {       // the owner, at the desk of their own house
        const v = houses.get(p.house);
        if (!v || p.dead || !ownsHouse(p, v)) return true;
        if (m.t === 'houseDestroy') {
          const in_ = [...players.values()].filter(q => q !== p && q.house === v.id);
          const full = v.chest.money > 0 || Object.keys(v.chest.items).length > 0;
          p.money += v.chest.money;                    // what was in the chest comes back to its owner
          for (const k of Object.keys(v.chest.items)) addItem(p, k, v.chest.items[k]);
          dropSpawn(v.uid, null); removeHouse(v); sendHouses();
          if (full) { sendMe(p); boardJson = ''; }
          tell(p, full ? 'You tore down your house and took what was in the chest' : 'You tore down your house');
          for (const q of in_) tell(q, `${p.name || 'The owner'} tore down the house`);
          return true;
        }
        if (m.t === 'houseAllow') {
          const q = players.get(m.to);
          if (!q || q === p || !q.seen) { tell(p, 'They are not here'); return true; }
          if (!q.uid) { tell(p, `${q.name || 'They'} can't be given a key`); return true; }
          if (guestOf(q, v)) return true;
          if (v.guests.length >= HOUSE.guests) { tell(p, 'Too many guests already'); return true; }
          v.guests.push({ g: ++seq, uid: q.uid, name: q.name, spawn: false });
          sendHouses(); tell(q, `${p.name || 'Someone'} lets you into their house`);
          return true;
        }
        const g = v.guests.find(x => x.g === m.guest);
        if (!g) return true;
        const q = [...players.values()].find(o => o.uid === g.uid);
        if (m.remove) {
          v.guests.splice(v.guests.indexOf(g), 1);
          dropSpawn(v.uid, g.uid);
          if (q && q.house === v.id) { q.house = null; sendTo(q.id, { t: 'houseOut', hid: v.id }); }
          if (q) tell(q, `${p.name || 'Someone'} no longer lets you into their house`);
        } else {
          g.spawn = !!m.spawn;
          if (!g.spawn) dropSpawn(v.uid, g.uid);
          else if (q) tell(q, `${p.name || 'Someone'} lets you wake up in their house and use the chest: choose it at the desk inside`);
        }
        sendHouses();
        return true;
      }
      case 'tear': {                   // F next to a tent tears it down
        const v = tents.get(m.tid);
        if (!v || p.dead || Math.hypot(v.x - p.p[0], v.z - p.p[2]) > 3.5) return true;
        rememberAway(v, 'tent', null);
        tents.delete(v.id); sendTents();
        if (v.owner === id) tell(p, 'You tore down your tent');
        else {
          tell(p, `You tore down ${v.name || 'someone'}'s tent`);
          const o = players.get(v.owner); if (o) tell(o, `${p.name || 'Someone'} tore down your tent`);
        }
        return true;
      }
      case 'mount': {                  // E next to a horse: anyone can ride any horse that nobody is sitting on
        const v = horses.get(m.hid);
        if (!v || v.dead || p.dead) return true;
        for (const o of horses.values()) if (o.rider === id || o.pass === id) return true;   // already in a saddle
        if (Math.hypot(v.x - p.p[0], v.z - p.p[2]) > 4) return true;
        if (v.rider) {                 // someone holds the reins: sit behind them, if that place is free
          if (m.behind && !v.pass) { v.pass = id; v.passAt = t; sendHorses(); const o = players.get(v.rider); if (o) tell(o, `${p.name || 'Someone'} sits behind you`); }
          else sendTo(id, { t: 'noSeat' });
          return true;
        }
        if (m.behind) { sendTo(id, { t: 'noSeat' }); return true; }
        v.rider = id; v.mountedAt = t; v.come = null; sendHorses();
        return true;
      }
      case 'whistle': {                // H: calls the player's own horse; others nearby hear it
        if (p.dead || t - (p.lastWhistle || 0) < 0.8) return true;
        p.lastWhistle = t;
        for (const q of players.values()) if (q !== p && Math.hypot(q.p[0] - p.p[0], q.p[2] - p.p[2]) < 80) sendTo(q.id, { t: 'whistled', at: p.p.map(r3) });
        let v = null;
        for (const o of horses.values()) if (o.owner === id && !o.dead) v = o;
        if (!v) tell(p, "You don't have a horse");
        else if (v.rider === id) return true;
        else if (v.rider) { const o = players.get(v.rider); tell(p, `${(o && o.name) || 'Someone'} is riding your horse`); }
        else v.come = { best: Infinity, at: t, target: null, repath: 0 };
        return true;
      }
      case 'dismount': {               // E in the saddle: the horse stays where it is (at: its spot, ry: its heading)
        const v = horses.get(m.hid);
        if (v && v.pass === id) { v.pass = null; sendHorses(); return true; }
        if (!v || v.rider !== id) return true;
        const ok = Array.isArray(m.at) && m.at.length === 3 && m.at.every(n => typeof n === 'number' && isFinite(n)) && Math.hypot(m.at[0] - v.x, m.at[2] - v.z) < 15;
        getOff(v, ok ? m.at : null, Number(m.ry));
        sendHorses();
        return true;
      }
      case 'pin': {                    // a note on the bulletin board, for everyone to read
        if (typeof m.text !== 'string' || p.dead || Math.hypot(NOTICES.x - p.p[0], NOTICES.z - p.p[2]) > 5) return true;
        const text = m.text.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, NOTICES.length);
        if (!text || t - p.lastPin < 2) return true;
        p.lastPin = t;
        notices.unshift({ n: ++seq, uid: p.uid, owner: id, name: p.name || 'Stranger', text, at: Date.now() });
        notices = notices.slice(0, NOTICES.all);       // full: the oldest falls off
        sendNotices();
        return true;
      }
      case 'unpin': {
        const v = notices.find(x => x.n === m.note);
        if (!v || !wrote(p, v)) return true;
        notices = notices.filter(x => x !== v); sendNotices();
        return true;
      }
      case 'chat': {                   // heard by everyone within 15 m
        if (typeof m.text !== 'string' || p.dead) return true;
        const text = m.text.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 120);
        if (!text || t - p.lastChat < 0.5) return true;
        p.lastChat = t;
        for (const q of players.values()) {
          if (q !== p && (!q.seen || Math.hypot(q.p[0] - p.p[0], q.p[2] - p.p[2]) > CHAT_R)) continue;
          sendTo(q.id, { t: 'chat', from: id, name: p.name || 'Stranger', text });
        }
        return true;
      }
      default:
        return false;
    }
  }
  // put up a house: one each, the old one goes (its guests keep their keys)
  function buildHouse(p, m) {
    if (!Array.isArray(m.at) || m.at.length !== 2 || !m.at.every(v => typeof v === 'number' && isFinite(v)) || Math.hypot(m.at[0] - p.p[0], m.at[1] - p.p[2]) > 10) return;
    const ry = Number(m.ry), spot = { x: m.at[0], z: m.at[1], ry: isFinite(ry) ? ry : 0 };
    const problem = houseProblem(p, spot);
    if (problem) { tell(p, problem); return; }
    let guests = [], chest = null, replaced = false;
    for (const v of houses.values()) if (ownsHouse(p, v)) { guests = v.guests; chest = v.chest; removeHouse(v); replaced = true; }
    p.inv.house--; if (!p.inv.house) delete p.inv.house;
    addHouse({ owner: p.id, uid: p.uid, name: p.name, x: spot.x, z: spot.z, ry: spot.ry, guests, chest });
    sendMe(p); sendHouses();
    tell(p, replaced ? 'Your new house is up; the old one is gone' : 'Your house is up: you will wake up here when you have no tent');
  }
  function onLeave(id) {
    const p = players.get(id);
    if (!p) return;
    remember(p);
    const body = loots.get('p:' + id);
    if (body) { body.body = false; body.until = now() + 300; lootsDirty = true; }
    for (const v of tents.values()) if (v.owner === id) v.goneAt = now() + 300;   // taken down if they don't come back
    let rode = false;
    for (const v of horses.values()) {
      if (v.owner === id) v.goneAt = now() + 300;
      if (v.pass === id) { v.pass = null; rode = true; }
      if (v.rider === id) { getOff(v); rode = true; }     // whoever's horse it is, its rider is gone
    }
    if (rode) sendHorses();
    players.delete(id);
    let moved = false;
    for (const v of houses.values()) {
      if (v.owner === id) { v.owner = null; if (!v.uid) { removeHouse(v); moved = true; } }      // (no UUID: nobody could come back to it)
      moved = moved || v.guests.some(g => g.uid === p.uid);
    }
    if (moved) sendHouses();
    for (const n of npcs.values()) if (n.prey && n.prey.type === 'player' && n.prey.id === id) n.prey = null;
    boardJson = '';
  }
  // TESTING ONLY (remove later): add_money(n) in the browser console; any player can use it
  function addMoney(id, n) {
    const p = players.get(id);
    if (!p || !Number.isSafeInteger(n)) return;
    p.money = Math.min(1e9, Math.max(0, p.money + n));
    sendMe(p); boardJson = '';
  }
  return { onMessage, onJoin, onLeave, profile, saveNow, addMoney };
};
