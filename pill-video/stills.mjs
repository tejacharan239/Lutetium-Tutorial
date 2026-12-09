// node stills.mjs <outdir> t1 t2 ...   -> full-size PNG per time, for checking poses
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
const [out, ...ts] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--hide-scrollbars'] });
const p = await (await b.newContext({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 })).newPage();
p.on('pageerror', e => console.error('PAGEERR', String(e)));
p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.error('CONSOLE', m.text()); });
await p.goto(process.env.URL || 'http://localhost:8765/index.html');
await p.waitForFunction(() => window.READY === true, { timeout: 120000 });
for (const t of ts) {
  const t0 = Date.now();
  await p.evaluate(t => window.seek(t), +t);
  await p.screenshot({ path: `${out}/t${(+t).toFixed(2).padStart(5, '0')}.png` });
  console.log(t, Date.now() - t0, 'ms');
}
await b.close();
