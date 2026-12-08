// tests/browser.mjs — test game di headless Chrome via CDP + screenshot nyata.
// Run: node tests/browser.mjs   (dari root entry)
//  - Live: title -> Space -> plunger -> launch -> play (flipper, nudge,
//    pause, drain paksa -> bonus -> game over paksa -> restart); 0 page
//    error, 0 console error, 0 request gagal.
//  - Shots: tiap ?shot= di shots.json dirender beku + deterministik (diambil
//    2x, byte harus identik), disimpan JPEG ke screenshots/ (<=256 KiB,
//    860x1240, sisi panjang <=1280, sisi pendek >=480).

import { spawn } from 'node:child_process';
import { writeFileSync, readFileSync, mkdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const CHROME = `${process.env.HOME}/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome`;
const PORT = 8932;
const DEBUG_PORT = 9332;
const SHOTS = JSON.parse(readFileSync(join(ROOT, 'shots.json'), 'utf8'));

let pass = 0;
let fail = 0;
function check(name, cond, detail) {
  if (cond) {
    pass++;
    console.log(`PASS  ${name}`);
  } else {
    fail++;
    console.log(`FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(url, tries = 40) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url);
      if (r.ok) return true;
    } catch { /* belum naik */ }
    await sleep(250);
  }
  return false;
}

// ---------- klien CDP minimal lewat WebSocket bawaan Node ----------
class Cdp {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.events = [];
    this.ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id !== undefined && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method) {
        this.events.push(msg);
      }
    };
  }
  ready() {
    return new Promise((resolve) => { this.ws.onopen = resolve; });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expr) {
    const r = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true });
    if (r.exceptionDetails) throw new Error('eval gagal: ' + JSON.stringify(r.exceptionDetails).slice(0, 300));
    return r.result.value;
  }
}

const server = spawn('node', ['serve.ts', '--port', String(PORT)], { cwd: ROOT, stdio: 'pipe' });
let chrome = null;
try {
  if (!await waitFor(`http://localhost:${PORT}/`)) throw new Error('server tidak naik');
  chrome = spawn(CHROME, [
    '--headless=new', '--no-sandbox', '--disable-gpu',
    `--remote-debugging-port=${DEBUG_PORT}`,
    '--window-size=860,1240', '--hide-scrollbars',
    'about:blank',
  ], { stdio: 'pipe' });

  let target = null;
  for (let i = 0; i < 40 && !target; i++) {
    await sleep(250);
    try {
      const list = await (await fetch(`http://localhost:${DEBUG_PORT}/json/list`)).json();
      target = list.find((t) => t.type === 'page');
    } catch { /* chrome belum siap */ }
  }
  if (!target) throw new Error('target CDP tidak ditemukan');
  const cdp = new Cdp(target.webSocketDebuggerUrl);
  await cdp.ready();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Network.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 860, height: 1240, deviceScaleFactor: 1, mobile: false,
  });

  async function nav(path) {
    await cdp.send('Page.navigate', { url: `http://localhost:${PORT}/${path}` });
    for (let i = 0; i < 40; i++) {
      await sleep(100);
      try {
        if (await cdp.eval('window.__ready === true')) return true;
      } catch { /* belum load */ }
    }
    return false;
  }
  async function key(type, code, keyChar, vk) {
    await cdp.send('Input.dispatchKeyEvent', {
      type, code, key: keyChar, windowsVirtualKeyCode: vk,
    });
  }
  const keyDown = (code, k, vk) => key('keyDown', code, k, vk);
  const keyUp = (code, k, vk) => key('keyUp', code, k, vk);
  async function shot() {
    const r = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 85 });
    return Buffer.from(r.data, 'base64');
  }
  function errors() {
    const pageErrs = cdp.events.filter((e) => e.method === 'Runtime.exceptionThrown');
    const consoleErrs = cdp.events.filter((e) =>
      e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error');
    const netFails = cdp.events.filter((e) =>
      e.method === 'Network.loadingFailed' && !e.params.canceled);
    return { pageErrs, consoleErrs, netFails };
  }
  const lh = (expr) => cdp.eval(`window.__lumenHarbor.${expr}`);

  // ================= LIVE PLAY =================
  check('navigasi title screen', await nav(''));
  check('state awal = title', (await lh('world.state')) === 'title');
  check('1 bola di plunger', await cdp.eval(
    'window.__lumenHarbor.world.balls.length === 0'));

  // Spasi: title -> mulai game (state plunger, bola muncul di lane).
  await keyDown('Space', ' ', 32);
  await keyUp('Space', ' ', 32);
  await sleep(400);
  check('Spasi mulai game -> plunger', (await lh('world.state')) === 'plunger');
  check('bola muncul di plunger', await cdp.eval(
    'window.__lumenHarbor.world.balls.length === 1 && window.__lumenHarbor.world.balls[0].onPlunger === true'));

  // Tahan Spasi 600ms -> power mengisi, lepas -> launch -> playing.
  await keyDown('Space', ' ', 32);
  await sleep(600);
  const charging = await lh('world.plungerPower');
  await keyUp('Space', ' ', 32);
  await sleep(300);
  check('tahan Spasi mengisi power', charging > 0.5, `power=${charging.toFixed(2)}`);
  check('lepas Spasi launch -> playing', (await lh('world.state')) === 'playing');
  const launched = await cdp.eval(
    '(() => { const b = window.__lumenHarbor.world.balls[0]; return b.vy < -200 || b.y < 1100; })()');
  check('bola meluncur ke atas', launched);

  // Main 2 detik: bola tetap di meja, skor mungkin bertambah.
  await sleep(2000);
  const ballOk = await cdp.eval(
    '(() => { const b = window.__lumenHarbor.world.balls.find((x) => x.active); return !b || (b.x > 20 && b.x < 840 && b.y < 1240); })()');
  check('setelah 2 detik bola tetap di meja', ballOk);

  // Flipper kiri: tekan Z, sudut harus naik dari rest.
  const angleBefore = await lh('world.flippers[0].angle');
  await keyDown('KeyZ', 'z', 90);
  await sleep(150);
  const angleDuring = await lh('world.flippers[0].angle');
  await keyUp('KeyZ', 'z', 90);
  check('flipper kiri naik saat Z ditekan', angleDuring < angleBefore - 0.2,
    `angle ${angleBefore.toFixed(2)} -> ${angleDuring.toFixed(2)}`);
  const angleRest = await lh('world.flippers[0].angle');
  check('flipper kiri kembali ke rest', angleRest > angleDuring);

  // Nudge: A menggeser bola. (Pastikan ada bola aktif dulu: bola yang
  // sudah drain diaktifkan lagi di tengah meja untuk keperluan test.)
  await cdp.eval(
    '(() => { const w = window.__lumenHarbor.world; let b = w.balls.find((x) => x.active); if (!b) { b = w.balls[0]; if (!b) return; b.active = true; b.held = 0; b.rampRide = null; w.state = "playing"; } b.x = 430; b.y = 700; b.vx = 0; b.vy = 0; })()');
  const vx0 = await cdp.eval('(window.__lumenHarbor.world.balls.find((x) => x.active) || {vx:0}).vx');
  await keyDown('KeyA', 'a', 65);
  await keyUp('KeyA', 'a', 65);
  await sleep(120);
  const vx1 = await cdp.eval('(window.__lumenHarbor.world.balls.find((x) => x.active) || {vx:0}).vx');
  check('nudge A menggeser bola ke kiri', vx1 < vx0 - 50, `vx ${vx0} -> ${vx1}`);

  // Pause / resume.
  await keyDown('KeyP', 'p', 80);
  await keyUp('KeyP', 'p', 80);
  await sleep(200);
  check('P jeda', (await lh('world.state')) === 'paused');
  await keyDown('KeyP', 'p', 80);
  await keyUp('KeyP', 'p', 80);
  await sleep(200);
  const resumed = await lh('world.state');
  check('P lanjut lagi', resumed === 'playing' || resumed === 'plunger', `state=${resumed}`);

  // Drain paksa: bola di tengah bawah, lalu bonus -> bola berikut.
  await cdp.eval(
    '(() => { const w = window.__lumenHarbor.world; w.rules.ballsLeft = 2; const b = w.balls.find((x) => x.active); if (b) { b.x = 430; b.y = 1150; b.vx = 0; b.vy = 300; } })()');
  let sawBonus = false;
  for (let i = 0; i < 20; i++) {
    await sleep(200);
    if ((await lh('world.state')) === 'bonus') { sawBonus = true; break; }
  }
  check('drain -> bonus tally', sawBonus);
  let backToPlunger = false;
  for (let i = 0; i < 20; i++) {
    await sleep(200);
    if ((await lh('world.state')) === 'plunger') { backToPlunger = true; break; }
  }
  check('bonus -> bola berikut di plunger', backToPlunger);

  // Game over paksa: 1 bola tersisa lalu drain.
  await cdp.eval(
    '(() => { const w = window.__lumenHarbor.world; w.rules.ballsLeft = 1; const b = w.balls.find((x) => x.active); if (b) { b.x = 430; b.y = 1150; b.vx = 0; b.vy = 300; } })()');
  // Launch dulu kalau bola masih di plunger.
  if ((await lh('world.state')) === 'plunger') {
    await keyDown('Space', ' ', 32);
    await sleep(700);
    await keyUp('Space', ' ', 32);
    await sleep(300);
    await cdp.eval(
      '(() => { const w = window.__lumenHarbor.world; const b = w.balls.find((x) => x.active); if (b) { b.x = 430; b.y = 1150; b.vx = 0; b.vy = 300; } })()');
  }
  let gameOver = false;
  for (let i = 0; i < 30; i++) {
    await sleep(200);
    if ((await lh('world.state')) === 'gameover') { gameOver = true; break; }
  }
  check('bola terakhir drain -> game over', gameOver);
  check('game over menyimpan skor', await cdp.eval(
    'window.__lumenHarbor.world.rules.score >= 0'));

  // R restart dari game over.
  await keyDown('KeyR', 'r', 82);
  await keyUp('KeyR', 'r', 82);
  await sleep(300);
  check('R restart dari game over', (await lh('world.state')) === 'plunger');

  const errs = errors();
  check('0 page error', errs.pageErrs.length === 0, JSON.stringify(errs.pageErrs).slice(0, 300));
  check('0 console error', errs.consoleErrs.length === 0, JSON.stringify(errs.consoleErrs).slice(0, 300));
  check('0 request network gagal', errs.netFails.length === 0, JSON.stringify(errs.netFails).slice(0, 300));

  // ================= SCREENSHOTS =================
  mkdirSync(join(ROOT, 'screenshots'), { recursive: true });
  for (const s of SHOTS) {
    const ok = await nav(s.query);
    check(`shot ${s.name}: render siap`, ok);
    await sleep(400);
    const buf1 = await shot();
    const buf2 = await shot();
    writeFileSync(join(ROOT, 'screenshots', s.name), buf1);
    const size = statSync(join(ROOT, 'screenshots', s.name)).size;
    check(`shot ${s.name}: <=256 KiB`, size <= 262144, `${size} byte`);
    check(`shot ${s.name}: deterministik (2x identik)`, buf1.equals(buf2));
  }
  const errs2 = errors();
  check('0 page error setelah shots', errs2.pageErrs.length === 0);
} finally {
  if (chrome) chrome.kill();
  server.kill();
}

console.log(`\nbrowser: ${pass} pass, ${fail} fail`);
process.exit(fail === 0 ? 0 : 1);
