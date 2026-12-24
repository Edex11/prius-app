// Smoke test for the Hybrid System page: opens it in headless Chrome, runs the demo, visits every tab,
// and fails on any JavaScript error or broken basic behaviour.
// usage: node tests/smoke.mjs <url or file path> [chrome path]
import puppeteer from 'puppeteer-core';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const target = process.argv[2] || 'ios/Web/index.html';
const url = /^https?:/.test(target) ? target : pathToFileURL(path.resolve(target)).href;
const chrome = (process.argv[3] && !process.argv[3].startsWith('--') ? process.argv[3] : '') || process.env.CHROME || '/usr/bin/google-chrome';
const clean = process.argv.includes('--clean');   // the clean version: 4 tabs, no 3D car, no map, no login
const lang = process.argv.includes('--th') ? 'th' : 'en';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const problems = [];
const check = (ok, what) => { if (!ok) problems.push(what); console.log((ok ? '  ok   ' : '  FAIL ') + what); };

const browser = await puppeteer.launch({
  executablePath: chrome, headless: true,
  args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--window-size=1280,720'],
});
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  page.on('pageerror', e => problems.push('JavaScript error: ' + (e.message || e).toString().split('\n')[0]));
  page.on('console', m => {
    if (m.type() !== 'error') return;
    const t = m.text();
    if (/Failed to load resource|net::ERR|favicon|manifest|sw\.js|tile|ERR_NAME|CORS|Access-Control/i.test(t)) return;   // no network in tests
    problems.push('console error: ' + t.slice(0, 200));
  });
  // a brand-new device: only skip the intro
  await page.evaluateOnNewDocument(lang => {
    if (!sessionStorage.getItem('t')) {
      sessionStorage.setItem('t', '1');
      localStorage.setItem('priusEnergy.v1', JSON.stringify({ migAmber: true, lux: true, ios27: true, welcome: false, lang }));
    }
  }, lang);
  console.log('Language: ' + lang);
  console.log('Opening ' + url);
  await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  await sleep(1500);

  const basics = await page.evaluate(() => ({
    sync: typeof SY === 'object' && SY.active === true && !!SY.dev,
    login: typeof auGo === 'function' && typeof AU !== 'undefined',
    tabs: [...document.querySelectorAll('#tabs button')].map(b => b.dataset.tab),
  }));
  if (clean) check(await page.evaluate(() => SY.active === false && !AU), 'login and sync are off');
  else { check(basics.sync, 'sync is switched on for a new device'); check(basics.login, 'account login is there'); }
  check(basics.tabs.length >= (clean ? 4 : 6), 'all tabs are there (' + basics.tabs.join(', ') + ')');

  await page.evaluate(() => document.getElementById('btnDemo').click());
  let demo = false;
  for (let i = 0; i < 40 && !demo; i++) { await sleep(500); demo = await page.evaluate(() => running && isDemo); }   // slow test machines need a while
  check(demo, 'demo runs');
  await sleep(4000);

  for (const t of clean ? [...basics.tabs, 'live', 'codes', 'energy', 'set'] : basics.tabs) {
    await page.evaluate(t => showTab(t), t);
    await sleep(800);
    check(await page.evaluate(t => document.getElementById('tab-' + t)?.classList.contains('on'), t), 'tab "' + t + '" opens');
  }
  await page.evaluate(() => showTab('live'));
  await sleep(2500);
  const live = await page.evaluate(() => ({ cards: document.querySelectorAll('#ldGrid .ldc').length,
    shown: [...document.querySelectorAll('#ldGrid .ldv b')].filter(b => b.textContent !== '—').length }));
  check(live.cards >= 10, 'Live tab shows its cards (' + live.cards + ')');
  check(live.shown >= 5, 'Live tab shows numbers (' + live.shown + ')');
  const peaks = await page.evaluate(() => [...document.querySelectorAll('#ldGrid .ldpk')].filter(e => e.textContent).length);
  check(peaks >= 5, 'Live tab graphs show their peaks (' + peaks + ')');

  await page.evaluate(() => { showTab('codes'); document.getElementById('btnCodes').click() });
  await sleep(4000);
  check(await page.evaluate(() => /^\d+$/.test(document.getElementById('dgN').textContent)), 'Diagnostics scan finishes');

  await page.evaluate(() => showTab('energy'));
  await sleep(1000);
  check(await page.evaluate(() => document.querySelectorAll('#dash > *').length > 3), 'dashboard has cards');
  if (clean) {
    await page.evaluate(() => showTab('home')); await sleep(1500);
    check(await page.evaluate(() => /^\d+$/.test(document.getElementById('hmSpd').textContent)), 'Home shows the speed');
    check(await page.evaluate(() => /^\d/.test(document.getElementById('hmSoc').textContent)), 'Home shows the battery charge');
  }
  let has3d = clean;
  for (let i = 0; i < 20 && !has3d; i++) { await sleep(500); has3d = await page.evaluate(() => !!window.THREE && !!window.GLTFLoader && typeof car3d !== 'undefined' && !!car3d); }
  if (!clean) check(has3d, '3D car code loads');
} finally {
  await browser.close();
}
if (problems.length) {
  console.log('\n' + problems.length + ' problem(s):\n - ' + [...new Set(problems)].join('\n - '));
  process.exit(1);
}
console.log('\nAll good.');
