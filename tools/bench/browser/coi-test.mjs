// Open the built app with ?mt=1 on a plain server (no COOP/COEP): the service worker must isolate it after one reload.
import puppeteer from 'puppeteer-core';
const URL0 = process.argv[2] || 'http://localhost:8770/?mt=1';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
const p = await b.newPage(); const logs = [];
p.on('console', (m) => logs.push(`${m.type()}: ${m.text()}`)); p.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
p.on('requestfailed', (r) => logs.push('failed: ' + r.url() + ' ' + r.failure()?.errorText));
await p.goto(URL0, { waitUntil: 'networkidle0' });
await new Promise((r) => setTimeout(r, 4000));
try { await p.waitForNavigation({ timeout: 8000 }); } catch {}
await new Promise((r) => setTimeout(r, 3000));
const st = await p.evaluate(() => ({ iso: crossOriginIsolated, sab: typeof SharedArrayBuffer, ctl: !!navigator.serviceWorker?.controller, sec: isSecureContext, sw: 'serviceWorker' in navigator, fonts: document.fonts.status, hc: navigator.hardwareConcurrency, href: location.href }));
console.log('state', JSON.stringify(st));
// start the mic (fake device) so the model loads with the chosen thread count
await p.evaluate(() => { for (const b of document.querySelectorAll('button')) if (/^\s*(Ötür|Keç|Skip)\s*$/.test(b.textContent||'')) b.click(); });
await new Promise((r) => setTimeout(r, 1500));
const btn = await p.$('.t-mic');
console.log('btn', !!btn); if (btn) { await p.evaluate((e) => e.click(), btn); }
await new Promise((r) => setTimeout(r, 25000));
console.log('ui', JSON.stringify(await p.evaluate(() => ({ mic: document.querySelector('.t-mic')?.getAttribute('aria-pressed'), dis: document.querySelector('.t-mic')?.disabled, st: document.querySelector('.t-status, [class*=status]')?.textContent?.slice(0,120), cls: document.documentElement.className + ' ' + document.body.className }))));
const t0=Date.now(); console.log('perf', JSON.stringify(await p.evaluate(() => performance.getEntriesByType('resource').filter(e=>/onnx|wasm/.test(e.name)).map(e=>e.name.split('/').pop()+':'+Math.round(e.duration)))));
await p.screenshot({ path: 'coi.png' }); console.log('workers', p.workers().length, p.workers().map((w) => w.url().slice(-60)).join(' | '));
console.log(logs.filter((l) => !/^(debug|verbose)/.test(l)).slice(0, 25).join('\n'));
await b.close();
