/*
 * Comet Guard — side-scrolling trench.
 *
 * Derived from OpenGame Comet Guard:
 *   https://github.com/jonesrbo7-star/opengame
 *   path: templates/games/comet-guard
 *   commit: ea55c73cc96c466b317fcfa50458babc8d68f9dd
 *   license: Apache-2.0 (see LICENSE-APACHE-2.0.txt and DERIVATION.md)
 *
 * The template is a single-screen top-down station defense. This file keeps
 * its loop shape, input model, wave / HP / score / shield formulas, 0.12s
 * cannon, 0.8s invulnerability, pause-on-blur, and synthesized tones, and
 * rewrites the playfield into a side view: ground runs along the bottom,
 * the ship moves on that horizontal axis, and lava comets enter from the right.
 */
'use strict';

const FORMULAS = {
  shieldStart: 5,
  shieldMax: 5,
  invuln: 0.8,
  fireInterval: 0.12,
  winWave: 10,
  shipSpeed: 280,
  count(w) { return w <= 1 ? 7 : 5 + w * 2; },
  hp(w) { return 2 + Math.floor(w / 3); },
  score(w) { return 25 * w; },
  shieldOnWave(s) { return Math.min(5, s + 1); },
};

const ASSETS = [
  ['nebula', 'nebula.png'],
  ['ridge', 'ridge.png'],
  ['terrain', 'terrain.png'],
  ['ship', 'ship.png'],
  ['comet', 'comet.png'],
  ['station', 'station.png'],
  ['bolt', 'bolt.png'],
  ['orb', 'orb.png'],
];

const params = new URLSearchParams(location.search);
const stressMs = Math.max(0, Math.min(40, Number(params.get('stress')) || 0));

const canvas = document.getElementById('view');
const ctx = canvas.getContext('2d', { alpha: false });
const overlay = document.getElementById('overlay');
const headline = document.getElementById('headline');
const description = document.getElementById('description');
const eyebrow = document.getElementById('eyebrow');
const result = document.getElementById('result');
const startBtn = document.getElementById('start');
const restartBtn = document.getElementById('restart');
const pauseBtn = document.getElementById('pause');
const soundBtn = document.getElementById('sound');
const fullBtn = document.getElementById('full');
const weaponBtn = document.getElementById('weapon');
const volumeInput = document.getElementById('volume');
const volumeLabel = document.getElementById('volume-label');
const scoreEl = document.getElementById('score');
const waveEl = document.getElementById('wave');
const shieldEl = document.getElementById('shield');
const pipsEl = document.getElementById('pips');
const perfPanel = document.getElementById('perf');
const perfReadout = document.getElementById('perf-readout');

const images = {};
const keys = new Set();
const pointer = { x: 980, y: 400, fire: false };
const eventLog = [];
const inputLog = [];
const audioLog = [];
const collisionLog = [];
const pendingInputs = [];

let W = 1280;
let H = 720;
let state = 'loading';
let ready = false;
let clock = 0;
let last = 0;
let frameId = 0;
let ignoreNextInterval = false;
let groundTop = 600;
let scroll = 0;
let score = 0;
let wave = 1;
let shield = 5;
let toSpawn = 7;
let spawnTimer = 0.4;
let cool = 0;
let invulnerable = 0;
let waveNotice = 0;
let weapon = 'main';
let flash = 0;
let pauseReason = null;
let ship = { x: 560, y: 390, a: 0 };
let station = { x: 236, y: 460, w: 340, h: 280 };
let bullets = [];
let comets = [];
let particles = [];
let floats = [];
const SHIP_W = 210;

let audio = null;
let master = null;
let music = null;
let audioUnlocked = false;
let muted = false;
let volume = 80;
const liveNodes = [];

const perf = {
  seconds: [],
  memory: [],
  longFrames: [],
  resumeGaps: [],
  bucketStart: 0,
  bucketFrames: 0,
  lastMem: 0,
  memoryMissingLogged: false,
};

function logEvent(type, extra) {
  eventLog.push(Object.assign({ type: type, t: new Date().toISOString(), ms: performance.now(), frame: frameId }, extra || {}));
}

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function spriteH(img, w) { return w * img.naturalHeight / img.naturalWidth; }
function rand(a, b) { return a + Math.random() * (b - a); }

function fit() {
  if (!innerWidth || !innerHeight) return;
  H = 720;
  W = Math.max(480, H * innerWidth / innerHeight);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
  groundTop = H - 108;
  if (images.station && station) {
    station.h = spriteH(images.station, station.w);
    station.y = groundTop - station.h / 2 + 10;
  }
}
fit();
addEventListener('resize', fit);

function loadImage(name, file) {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = () => { images[name] = im; resolve(); };
    im.onerror = () => reject(new Error('Unable to load assets/' + file));
    im.src = './assets/' + file;
  });
}

function reset() {
  groundTop = H - 108;
  const sh = spriteH(images.station, 340);
  station = { x: 236, y: groundTop - sh / 2 + 10, w: 340, h: sh };
  const shipH = spriteH(images.ship, SHIP_W);
  ship = { x: 560, y: clamp(260, 96 + shipH / 2, groundTop - shipH / 2 - 6), a: 0 };
  bullets = [];
  comets = [];
  particles = [];
  floats = [];
  score = 0;
  wave = 1;
  shield = FORMULAS.shieldStart;
  toSpawn = FORMULAS.count(1);
  spawnTimer = 0.35;
  cool = 0;
  invulnerable = 0;
  waveNotice = 1.6;
  weapon = 'main';
  flash = 0;
  scroll = 0;
  weaponBtn.textContent = 'Main cannon';
}

function begin() {
  if (!ready) return;
  unlockAudio();
  reset();
  keys.clear();
  pointer.fire = false;
  pauseReason = null;
  state = 'playing';
  document.body.dataset.state = state;
  overlay.hidden = true;
  pauseBtn.textContent = 'Pause';
  if (document.activeElement && document.activeElement !== document.body && document.activeElement.blur) {
    document.activeElement.blur();
  }
  last = performance.now();
  ignoreNextInterval = true;
  logEvent('start', { score: 0, wave: 1, shield: 5, weapon: 'main' });
  const playStart = () => {
    if (state !== 'playing') return;
    tone(260, 0.16, 'sine', 0.05, 520, 'start');
    if (!muted) startMusic();
  };
  if (audio && audio.state === 'running') playStart();
  else if (audio && audio.resume) audio.resume().then(playStart).catch(() => {});
  hud();
}

function showScreen(mode) {
  state = mode;
  overlay.hidden = false;
  overlay.dataset.mode = mode;
  overlay.classList.toggle('solid', mode === 'title');
  document.body.dataset.state = mode;
  if (mode === 'title') {
    eyebrow.textContent = 'Side-scrolling trench';
    headline.textContent = 'Comet Guard';
    description.textContent = 'Defend the station. Lava comets enter from the right. Clear wave 10 with at least 1 shield to win. Shield starts at 5.';
    result.hidden = true;
    startBtn.hidden = false;
    startBtn.disabled = false;
    startBtn.textContent = 'Start & enable sound';
    restartBtn.hidden = true;
  } else if (mode === 'paused') {
    eyebrow.textContent = 'Paused';
    headline.textContent = 'Paused';
    description.textContent = 'Score, wave, shield, comet positions, and timers stay where they were. Sound is stopped.';
    result.hidden = true;
    startBtn.hidden = false;
    startBtn.textContent = 'Resume';
    restartBtn.hidden = false;
  } else if (mode === 'victory') {
    eyebrow.textContent = '胜利';
    headline.textContent = 'VICTORY';
    description.textContent = 'Wave 10 cleared. Shield is still up.';
    result.hidden = false;
    result.textContent = '波次 ' + wave + ' · 分数 ' + score + ' · 护盾 ' + shield;
    startBtn.hidden = false;
    startBtn.textContent = 'Restart';
    restartBtn.hidden = true;
  } else if (mode === 'defeat') {
    eyebrow.textContent = '失败';
    headline.textContent = 'DEFEAT';
    description.textContent = 'Shield reached 0.';
    result.hidden = false;
    result.textContent = '波次 ' + wave + ' · 分数 ' + score;
    startBtn.hidden = false;
    startBtn.textContent = 'Restart';
    restartBtn.hidden = true;
  }
  pauseBtn.textContent = mode === 'paused' ? 'Resume' : 'Pause';
  try { startBtn.focus({ preventScroll: true }); } catch (err) {}
}

function pause(reason) {
  if (state !== 'playing') return;
  pauseReason = reason || 'user';
  keys.clear();
  pointer.fire = false;
  const frozen = {
    score: score, wave: wave, shield: shield,
    ship: { x: ship.x, y: ship.y },
    comets: comets.map(copyComet),
    invulnerable: invulnerable, cool: cool, spawnTimer: spawnTimer, toSpawn: toSpawn,
  };
  suspendAudio();
  state = 'paused';
  showScreen('paused');
  logEvent('pause', { reason: pauseReason, frozen: frozen });
}

function resume() {
  if (state !== 'paused') return;
  const reason = pauseReason;
  pauseReason = null;
  state = 'playing';
  document.body.dataset.state = state;
  overlay.hidden = true;
  pauseBtn.textContent = 'Pause';
  if (document.activeElement && document.activeElement !== document.body && document.activeElement.blur) {
    document.activeElement.blur();
  }
  last = performance.now();
  ignoreNextInterval = true;
  resumeAudio();
  logEvent('resume', { reason: reason, score: score, wave: wave, shield: shield, ship: { x: ship.x, y: ship.y } });
}

function victory() {
  if (state !== 'playing') return;
  tone(520, 0.26, 'sine', 0.06, 880, 'victory');
  stopMusic();
  state = 'victory';
  logEvent('victory', { wave: wave, score: score, shield: shield });
  showScreen('victory');
}

function defeat() {
  if (state !== 'playing') return;
  tone(110, 0.32, 'sawtooth', 0.06, 40, 'defeat');
  stopMusic();
  state = 'defeat';
  logEvent('defeat', { wave: wave, score: score, shield: shield });
  showScreen('defeat');
}

function setWeapon(next) {
  weapon = next === 'spread' ? 'spread' : 'main';
  weaponBtn.textContent = weapon === 'main' ? 'Main cannon' : 'Spread';
  logEvent('weapon', { weapon: weapon });
}

function copyComet(k) {
  return { x: k.x, y: k.y, hp: k.hp, vx: k.vx, vy: k.vy };
}

function ensureAudio() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!audio) {
    audio = new AC();
    master = audio.createGain();
    master.gain.value = 0;
    master.connect(audio.destination);
  }
  return audio;
}

function applyVolume() {
  if (!master || !audio) return;
  const level = (muted || volume <= 0) ? 0 : (volume / 100) * 0.22;
  master.gain.setValueAtTime(level, audio.currentTime);
}

function unlockAudio() {
  if (!ensureAudio()) {
    logEvent('audio-unavailable', {});
    return;
  }
  const first = !audioUnlocked;
  audioUnlocked = true;
  applyVolume();
  const pending = audio.resume();
  if (pending && pending.then) {
    pending.then(() => {
      if (state === 'playing' && !muted) startMusic();
    }).catch(() => {});
  }
  if (first) logEvent('audio-unlock', { audioState: audio.state });
  updateSoundButton();
}

function updateSoundButton() {
  if (!audioUnlocked) {
    soundBtn.textContent = 'Enable sound';
    soundBtn.setAttribute('aria-pressed', 'false');
    soundBtn.setAttribute('aria-label', 'Enable sound');
    return;
  }
  soundBtn.textContent = muted ? 'Unmute' : 'Mute';
  soundBtn.setAttribute('aria-pressed', String(muted));
  soundBtn.setAttribute('aria-label', muted ? 'Unmute' : 'Mute');
}

function startMusic() {
  if (!audio || music || muted || volume <= 0 || !audioUnlocked || audio.state !== 'running' || state !== 'playing') return;
  const a = audio.createOscillator();
  const b = audio.createOscillator();
  const g = audio.createGain();
  a.type = 'sine';
  b.type = 'sine';
  a.frequency.value = 98;
  b.frequency.value = 146.83;
  g.gain.value = 0.09;
  a.connect(g);
  b.connect(g);
  g.connect(master);
  a.start();
  b.start();
  music = { a: a, b: b, g: g };
  logEvent('music-start', { volume: volume });
}

function stopMusic() {
  if (!music) return;
  try { music.a.stop(); } catch (err) {}
  try { music.b.stop(); } catch (err) {}
  music = null;
}

function stopVoices() {
  stopMusic();
  for (let i = 0; i < liveNodes.length; i++) {
    try { liveNodes[i].stop(); } catch (err) {}
  }
  liveNodes.length = 0;
}

function suspendAudio() {
  stopVoices();
  if (audio && audio.state === 'running') {
    const pending = audio.suspend();
    if (pending && pending.catch) pending.catch(() => {});
  }
  logEvent('audio-suspend', { audioState: audio ? audio.state : 'none', muted: muted, volume: volume });
}

function resumeAudio() {
  if (!audio || !audioUnlocked || muted || volume <= 0) return;
  const pending = audio.resume();
  const go = () => {
    if (audio.state === 'running' && state === 'playing' && !muted) startMusic();
    else logEvent('audio-still-blocked', { audioState: audio.state });
  };
  if (pending && pending.then) pending.then(go).catch(() => {});
  else go();
}

function tone(freq, duration, type, volumeMul, endFreq, name) {
  const eventT = performance.now();
  const entry = { type: 'sfx', name: name, eventT: eventT, played: false };
  if (!audio || !audioUnlocked || muted || volume <= 0 || !master || audio.state !== 'running') {
    entry.reason = !audioUnlocked ? 'locked' : muted ? 'muted' : volume <= 0 ? 'volume-zero' : (audio ? audio.state : 'no-audio');
    audioLog.push(entry);
    return;
  }
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  const t0 = audio.currentTime;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + duration);
  gain.gain.setValueAtTime(Math.max(0.0001, volumeMul), t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain);
  gain.connect(master);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
  liveNodes.push(osc);
  osc.onended = () => {
    const i = liveNodes.indexOf(osc);
    if (i >= 0) liveNodes.splice(i, 1);
  };
  entry.played = true;
  entry.delayMs = performance.now() - eventT;
  entry.scheduledAt = t0;
  audioLog.push(entry);
}

function noteInput(kind, key) {
  pendingInputs.push({
    kind: kind,
    key: key,
    t: performance.now(),
    frame: frameId,
    x: ship.x,
    y: ship.y,
    bullets: bullets.length,
  });
}

function resolveInputs() {
  for (let i = pendingInputs.length - 1; i >= 0; i--) {
    const p = pendingInputs[i];
    const moved = Math.abs(ship.x - p.x) >= 1 || Math.abs(ship.y - p.y) >= 1;
    const fired = bullets.length > p.bullets;
    const done = (p.kind === 'move' && moved) || (p.kind === 'fire' && fired) || (performance.now() - p.t > 80);
    if (!done) continue;
    inputLog.push({
      kind: p.kind,
      key: p.key,
      inputT: p.t,
      responseT: performance.now(),
      delayMs: performance.now() - p.t,
      frameDelta: frameId - p.frame,
      moved: moved,
      fired: fired,
    });
    pendingInputs.splice(i, 1);
  }
}

function nearestComet() {
  let best = null;
  let bestD = Infinity;
  for (let i = 0; i < comets.length; i++) {
    const k = comets[i];
    const d = Math.hypot(k.x - ship.x, k.y - ship.y);
    if (d < bestD) { bestD = d; best = k; }
  }
  return best;
}

function leadAngle(target, speed) {
  const dx = target.x - ship.x;
  const dy = target.y - ship.y;
  const dist = Math.hypot(dx, dy) || 1;
  const t = dist / speed;
  return Math.atan2(target.y + target.vy * t - ship.y, target.x + target.vx * t - ship.x);
}

function pushBullet(x, y, angle, speed, kind) {
  bullets.push({
    x: x, y: y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    life: 1.5,
    weapon: kind,
  });
}

function fire() {
  const speed = weapon === 'main' ? 1040 : 780;
  const nose = 100;
  const ox = ship.x + Math.cos(ship.a) * nose;
  const oy = ship.y + Math.sin(ship.a) * nose;
  if (weapon === 'main') {
    pushBullet(ox, oy, ship.a, speed, 'main');
  } else {
    pushBullet(ox, oy, ship.a - 0.28, speed, 'spread');
    pushBullet(ox, oy, ship.a, speed, 'spread');
    pushBullet(ox, oy, ship.a + 0.28, speed, 'spread');
  }
  cool = FORMULAS.fireInterval;
  tone(weapon === 'main' ? 740 : 520, 0.045, 'triangle', 0.055, 260, 'fire');
  logEvent('fire', { weapon: weapon, x: ox, y: oy, angle: ship.a, count: weapon === 'main' ? 1 : 3 });
}

function spawnComet() {
  const y = rand(300, Math.max(320, groundTop - 70));
  const x = W + rand(36, 110);
  const dx = station.x - x;
  const dy = station.y - y;
  const dist = Math.hypot(dx, dy) || 1;
  const speed = (128 + wave * 12) * rand(0.9, 1.12);
  const dw = 96 * rand(0.9, 1.12);
  const dh = spriteH(images.comet, dw);
  const comet = {
    x: x, y: y,
    vx: dx / dist * speed,
    vy: dy / dist * speed,
    speed: speed,
    dw: dw, dh: dh,
    r: Math.min(dw, dh) * 0.34,
    hp: FORMULAS.hp(wave),
    flash: 0,
    spin: rand(0, Math.PI * 2),
    spinV: rand(-0.6, 0.6),
    dead: false,
  };
  comets.push(comet);
  logEvent('spawn', { wave: wave, hp: comet.hp, x: x, y: y, countFormula: FORMULAS.count(wave) });
}

function hitComet(k, b) {
  const before = k.hp;
  b.life = 0;
  k.hp -= 1;
  burst(b.x, b.y, '#ffe1b0', 8, 140);
  if (k.hp <= 0) {
    k.dead = true;
    const gain = FORMULAS.score(wave);
    score += gain;
    burst(k.x, k.y, '#ffb15a', 22, 220);
    floatText(k.x, k.y, '+' + gain, '#ffe3a3');
    tone(160, 0.14, 'sawtooth', 0.05, 50, 'destroy');
    logEvent('kill', { wave: wave, scoreDelta: gain, score: score, frame: frameId });
    collisionLog.push({ type: 'destroy', frame: frameId, ms: performance.now(), hpBefore: before, hpAfter: 0, output: 'removed-score-flash' });
  } else {
    k.flash = 1;
    floatText(k.x, k.y - 16, String(k.hp), '#fff');
    tone(880, 0.04, 'square', 0.03, 440, 'hit');
    logEvent('hit', { wave: wave, hpBefore: before, hpAfter: k.hp, frame: frameId });
    collisionLog.push({ type: 'hit', frame: frameId, ms: performance.now(), hpBefore: before, hpAfter: k.hp, output: 'hp-flash-number' });
  }
}

function impact(k) {
  k.dead = true;
  burst(k.x, k.y, '#ff846a', 18, 200);
  if (invulnerable > 0) {
    collisionLog.push({ type: 'impact-absorbed', frame: frameId, ms: performance.now(), shield: shield, invulnerable: invulnerable });
    logEvent('impact-absorbed', { shield: shield, invulnerable: invulnerable, frame: frameId });
    return;
  }
  shield -= 1;
  invulnerable = FORMULAS.invuln;
  flash = 0.7;
  floatText(station.x, station.y - station.h * 0.42, 'SHIELD ' + Math.max(0, shield), '#ffb18a');
  tone(90, 0.22, 'sawtooth', 0.07, 36, 'shield');
  collisionLog.push({ type: 'shield', frame: frameId, ms: performance.now(), shield: shield, invulnerable: invulnerable, output: 'shield-minus-1' });
  logEvent('shield', { shield: shield, invulnerable: invulnerable, frame: frameId, wave: wave, score: score });
  if (shield <= 0) defeat();
}

function update(dt) {
  for (let i = 0; i < comets.length; i++) {
    if (comets[i].flash > 0) comets[i].flash = Math.max(0, comets[i].flash - dt * 8);
  }
  if (invulnerable > 0) invulnerable = Math.max(0, invulnerable - dt);
  if (cool > 0) cool = Math.max(0, cool - dt);
  waveNotice = Math.max(0, waveNotice - dt);
  scroll += dt * 90;

  const dx = Number(keys.has('d') || keys.has('arrowright')) - Number(keys.has('a') || keys.has('arrowleft'));
  const dy = Number(keys.has('s') || keys.has('arrowdown')) - Number(keys.has('w') || keys.has('arrowup'));
  const len = Math.hypot(dx, dy);
  const shipH = spriteH(images.ship, SHIP_W);
  if (len > 0) {
    ship.x += dx / len * FORMULAS.shipSpeed * dt;
    ship.y += dy / len * FORMULAS.shipSpeed * dt;
  }
  ship.x = clamp(ship.x, SHIP_W / 2 + 10, W - SHIP_W / 2 - 10);
  ship.y = clamp(ship.y, 100 + shipH / 2, groundTop - shipH / 2 - 8);

  const bulletSpeed = weapon === 'main' ? 1040 : 780;
  if (keys.has(' ')) {
    const target = nearestComet();
    ship.a = target ? leadAngle(target, bulletSpeed) : 0;
  } else {
    ship.a = Math.atan2(pointer.y - ship.y, pointer.x - ship.x);
  }
  if ((pointer.fire || keys.has(' ')) && cool <= 0) fire();

  spawnTimer -= dt;
  const interval = Math.max(0.72, 1.25 - wave * 0.05);
  if (toSpawn > 0 && spawnTimer <= 0) {
    spawnComet();
    toSpawn -= 1;
    spawnTimer = interval;
  }

  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
  }

  for (let i = 0; i < comets.length; i++) {
    const k = comets[i];
    if (k.dead) continue;
    const sdx = station.x - k.x;
    const sdy = station.y - k.y;
    const dist = Math.hypot(sdx, sdy) || 1;
    const spd = Math.hypot(k.vx, k.vy) || k.speed;
    const blend = Math.min(1, dt * 0.9);
    k.vx += (sdx / dist * spd - k.vx) * blend;
    k.vy += (sdy / dist * spd - k.vy) * blend;
    k.x += k.vx * dt;
    k.y += k.vy * dt;
    k.spin += k.spinV * dt;
    for (let j = 0; j < bullets.length; j++) {
      const b = bullets[j];
      if (k.dead || b.life <= 0) continue;
      if (Math.hypot(b.x - k.x, b.y - k.y) < k.r + 10) hitComet(k, b);
    }
    if (k.dead) continue;
    const pcx = (k.x - ship.x) / 78;
    const pcy = (k.y - ship.y) / 24;
    const shipHit = pcx * pcx + pcy * pcy < 1;
    const scx = (k.x - station.x) / (station.w * 0.32);
    const scy = (k.y - station.y) / (station.h * 0.34);
    const stationHit = scx * scx + scy * scy < 1;
    if (shipHit || stationHit) {
      impact(k);
      if (state !== 'playing') return;
    }
  }

  if (state !== 'playing') return;
  bullets = bullets.filter((b) => b.life > 0 && b.x > -120 && b.x < W + 160 && b.y > -120 && b.y < H + 120);
  comets = comets.filter((k) => !k.dead);
  if (toSpawn <= 0 && comets.length === 0) {
    if (wave >= FORMULAS.winWave) {
      if (shield >= 1) victory();
      return;
    }
    wave += 1;
    shield = FORMULAS.shieldOnWave(shield);
    toSpawn = FORMULAS.count(wave);
    spawnTimer = 1.05;
    waveNotice = 1.7;
    logEvent('wave', { wave: wave, shield: shield, toSpawn: toSpawn, hp: FORMULAS.hp(wave) });
    tone(460, 0.2, 'sine', 0.05, 720, 'wave');
  }
  resolveInputs();
}

function burst(x, y, color, count, force) {
  for (let i = 0; i < count && particles.length < 140; i++) {
    const a = rand(0, Math.PI * 2);
    const v = rand(20, force);
    particles.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.2, 0.55), color: color, size: rand(1.5, 3.5) });
  }
}

function floatText(x, y, text, color) {
  floats.push({ x: x, y: y, text: text, color: color || '#e7fff6', life: 0.85 });
  if (floats.length > 24) floats.shift();
}

function effects(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.life <= 0) particles.splice(i, 1);
  }
  for (let i = floats.length - 1; i >= 0; i--) {
    floats[i].life -= dt;
    floats[i].y -= dt * 28;
    if (floats[i].life <= 0) floats.splice(i, 1);
  }
  flash = Math.max(0, flash - dt * 1.6);
}

function drawCover(img, drift) {
  const scale = Math.max(W / img.naturalWidth, H / img.naturalHeight) * 1.08;
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;
  ctx.drawImage(img, (W - dw) / 2 - drift, (H - dh) / 2, dw, dh);
}

function drawStrip(img, y, destH, speed) {
  const dw = destH * img.naturalWidth / img.naturalHeight;
  if (!dw) return;
  const pair = dw * 2;
  let x = -((scroll * speed) % pair);
  while (x < W) {
    ctx.drawImage(img, x, y, dw, destH);
    ctx.save();
    ctx.translate(x + pair, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(img, 0, y, dw, destH);
    ctx.restore();
    x += pair;
  }
}

function draw() {
  ctx.fillStyle = '#07101c';
  ctx.fillRect(0, 0, W, H);
  drawCover(images.nebula, (scroll * 0.04) % 80);
  drawStrip(images.ridge, groundTop - 230, 250, 0.9);
  drawStrip(images.terrain, groundTop - 36, 200, 0);

  ctx.drawImage(images.station, station.x - station.w / 2, station.y - station.h / 2, station.w, station.h);

  const ringR = Math.max(station.w, station.h) * 0.46;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    ctx.strokeStyle = i < shield ? '#7ee6df' : '#6d3b46';
    ctx.beginPath();
    const a0 = -Math.PI * 0.15 + i * (Math.PI * 2 / 5);
    const a1 = a0 + (Math.PI * 2 / 5) * 0.72;
    ctx.arc(station.x, station.y, ringR, a0, a1);
    ctx.stroke();
  }

  for (let i = 0; i < comets.length; i++) {
    const k = comets[i];
    ctx.save();
    ctx.translate(k.x, k.y);
    ctx.rotate(k.spin);
    ctx.drawImage(images.comet, -k.dw / 2, -k.dh / 2, k.dw, k.dh);
    if (k.flash > 0) {
      const g = ctx.createRadialGradient(0, 0, 4, 0, 0, k.dw * 0.48);
      g.addColorStop(0, 'rgba(255,255,255,' + (0.8 * k.flash) + ')');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, k.dw * 0.48, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    const img = b.weapon === 'main' ? images.bolt : images.orb;
    const dw = b.weapon === 'main' ? 52 : 26;
    const dh = spriteH(img, dw);
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(Math.atan2(b.vy, b.vx));
    ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
    ctx.restore();
  }

  const shipH = spriteH(images.ship, SHIP_W);
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.a);
  const flick = 0.75 + Math.sin(clock * 42) * 0.25;
  const flame = ctx.createLinearGradient(-150, 0, -60, 0);
  flame.addColorStop(0, 'rgba(255,90,30,0)');
  flame.addColorStop(0.45, 'rgba(255,150,50,' + (0.55 * flick) + ')');
  flame.addColorStop(1, 'rgba(255,236,200,0.9)');
  ctx.fillStyle = flame;
  ctx.beginPath();
  ctx.moveTo(-62, -7);
  ctx.lineTo(-118 - flick * 26, 0);
  ctx.lineTo(-62, 7);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = invulnerable > 0 ? (0.64 + 0.36 * (0.5 + 0.5 * Math.sin(clock * 38))) : 1;
  ctx.drawImage(images.ship, -SHIP_W / 2, -shipH / 2, SHIP_W, shipH);
  ctx.restore();

  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    ctx.globalAlpha = clamp(p.life * 2.2, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.font = '700 18px sans-serif';
  ctx.textAlign = 'center';
  for (let i = 0; i < floats.length; i++) {
    const f = floats[i];
    ctx.globalAlpha = clamp(f.life * 1.6, 0, 1);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;

  if (state === 'playing' && !keys.has(' ')) {
    ctx.strokeStyle = '#d7fff688';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(pointer.x, pointer.y, 11, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (waveNotice > 0 && (state === 'playing' || state === 'paused')) {
    ctx.globalAlpha = Math.min(1, waveNotice);
    ctx.fillStyle = '#e7fff8';
    ctx.font = '700 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('WAVE ' + String(wave).padStart(2, '0'), W / 2, 112);
    ctx.globalAlpha = 1;
  }

  if (flash > 0) {
    ctx.fillStyle = 'rgba(255,96,72,' + (flash * 0.18) + ')';
    ctx.fillRect(0, 0, W, H);
  }
}

function hud() {
  scoreEl.textContent = String(score);
  waveEl.textContent = String(wave);
  shieldEl.textContent = String(Math.max(0, shield));
  let pips = '';
  for (let i = 0; i < 5; i++) pips += '<i class="' + (i < shield ? 'on' : '') + '"></i>';
  pipsEl.innerHTML = pips;
  if (!perfPanel.hidden && perf.seconds.length) {
    const lastRow = perf.seconds[perf.seconds.length - 1];
    const heap = perf.memory.length ? perf.memory[perf.memory.length - 1].usedJSHeapSize : 'n/a';
    perfReadout.textContent = 'FPS ' + lastRow.avgFps + ' · samples ' + perf.seconds.length + ' · heap ' + heap;
  }
}

function sampleFrame(now, dtMs) {
  if (!perf.bucketStart) perf.bucketStart = now;
  perf.bucketFrames += 1;
  if (dtMs >= 100) {
    perf.longFrames.push({ t: new Date().toISOString(), perfMs: now, intervalMs: Math.round(dtMs * 100) / 100 });
  }
  if (now - perf.bucketStart >= 1000) {
    const span = now - perf.bucketStart;
    const avgFps = perf.bucketFrames / (span / 1000);
    const row = {
      t: new Date().toISOString(),
      perfMs: Math.round(now * 10) / 10,
      avgFps: Math.round(avgFps * 100) / 100,
      frames: perf.bucketFrames,
      spanMs: Math.round(span),
    };
    perf.seconds.push(row);
    console.info('[fps]', row.t, 'avg=' + row.avgFps, 'frames=' + row.frames);
    perf.bucketStart = now;
    perf.bucketFrames = 0;
  }
  if (now - perf.lastMem >= 5000) {
    perf.lastMem = now;
    const mem = performance.memory;
    if (mem && typeof mem.usedJSHeapSize === 'number') {
      const row = { t: new Date().toISOString(), perfMs: Math.round(now * 10) / 10, usedJSHeapSize: mem.usedJSHeapSize };
      perf.memory.push(row);
      console.info('[heap]', row.t, 'usedJSHeapSize=' + row.usedJSHeapSize);
    } else if (!perf.memoryMissingLogged) {
      perf.memoryMissingLogged = true;
      console.info('[heap] performance.memory unavailable');
      perf.memory.push({ t: new Date().toISOString(), perfMs: now, usedJSHeapSize: null, available: false });
    }
  }
}

function summarizePerf() {
  const rows = perf.seconds;
  const n = rows.length;
  let sum = 0;
  let below = 0;
  let consec = 0;
  let maxConsec = 0;
  for (let i = 0; i < n; i++) {
    sum += rows[i].avgFps;
    if (rows[i].avgFps < 55) {
      below += 1;
      consec += 1;
      if (consec > maxConsec) maxConsec = consec;
    } else consec = 0;
  }
  const heap0 = perf.memory.length ? perf.memory[0].usedJSHeapSize : null;
  const heap1 = perf.memory.length ? perf.memory[perf.memory.length - 1].usedJSHeapSize : null;
  return {
    seconds: n,
    avgFps: n ? Math.round((sum / n) * 100) / 100 : null,
    below55: below,
    below55Ratio: n ? below / n : null,
    maxConsecutiveBelow55: maxConsec,
    longFrames: perf.longFrames.length,
    heapFirst: heap0,
    heapLast: heap1,
    heapDeltaBytes: (typeof heap0 === 'number' && typeof heap1 === 'number') ? heap1 - heap0 : null,
    note: 'Summary of the samples actually recorded in this page session. Not a 10-minute or 30-minute acceptance run unless the session length says so.',
  };
}

let scratch = null;
function burnDrawLoad(ms) {
  if (!images.nebula) return;
  if (!scratch) {
    scratch = document.createElement('canvas');
    scratch.width = 640;
    scratch.height = 360;
  }
  const sctx = scratch.getContext('2d', { alpha: false });
  const until = performance.now() + ms;
  let i = 0;
  while (performance.now() < until) {
    sctx.drawImage(images.nebula, i % 8, i % 5, 640, 360);
    i += 1;
  }
}

function frame(t) {
  if (!last) last = t;
  let dtMs = t - last;
  last = t;
  if (ignoreNextInterval) {
    perf.resumeGaps.push({ t: new Date().toISOString(), perfMs: t, intervalMs: dtMs });
    ignoreNextInterval = false;
    dtMs = 16.7;
  }
  let dt = dtMs / 1000;
  if (!(dt > 0)) dt = 0;
  if (dt > 0.05) dt = 0.05;
  frameId += 1;
  sampleFrame(t, dtMs);
  if (ready && state === 'playing') {
    clock += dt;
    update(dt);
    if (state === 'playing') effects(dt);
  }
  if (ready) {
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    draw();
    hud();
  }
  if (stressMs > 0 && ready) burnDrawLoad(stressMs);
  requestAnimationFrame(frame);
}

function position(e) {
  const r = canvas.getBoundingClientRect();
  if (!r.width || !r.height) return;
  pointer.x = (e.clientX - r.left) / r.width * W;
  pointer.y = (e.clientY - r.top) / r.height * H;
}

function toggleFullscreen() {
  const node = document.fullscreenElement || document.webkitFullscreenElement;
  if (!node) {
    const el = document.documentElement;
    const req = el.requestFullscreen || el.webkitRequestFullscreen;
    if (req) {
      const pending = req.call(el);
      if (pending && pending.catch) pending.catch(() => {});
    }
  } else {
    const exit = document.exitFullscreen || document.webkitExitFullscreen;
    if (exit) exit.call(document);
  }
}

function onFullscreenChange() {
  const on = !!(document.fullscreenElement || document.webkitFullscreenElement);
  fullBtn.textContent = on ? 'Window' : 'Full';
  logEvent('fullscreen', { on: on });
  fit();
}

function togglePerf() {
  perfPanel.hidden = !perfPanel.hidden;
}

function downloadPerf() {
  const payload = { summary: summarizePerf(), seconds: perf.seconds, memory: perf.memory, longFrames: perf.longFrames, resumeGaps: perf.resumeGaps };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'perf-log.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

startBtn.addEventListener('click', () => {
  unlockAudio();
  if (state === 'paused') resume();
  else begin();
});
restartBtn.addEventListener('click', () => { unlockAudio(); begin(); });
pauseBtn.addEventListener('click', () => {
  unlockAudio();
  if (state === 'playing') pause('user');
  else if (state === 'paused') resume();
});
soundBtn.addEventListener('click', () => {
  if (!audioUnlocked) {
    muted = false;
    unlockAudio();
    logEvent('mute', { muted: false, volume: volume, via: 'enable' });
    return;
  }
  muted = !muted;
  applyVolume();
  if (muted) stopMusic();
  else if (state === 'playing') resumeAudio();
  updateSoundButton();
  logEvent('mute', { muted: muted, volume: volume });
});
weaponBtn.addEventListener('click', () => {
  unlockAudio();
  setWeapon(weapon === 'main' ? 'spread' : 'main');
});
fullBtn.addEventListener('click', () => { unlockAudio(); toggleFullscreen(); });
volumeInput.addEventListener('input', () => {
  volume = Number(volumeInput.value);
  volumeLabel.textContent = 'Vol ' + volume;
  if (!audioUnlocked) unlockAudio();
  applyVolume();
  logEvent('volume', { volume: volume, muted: muted });
});
document.getElementById('perf-download').addEventListener('click', downloadPerf);
document.addEventListener('fullscreenchange', onFullscreenChange);
document.addEventListener('webkitfullscreenchange', onFullscreenChange);

canvas.addEventListener('pointerdown', (e) => {
  unlockAudio();
  position(e);
  if (e.button !== 0) return;
  if (state !== 'playing') return;
  pointer.fire = true;
  noteInput('fire', 'mouse');
});
window.addEventListener('pointermove', position);
window.addEventListener('pointerup', () => { pointer.fire = false; });
window.addEventListener('pointercancel', () => { pointer.fire = false; });

addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === ' ' || k.startsWith('arrow')) e.preventDefault();
  if (e.repeat) return;
  if (k === 'escape' || k === 'p') {
    if (state === 'playing') pause('user');
    else if (state === 'paused') resume();
    return;
  }
  if (k === 'f') { toggleFullscreen(); return; }
  if (k === 'f3') { togglePerf(); return; }
  if (k === 'r' && ready && state !== 'loading') { begin(); return; }
  if ((k === 'enter' || k === ' ') && state === 'title') {
    begin();
    if (k === ' ') keys.add(' ');
    return;
  }
  if (k === ' ' && state === 'paused') { resume(); return; }
  if (!overlay.hidden && e.target && e.target.tagName === 'BUTTON' && (k === 'enter' || k === ' ')) return;
  if (!audioUnlocked) unlockAudio();
  if (state !== 'playing') return;
  if (k === '1') { setWeapon('main'); return; }
  if (k === '2' || k === 'q') {
    if (k === 'q') setWeapon(weapon === 'main' ? 'spread' : 'main');
    else setWeapon('spread');
    return;
  }
  keys.add(k);
  if (k === 'w' || k === 'a' || k === 's' || k === 'd' || k.startsWith('arrow')) noteInput('move', k);
  if (k === ' ') noteInput('fire', 'space');
});
addEventListener('keyup', (e) => { keys.delete(e.key.toLowerCase()); });

addEventListener('blur', () => {
  if (state === 'playing') pause('blur');
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (state === 'playing') pause('blur');
  } else if (state === 'paused' && pauseReason === 'blur') {
    resume();
  }
});
addEventListener('focus', () => {
  if (state === 'paused' && pauseReason === 'blur' && !document.hidden) resume();
});

function snapshot() {
  return {
    phase: state,
    score: score,
    wave: wave,
    shield: shield,
    weapon: weapon,
    invulnerable: Math.max(0, invulnerable),
    cool: Math.max(0, cool),
    spawnTimer: spawnTimer,
    toSpawn: toSpawn,
    scroll: scroll,
    waveNotice: waveNotice,
    ship: { x: ship.x, y: ship.y, a: ship.a },
    station: { x: station.x, y: station.y, w: station.w, h: station.h },
    comets: comets.map((k) => ({ x: k.x, y: k.y, hp: k.hp, vx: k.vx, vy: k.vy, r: k.r })),
    bullets: bullets.map((b) => ({ x: b.x, y: b.y, vx: b.vx, vy: b.vy, weapon: b.weapon })),
    muted: muted,
    volume: volume,
    audioUnlocked: audioUnlocked,
    audioState: audio ? audio.state : 'none',
    frame: frameId,
    virtual: { W: W, H: H },
    inner: { w: window.innerWidth, h: window.innerHeight },
    fullscreen: !!(document.fullscreenElement || document.webkitFullscreenElement),
  };
}

window.__FORMULAS = FORMULAS;
window.__game = {
  state: snapshot,
  formulas: FORMULAS,
  log: eventLog,
  inputLog: inputLog,
  audioLog: audioLog,
  collisionLog: collisionLog,
  perf: perf,
  summarizePerf: summarizePerf,
  downloadPerf: downloadPerf,
};

if (params.get('perf') === '1') perfPanel.hidden = false;

Promise.all(ASSETS.map(([name, file]) => loadImage(name, file))).then(() => {
  ready = true;
  reset();
  const aspects = {};
  Object.keys(images).forEach((name) => {
    aspects[name] = [images[name].naturalWidth, images[name].naturalHeight];
  });
  logEvent('boot', { aspects: aspects, formulas: { count1: FORMULAS.count(1), count2: FORMULAS.count(2), count10: FORMULAS.count(10), hp1: FORMULAS.hp(1), hp5: FORMULAS.hp(5), hp10: FORMULAS.hp(10) } });
  showScreen('title');
  hud();
}).catch((err) => {
  headline.textContent = 'Art could not load.';
  description.textContent = err.message + '. Reload to try again.';
  startBtn.disabled = false;
  startBtn.textContent = 'Reload';
  startBtn.onclick = () => location.reload();
});

requestAnimationFrame(frame);
