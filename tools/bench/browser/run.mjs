import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=swiftshader'] });
const out = [];
for (const v of process.argv.slice(2)) { const p = await b.newPage(); await p.goto(`http://127.0.0.1:${process.env.PORT || 8765}/bench.html?${v}`); await p.waitForFunction('window.RESULT', { timeout: 600000 }); const r = await p.evaluate(() => window.RESULT); console.log(v, JSON.stringify(r)); out.push(r); await p.close(); }
await b.close();
