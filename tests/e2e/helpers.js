import {expect, test as base} from '@playwright/test';

const H = {'X-Request': 'GaiaLeaf'};
export const external = [];

/** Every test blocks non-local requests (and records them) and starts from an empty notebook. */
export const test = base.extend({
  page: async ({page, request}, use) => {
    external.length = 0;
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (['127.0.0.1', 'localhost'].includes(url.hostname) || ['data:', 'blob:'].includes(url.protocol)) return route.continue();
      external.push(route.request().url());
      return route.abort();
    });
    await wipe(request);
    await use(page);
    expect(external, 'no external network requests').toEqual([]);
  },
});
export {expect};

export async function wipe(request) {
  const all = [];
  for (const view of ['notes', 'archive', 'trash']) {
    const r = await (await request.get(`/api/notes?view=${view}`)).json();
    all.push(...(r.notes || r));
  }
  for (const n of all) {
    if (!n.trashed_at) await request.delete(`/api/notes/${n.id}`, {headers: H});
    await request.delete(`/api/notes/${n.id}?permanent=1`, {headers: H});
  }
  await request.put('/api/settings', {headers: H, data: {theme: 'system', density: 'comfortable', move_completed: true}});
  const labels = await (await request.get('/api/labels')).json();
  for (const l of labels.labels || labels) await request.delete(`/api/labels/${l.id}`, {headers: H});
}

export async function seed(request, notes) {
  const out = [];
  for (const n of notes) {
    const res = await request.post('/api/notes', {headers: H, data: n});
    expect(res.ok()).toBeTruthy();
    out.push(await res.json());
  }
  return out.map((n) => n.note || n);
}

export async function open(page, hash = '') {
  await page.goto('/' + hash);
  await page.waitForSelector('.note, .empty');
}

/** The visible "new note" button: in the list header on computers, the floating button on phones. */
export const newNoteButton = (page) => page.locator('.new, .fab-main').locator('visible=true').first();
export const newListButton = (page) => page.locator('.new-list, .fab-small').locator('visible=true').first();
export const editor = (page, name = /Edit note|New note/) => page.getByRole('region', {name});

export async function createText(page, title, body) {
  await newNoteButton(page).click();
  if (title) await page.getByLabel('Title').fill(title);
  await page.getByLabel('Note', {exact: true}).fill(body);
  await page.getByLabel('Note', {exact: true}).press('Escape');
  await expect(editor(page)).toHaveCount(0);
}

export const card = (page, text) => page.locator('.note[data-id]', {hasText: text});
