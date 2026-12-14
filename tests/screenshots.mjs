// Generates the README screenshots from a throwaway server with sample data.
// Usage: npm run screenshots   (needs Playwright's Chromium: npx playwright install chromium)
import {spawn} from 'node:child_process';
import {mkdirSync} from 'node:fs';
import {chromium, devices} from '@playwright/test';

const PORT = 8014;
const BASE = `http://127.0.0.1:${PORT}`;
const PY = process.env.E2E_PYTHON || (process.platform === 'win32' ? '.venv\\Scripts\\python' : '.venv/bin/python');
const H = {'X-Request': 'GaiaLeaf', 'Content-Type': 'application/json'};

const server = spawn(PY, ['tests/e2e/server.py'], {env: {...process.env, E2E_PORT: String(PORT)}, stdio: 'inherit'});
const stop = () => server.kill();
process.on('exit', stop);

for (let i = 0; i < 60; i++) {
  try { if ((await fetch(`${BASE}/api/health`)).ok) break; } catch { /* starting */ }
  await new Promise((r) => setTimeout(r, 250));
}

const browser = await chromium.launch();
const seedCtx = await browser.newContext();
await seedCtx.request.post(`${BASE}/api/login`, {headers: H, data: {password: 'e2e-test-password-123'}});
const post = async (path, data) => (await seedCtx.request.post(BASE + path, {headers: H, data})).json();
const home = await post('/api/labels', {name: 'Home'});
const work = await post('/api/labels', {name: 'Work'});
const tomorrow = new Date(Date.now() + 86400e3).toISOString();
const notes = [
  {title: 'Weekend groceries', type: 'checklist', color: 'green', pinned: true, items: [{text: 'Oat milk'}, {text: 'Basil and tomatoes'}, {text: 'Sourdough', checked: true}, {text: 'Coffee beans'}]},
  {title: 'Trip ideas', body: 'Lisbon in spring\nNight train through the Alps\nA slow week on the coast with nothing planned', color: 'blue', pinned: true},
  {title: 'Quote', body: 'The best time to plant a tree was twenty years ago. The second best time is now.', color: 'yellow'},
  {title: 'Call the plumber', body: 'Kitchen tap is dripping again. Ask about the boiler service too.', reminder_at: tomorrow, color: 'orange'},
  {title: 'Roadmap', type: 'checklist', color: 'purple', items: [{text: 'Ship v1.0'}, {text: 'Write the docs'}, {text: 'Backups to B2', checked: true}]},
  {title: 'Reading list', body: 'Designing Data-Intensive Applications\nThe Pragmatic Programmer\nA Pattern Language', color: 'teal'},
  {body: 'Remember: water the plants on Thursday.', color: 'pink'},
  {title: 'Sourdough', body: '500g flour, 350g water, 100g starter, 10g salt. Fold every 30 minutes, bake at 240°C.', color: 'brown'},
];
for (const n of notes) await post('/api/notes', n);
const list = (await (await seedCtx.request.get(`${BASE}/api/notes`)).json()).notes;
for (const [title, label] of [['Weekend groceries', home], ['Roadmap', work], ['Trip ideas', home]]) {
  const n = list.find((x) => x.title === title);
  await seedCtx.request.patch(`${BASE}/api/notes/${n.id}`, {headers: H, data: {label_ids: [label.id]}});
}
const state = await seedCtx.storageState();

const OUT = process.env.SHOTS_DIR || 'screenshots';
mkdirSync(OUT, {recursive: true});
const shots = [
  ['desktop', {viewport: {width: 1360, height: 860}}],
  ['phone', {...devices['Pixel 7']}],
];
for (const [name, opts] of shots) {
  for (const scheme of ['light', 'dark']) {
    const ctx = await browser.newContext({...opts, storageState: state, colorScheme: scheme, serviceWorkers: 'block'});
    const page = await ctx.newPage();
    await page.goto(BASE);
    await page.waitForSelector('.note');
    await page.waitForTimeout(400);
    if (name === 'desktop') {
      // Computers: the list with a note open beside it.
      await page.locator('.note', {hasText: 'Weekend groceries'}).click();
      await page.waitForTimeout(300);
      await page.screenshot({path: `${OUT}/${name}-${scheme}.png`});
    } else {
      // Phones: the list, then a note opened full screen.
      await page.screenshot({path: `${OUT}/${name}-${scheme}.png`});
      await page.locator('.note', {hasText: 'Trip ideas'}).click();
      await page.waitForTimeout(300);
      await page.screenshot({path: `${OUT}/${name}-editor-${scheme}.png`});
    }
    await ctx.close();
  }
}
await browser.close();
stop();
console.log(`Screenshots written to ${OUT}/`);
