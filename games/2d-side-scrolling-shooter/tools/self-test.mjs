/**
 * Local evidence collector. Not part of the game runtime.
 * Requires playwright-core and the installed Google Chrome channel.
 *
 *   PLAYWRIGHT_CORE=/path/to/playwright-core node tools/self-test.mjs
 * Chrome channel must be installed. Video capture needs Playwright's ffmpeg.
 */
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE || '/tmp/pw/node_modules/playwright-core');
import { spawn } from 'node:child_process';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const evidence = path.join(root, 'evidence');
const shots = path.join(evidence, 'screenshots');
const logs = path.join(evidence, 'logs');
const videoDir = path.join(evidence, 'video');
const port = 8765;
const base = `http://127.0.0.1:${port}/index.html`;

await mkdir(shots, { recursive: true });
await mkdir(logs, { recursive: true });
await mkdir(videoDir, { recursive: true });

const notes = [];
function note(msg) {
  notes.push(msg);
  console.log(msg);
}

const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], {
  cwd: root,
  stdio: 'ignore',
});
await wait(350);

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-precise-memory-info'],
});

const external = [];
function watch(page) {
  page.on('pageerror', (err) => note('PAGEERROR ' + err.message));
  page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith('http://127.0.0.1:' + port) && !url.startsWith('file:') && !url.startsWith('data:')) {
      external.push(url);
    }
  });
}

async function dump(name, data) {
  await writeFile(path.join(logs, name), JSON.stringify(data, null, 2));
}

const BOT = `(() => {
  if (window.__botInstalled) return;
  window.__botInstalled = true;
  window.__holdFire = true;
  const held = {};
  function setKey(k, down) {
    if (!!held[k] === down) return;
    held[k] = down;
    window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { key: k, bubbles: true }));
  }
  window.__releaseBotKeys = () => { for (const k of Object.keys(held)) setKey(k, false); };
  function tick() {
    if (!window.__botInstalled) return;
    const s = window.__game.state();
    if (s.phase === 'playing') {
      const guard = { x: 620, y: 230 };
      let tx = guard.x, ty = guard.y;
      for (const c of s.comets) {
        if (Math.hypot(c.x - s.ship.x, c.y - s.ship.y) < 120) {
          tx = s.ship.x + Math.sign(s.ship.x - c.x || 1) * 90;
          ty = s.ship.y + Math.sign(s.ship.y - c.y || 1) * 90;
        }
      }
      setKey('d', tx - s.ship.x > 24);
      setKey('a', tx - s.ship.x < -24);
      setKey('s', ty - s.ship.y > 24);
      setKey('w', ty - s.ship.y < -24);
      setKey(' ', window.__holdFire !== false);
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})()`;

async function startGame(page) {
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__game && window.__game.state().phase === 'title');
}

function audit(log) {
  const errors = [];
  const spawns = {};
  for (const e of log) {
    if (e.type === 'spawn') {
      spawns[e.wave] = (spawns[e.wave] || 0) + 1;
      const hp = 2 + Math.floor(e.wave / 3);
      if (e.hp !== hp) errors.push('hp wave ' + e.wave + ' got ' + e.hp);
    }
    if (e.type === 'kill' && e.scoreDelta !== 25 * e.wave) errors.push('score delta ' + JSON.stringify(e));
  }
  for (const wave of Object.keys(spawns)) {
    const w = Number(wave);
    const expect = w <= 1 ? 7 : 5 + w * 2;
    if (spawns[w] !== expect) errors.push('spawn count wave ' + w + ' got ' + spawns[w] + ' expect ' + expect);
  }
  const fires = log.filter((e) => e.type === 'fire' && e.weapon === 'main');
  const gaps = [];
  for (let i = 1; i < fires.length; i++) {
    gaps.push(fires[i].ms - fires[i - 1].ms);
  }
  return { errors, spawns, killCount: log.filter((e) => e.type === 'kill').length, fireGaps: gaps.slice(0, 12) };
}

try {
  const osRelease = await readFile('/etc/os-release', 'utf8').catch(() => '');
  const cpu = os.cpus()[0] ? os.cpus()[0].model : 'unknown';
  const envBase = {
    platform: os.platform(),
    release: os.release(),
    osRelease,
    cpu,
    memoryGB: Math.round(os.totalmem() / 1024 / 1024 / 1024 * 10) / 10,
    arch: os.arch(),
    note: 'This host is not Windows 10/11. Do not treat these strings as T-Chrome or T-Edge hardware.',
  };

  // --- Demo flow with video ---
  const demo = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
    recordVideo: { dir: videoDir, size: { width: 1280, height: 720 } },
  });
  const page = await demo.newPage();
  watch(page);
  await startGame(page);
  const before = await page.evaluate(() => ({
    phase: window.__game.state().phase,
    audioState: window.__game.state().audioState,
    unlocked: window.__game.state().audioUnlocked,
    played: window.__game.audioLog.filter((e) => e.played).length,
    headline: document.getElementById('headline').textContent,
    sound: document.getElementById('sound').textContent,
  }));
  await page.screenshot({ path: path.join(shots, 'start-screen.png') });
  note('start ' + JSON.stringify(before));

  await page.click('#start');
  await page.waitForFunction(() => window.__game.state().phase === 'playing');
  await page.mouse.move(1000, 420);
  await page.waitForFunction(() => window.__game.state().comets.some((c) => c.x < window.__game.state().virtual.W));
  await page.screenshot({ path: path.join(shots, 'wave-1.png') });

  await page.keyboard.down('d');
  await page.mouse.move(1100, 430);
  await page.mouse.down();
  await wait(280);
  await page.mouse.up();
  await page.keyboard.up('d');
  const latency = await page.evaluate(() => window.__game.inputLog);
  await dump('input-latency.json', latency);

  await page.keyboard.press('2');
  await page.mouse.move(1080, 400);
  await page.mouse.down();
  await wait(180);
  await page.screenshot({ path: path.join(shots, 'weapon-spread.png') });
  await page.mouse.up();
  await page.keyboard.press('1');
  await page.mouse.down();
  await wait(160);
  await page.screenshot({ path: path.join(shots, 'weapon-main.png') });
  await page.mouse.up();

  const prePause = await page.evaluate(() => window.__game.state());
  await page.keyboard.press('p');
  await wait(500);
  const midPause = await page.evaluate(() => window.__game.state());
  const pauseSame = midPause.phase === 'paused'
    && midPause.score === prePause.score
    && midPause.wave === prePause.wave
    && midPause.shield === prePause.shield
    && Math.abs(midPause.ship.x - prePause.ship.x) < 0.01
    && midPause.comets.length === prePause.comets.length
    && midPause.comets.every((c, i) => Math.abs(c.x - prePause.comets[i].x) < 0.01 && c.hp === prePause.comets[i].hp);
  await page.screenshot({ path: path.join(shots, 'paused.png') });
  await page.keyboard.press('p');
  await page.waitForFunction(() => window.__game.state().phase === 'playing');
  note('pause/resume frozen=' + pauseSame);

  await page.evaluate(() => {
    const el = document.getElementById('volume');
    el.value = '30';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.click('#sound');
  const muted = await page.evaluate(() => ({ muted: window.__game.state().muted, volume: window.__game.state().volume, label: document.getElementById('volume-label').textContent, sound: document.getElementById('sound').textContent }));
  await page.click('#sound');
  const unmuted = await page.evaluate(() => ({ muted: window.__game.state().muted, volume: window.__game.state().volume, sound: document.getElementById('sound').textContent }));
  note('audio controls ' + JSON.stringify({ muted, unmuted }));

  const blurBefore = await page.evaluate(() => window.__game.state());
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await wait(400);
  const blurMid = await page.evaluate(() => window.__game.state());
  const blurFrozen = blurMid.phase === 'paused' && blurMid.score === blurBefore.score && Math.abs(blurMid.ship.x - blurBefore.ship.x) < 0.01;
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await wait(200);
  const blurAfter = await page.evaluate(() => window.__game.state());
  note('blur frozen=' + blurFrozen + ' resumed=' + (blurAfter.phase === 'playing') + ' score=' + blurAfter.score);

  await page.keyboard.press('p');
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await wait(150);
  const userPause = await page.evaluate(() => window.__game.state().phase);
  await page.click('#start');
  await page.waitForFunction(() => window.__game.state().phase === 'playing');
  note('user pause survives focus=' + (userPause === 'paused'));

  const audioSlice = await page.evaluate(() => ({
    audioLog: window.__game.audioLog.filter((e) => e.name === 'fire' || e.name === 'hit' || e.name === 'destroy').slice(0, 30),
    collision: window.__game.collisionLog.slice(0, 20),
  }));
  await dump('audio-log.json', audioSlice.audioLog);
  await dump('collision-log.json', audioSlice.collision);
  await dump('pause-log.json', { pauseSame, blurFrozen, blurResumed: blurAfter.phase === 'playing', userPauseStays: userPause === 'paused', prePause, midPause });

  await page.screenshot({ path: path.join(shots, 'demo-combat.png') });
  const video = page.video();
  await demo.close();
  if (video) {
    const saved = await video.path();
    note('video ' + saved);
  }

  // --- Resolutions ---
  const resolutions = [
    ['r1-1920x1080', 1920, 1080],
    ['r2-1366x768', 1366, 768],
    ['r3-1280x720', 1280, 720],
    ['r4-2560x1440', 2560, 1440],
  ];
  const resolutionReport = [];
  for (const [name, w, h] of resolutions) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    const p = await ctx.newPage();
    watch(p);
    await startGame(p);
    await p.click('#start');
    await p.waitForFunction(() => window.__game.state().phase === 'playing');
    await p.mouse.move(Math.round(w * 0.72), Math.round(h * 0.48));
    await p.keyboard.down('d');
    await p.mouse.down();
    await wait(200);
    await p.mouse.up();
    await p.keyboard.up('d');
    const info = await p.evaluate(() => {
      const s = window.__game.state();
      const shipW = 210;
      const shipH = shipW * (542 / 179) * (179 / 542);
      return {
        inner: s.inner,
        virtual: s.virtual,
        fullscreen: s.fullscreen,
        bullets: s.bullets.length,
        ship: s.ship,
        station: s.station,
        shipInside: s.ship.x > 100 && s.ship.x < s.virtual.W - 100 && s.ship.y > 80 && s.ship.y < s.virtual.H - 40,
        stationInside: s.station.x - s.station.w / 2 > 0 && s.station.y - s.station.h / 2 > 0 && s.station.x + s.station.w / 2 < s.virtual.W,
      };
    });
    await p.screenshot({ path: path.join(shots, name + '.png') });
    resolutionReport.push({ name, requested: { w, h }, info });
    note(name + ' inner=' + info.inner.w + 'x' + info.inner.h + ' bullets=' + info.bullets);
    await ctx.close();
  }

  // Fullscreen at 1920x1080
  {
    const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
    const p = await ctx.newPage();
    watch(p);
    await startGame(p);
    await p.click('#start');
    await p.waitForFunction(() => window.__game.state().phase === 'playing');
    let fullscreenError = null;
    try {
      await p.click('#full');
      await wait(400);
    } catch (err) {
      fullscreenError = String(err);
    }
    const fs = await p.evaluate(() => ({
      fullscreen: !!(document.fullscreenElement || document.webkitFullscreenElement),
      inner: { w: innerWidth, h: innerHeight },
    }));
    await p.screenshot({ path: path.join(shots, 'r1-1920x1080-fullscreen.png') });
    resolutionReport.push({ name: 'r1-fullscreen', fullscreenError, fs });
    note('fullscreen ' + JSON.stringify(fs) + (fullscreenError ? ' err ' + fullscreenError : ''));
    await ctx.close();
  }
  await dump('resolutions.json', resolutionReport);

  // --- dt / fps movement ---
  async function moveSample(stress) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    const p = await ctx.newPage();
    watch(p);
    const url = stress ? base + '?stress=' + stress : base;
    await p.goto(url, { waitUntil: 'networkidle' });
    await p.waitForFunction(() => window.__game && window.__game.state().phase === 'title');
    await p.click('#start');
    await p.waitForFunction(() => window.__game.state().phase === 'playing');
    const sample = await p.evaluate(async () => {
      const frames = [];
      const tStart = performance.now();
      let x0 = null;
      let t0 = 0;
      let x1 = null;
      let t1 = 0;
      let startedHold = false;
      let finishedHold = false;
      window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
      await new Promise((resolve) => {
        function step(t) {
          frames.push(t);
          const elapsed = t - tStart;
          if (!startedHold && elapsed >= 4000) {
            x0 = window.__game.state().ship.x;
            t0 = performance.now();
            window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', bubbles: true }));
            startedHold = true;
          }
          if (startedHold && !finishedHold && performance.now() - t0 >= 2000) {
            x1 = window.__game.state().ship.x;
            t1 = performance.now();
            window.dispatchEvent(new KeyboardEvent('keyup', { key: 'd', bubbles: true }));
            finishedHold = true;
          }
          if (elapsed >= 10000) resolve();
          else requestAnimationFrame(step);
        }
        requestAnimationFrame(step);
      });
      window.dispatchEvent(new KeyboardEvent('keyup', { key: ' ', bubbles: true }));
      window.dispatchEvent(new KeyboardEvent('keyup', { key: 'd', bubbles: true }));
      let acc = 0;
      let n = 0;
      let minDt = Infinity;
      let maxDt = 0;
      for (let i = 1; i < frames.length; i++) {
        const dt = frames[i] - frames[i - 1];
        if (dt > 0 && dt < 250) {
          acc += 1000 / dt;
          n += 1;
          if (dt < minDt) minDt = dt;
          if (dt > maxDt) maxDt = dt;
        }
      }
      return {
        dx: x1 - x0,
        holdMs: t1 - t0,
        x0, x1,
        avgFps: n ? acc / n : 0,
        frames: n,
        minDt, maxDt,
        phase: window.__game.state().phase,
        shield: window.__game.state().shield,
        perf: window.__game.summarizePerf(),
      };
    });
    await ctx.close();
    return sample;
  }

  const normalMove = await moveSample(0);
  note('move normal fps=' + normalMove.avgFps.toFixed(2) + ' dx=' + normalMove.dx.toFixed(2) + ' hold=' + normalMove.holdMs.toFixed(1));
  let stress = 12;
  let slowMove = await moveSample(stress);
  note('move stress ' + stress + ' fps=' + slowMove.avgFps.toFixed(2));
  if (slowMove.avgFps > 40 || slowMove.avgFps < 30) {
    stress = slowMove.avgFps > 40 ? 22 : 10;
    slowMove = await moveSample(stress);
    note('move stress retry ' + stress + ' fps=' + slowMove.avgFps.toFixed(2));
  }
  const longer = Math.max(Math.abs(normalMove.dx), Math.abs(slowMove.dx));
  const dxDiff = Math.abs(normalMove.dx - slowMove.dx);
  const dxRatio = longer ? dxDiff / longer : 0;
  await dump('dt-movement.json', { normalMove, slowMove, stress, dxDiff, dxRatio, within10Percent: dxRatio <= 0.1 });
  note('dt ratio ' + dxRatio.toFixed(4));

  // --- Long run: wave 5, victory, perf sample ---
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    const p = await ctx.newPage();
    watch(p);
    await p.goto(base + '?perf=1', { waitUntil: 'networkidle' });
    await p.waitForFunction(() => window.__game && window.__game.state().phase === 'title');
    await p.click('#start');
    await p.evaluate(BOT);
    let wave5Shot = false;
    const started = Date.now();
    let finalPhase = 'playing';
    while (Date.now() - started < 240000) {
      const s = await p.evaluate(() => {
        const st = window.__game.state();
        const onScreen = st.comets.filter((c) => c.x > 40 && c.x < st.virtual.W - 10).length;
        return { phase: st.phase, wave: st.wave, score: st.score, shield: st.shield, comets: st.comets.length, onScreen };
      });
      finalPhase = s.phase;
      if (!wave5Shot && s.wave === 5) {
        await p.evaluate(() => { window.__holdFire = false; });
        if (s.onScreen >= 3) {
          await p.mouse.move(1000, 420);
          await wait(100);
          await p.screenshot({ path: path.join(shots, 'wave-5.png') });
          wave5Shot = true;
          await p.evaluate(() => { window.__holdFire = true; });
          note('wave 5 screenshot comets=' + s.comets + ' onScreen=' + s.onScreen + ' score=' + s.score + ' shield=' + s.shield);
        }
      }
      if (s.phase === 'victory' || s.phase === 'defeat') break;
      await wait(200);
    }
    if (!wave5Shot) {
      await p.screenshot({ path: path.join(shots, 'wave-5.png') });
      note('wave 5 screenshot fallback');
    }
    const endState = await p.evaluate(() => window.__game.state());
    await p.screenshot({ path: path.join(shots, endState.phase === 'victory' ? 'victory.png' : 'defeat.png') });
    note('long run phase=' + endState.phase + ' wave=' + endState.wave + ' score=' + endState.score + ' shield=' + endState.shield);
    if (endState.phase === 'victory' || endState.phase === 'defeat') {
      await p.click('#start');
      await wait(300);
      const restarted = await p.evaluate(() => window.__game.state());
      note('restart phase=' + restarted.phase + ' wave=' + restarted.wave + ' score=' + restarted.score + ' shield=' + restarted.shield + ' weapon=' + restarted.weapon);
      await dump('restart.json', { before: { phase: endState.phase, wave: endState.wave, score: endState.score, shield: endState.shield }, after: restarted });
    }
    const bundle = await p.evaluate(() => ({
      log: window.__game.log,
      summary: window.__game.summarizePerf(),
      seconds: window.__game.perf.seconds,
      memory: window.__game.perf.memory,
      longFrames: window.__game.perf.longFrames,
      userAgent: navigator.userAgent,
      webgl: (() => {
        try {
          const c = document.createElement('canvas');
          const gl = c.getContext('webgl');
          if (!gl) return null;
          const ext = gl.getExtension('WEBGL_debug_renderer_info');
          return {
            vendor: ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
            renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
          };
        } catch (err) { return { error: String(err) }; }
      })(),
    }));
    const checked = audit(bundle.log);
    note('formula errors ' + JSON.stringify(checked.errors));
    note('spawns ' + JSON.stringify(checked.spawns));
    await dump('flow-log.json', bundle.log);
    await dump('formula-audit.json', checked);
    await dump('fps-sample.json', { summary: bundle.summary, seconds: bundle.seconds, longFrames: bundle.longFrames, label: 'Short session on this Linux host. Not a 10-minute T-Chrome or T-Edge acceptance run.' });
    await dump('memory-sample.json', { samples: bundle.memory, label: 'performance.memory samples from this session only. Not a 30-minute acceptance run.' });
    await dump('static-deploy-flow.json', {
      url: base + '?perf=1',
      server: 'python3 -m http.server ' + port,
      finalPhase: endState.phase,
      wave: endState.wave,
      score: endState.score,
      shield: endState.shield,
      formulaErrors: checked.errors,
    });
    envBase.userAgent = bundle.userAgent;
    envBase.webgl = bundle.webgl;
    envBase.browserVersion = browser.version();
    await ctx.close();
  }

  // --- Offline file:// to a loss, then restart ---
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, offline: true });
    const p = await ctx.newPage();
    const offlineExternal = [];
    p.on('request', (req) => {
      const url = req.url();
      if (!url.startsWith('file:') && !url.startsWith('data:')) offlineExternal.push(url);
    });
    p.on('pageerror', (err) => note('OFFLINE PAGEERROR ' + err.message));
    await p.goto('file://' + path.join(root, 'index.html'));
    await p.waitForFunction(() => window.__game && window.__game.state().phase === 'title', { timeout: 15000 });
    await p.click('#start');
    await p.waitForFunction(() => window.__game.state().phase === 'defeat', { timeout: 90000 });
    const lost = await p.evaluate(() => ({
      phase: window.__game.state().phase,
      result: document.getElementById('result').textContent,
      headline: document.getElementById('headline').textContent,
      wave: window.__game.state().wave,
      score: window.__game.state().score,
      shield: window.__game.state().shield,
    }));
    await p.screenshot({ path: path.join(shots, 'defeat-offline.png') });
    await p.click('#start');
    await wait(400);
    const again = await p.evaluate(() => window.__game.state());
    note('offline defeat ' + JSON.stringify(lost) + ' restart wave=' + again.wave + ' score=' + again.score + ' shield=' + again.shield);
    await dump('offline-flow.json', { lost, restart: { phase: again.phase, wave: again.wave, score: again.score, shield: again.shield, weapon: again.weapon }, offlineExternal });
    await ctx.close();
  }

  envBase.externalRequests = external;
  envBase.notes = notes;
  await dump('environment.json', envBase);
  await writeFile(path.join(logs, 'self-test-notes.txt'), notes.join('\n') + '\n');
  note('external requests ' + external.length);
} finally {
  await browser.close();
  server.kill();
}
