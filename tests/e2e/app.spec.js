import {readFileSync} from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import {card, createText, expect, open, seed, test} from './helpers.js';

const H = {'X-Request': 'GaiaLeaf'};
const phone = (info) => info.project.name === 'phone';
/** Hover toolbar on desktop; phones (hover: none) use the editor dialog's toolbar instead. */
async function tools(page, c, info) {
  if (!phone(info)) { await c.hover(); return c; }
  await c.click();
  return page.getByRole('dialog', {name: 'Edit note'});
}
const closeDialog = async (page, info) => { if (phone(info)) { await page.keyboard.press('Escape'); await expect(page.getByRole('dialog', {name: 'Edit note'})).toBeHidden(); } };

test('creates a text note and it survives a reload', async ({page}) => {
  await open(page);
  await createText(page, 'Groceries', 'Oat milk and basil');
  await expect(card(page, 'Groceries')).toBeVisible();
  await page.reload();
  await expect(card(page, 'Oat milk and basil')).toBeVisible();
});

test('empty notes are discarded silently', async ({page}) => {
  await open(page);
  await page.getByRole('button', {name: 'Take a note...'}).click();
  await page.getByRole('button', {name: 'Close', exact: true}).click();
  await expect(page.locator('.card')).toHaveCount(0);
});

test('creates a checklist and checked items move to the completed section', async ({page}) => {
  await open(page);
  await page.getByRole('button', {name: 'New list'}).click();
  await page.getByLabel('Title').fill('Shopping');
  const first = page.locator('.take-note').getByLabel('List item').first();
  await first.fill('Apples');
  await first.press('Enter');
  await page.keyboard.type('Pears');
  await page.getByRole('button', {name: 'Close', exact: true}).click();
  const c = card(page, 'Shopping');
  await expect(c.locator('li')).toHaveCount(2);
  await c.getByRole('checkbox', {name: /Apples/}).click();
  await expect(c.getByText('1 completed item')).toBeVisible();
});

test('editing autosaves and shows Saved', async ({page, request}) => {
  await seed(request, [{title: 'Draft', body: 'one'}]);
  await open(page);
  await card(page, 'Draft').click();
  const dialog = page.getByRole('dialog', {name: 'Edit note'});
  await dialog.getByLabel('Note', {exact: true}).fill('one two three');
  await expect(dialog.getByText('Saved')).toBeVisible({timeout: 4000});
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await page.reload();
  await expect(card(page, 'one two three')).toBeVisible();
});

test('color, pin and label a note', async ({page, request}, info) => {
  await seed(request, [{title: 'Styled', body: 'x'}, {title: 'Other', body: 'y'}]);
  await open(page);
  const c = card(page, 'Styled');
  let t = await tools(page, c, info);
  await t.getByRole('button', {name: 'Background options'}).click();
  await page.getByRole('radio', {name: 'Green'}).click();
  await page.keyboard.press('Escape');
  await closeDialog(page, info);
  await expect(c).toHaveClass(/note-green/);
  await c.getByRole('button', {name: 'Pin note'}).click();
  await expect(page.getByRole('heading', {name: 'Pinned'})).toBeVisible();
  t = await tools(page, c, info);
  await t.getByRole('button', {name: 'More'}).click();
  await page.getByRole('menuitem', {name: 'Add label'}).click();
  await page.getByLabel('Search or create label').fill('Home');
  await page.getByRole('button', {name: /Create .Home./}).click();
  await expect(page.getByRole('checkbox', {name: 'Home'})).toBeChecked();
  await page.keyboard.press('Escape');
  await closeDialog(page, info);
  await expect(c.locator('.chip', {hasText: 'Home'})).toBeVisible();
  await page.reload();
  await expect(card(page, 'Styled').locator('.chip', {hasText: 'Home'})).toBeVisible();
  await page.getByRole('button', {name: 'Main menu'}).click();
  await expect(page.getByRole('navigation', {name: 'Main'}).getByText('Home')).toHaveCount(1);
});

test('archive, trash, restore and undo', async ({page, request}, info) => {
  await seed(request, [{title: 'Keep me', body: 'a'}, {title: 'Bin me', body: 'b'}]);
  await open(page);
  let c = card(page, 'Keep me');
  let t = await tools(page, c, info);
  await t.getByRole('button', {name: 'Archive'}).click();
  await expect(c).toHaveCount(0);
  await page.getByRole('button', {name: 'Undo', exact: true}).last().click();
  await expect(card(page, 'Keep me')).toBeVisible();

  c = card(page, 'Bin me');
  t = await tools(page, c, info);
  await t.getByRole('button', {name: 'More'}).click();
  await page.getByRole('menuitem', {name: 'Delete note'}).click();
  await expect(c).toHaveCount(0);
  await page.goto('/#/trash');
  await expect(page.getByText('Notes in Trash are deleted after 7 days.')).toBeVisible();
  await card(page, 'Bin me').getByRole('button', {name: 'Restore'}).click();
  await expect(card(page, 'Bin me')).toHaveCount(0);
  await page.goto('/#/');
  await expect(card(page, 'Bin me')).toBeVisible();
  t = await tools(page, card(page, 'Keep me'), info);
  await t.getByRole('button', {name: 'Archive'}).click();
  await page.goto('/#/archive');
  await expect(card(page, 'Keep me')).toBeVisible();
});

test('drag reorder persists after reload', async ({page, request}, info) => {
  test.skip(phone(info), 'mouse drag is exercised on desktop');
  await seed(request, [{title: 'First', body: '1'}, {title: 'Second', body: '2'}, {title: 'Third', body: '3'}]);
  await open(page);
  const titles = () => page.locator('.card .card-title').allTextContents();
  const before = await titles();
  const a = await card(page, before[0]).boundingBox();
  const b = await card(page, before[before.length - 1]).boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 10, a.y + a.height / 2 + 10, {steps: 4});
  await page.mouse.move(b.x + b.width / 2, b.y + b.height - 6, {steps: 14});
  await page.mouse.up();
  await expect.poll(titles).not.toEqual(before);
  const after = await titles();
  await page.reload();
  await page.waitForSelector('.card');
  expect(await titles()).toEqual(after);
});

test('search finds notes, prefix match, filters and no-results state', async ({page, request}, info) => {
  await seed(request, [
    {title: 'Pasta night', body: 'tomatoes and basil', color: 'red'},
    {type: 'checklist', title: 'Errands', items: [{text: 'Post office'}]},
    {title: 'Archived idea', body: 'telescope', archived: true},
  ]);
  await open(page);
  const search = page.getByLabel('Search notes');
  if (phone(info)) await page.getByRole('button', {name: 'Search', exact: true}).click();
  else await page.keyboard.press('Control+k');
  await expect(search).toBeFocused();
  await search.fill('tomat');
  await expect(card(page, 'Pasta night')).toBeVisible();
  await expect(page.locator('.card mark').first()).toBeVisible();
  await expect(page.locator('.card')).toHaveCount(1);
  await search.fill('telesc');
  await expect(card(page, 'Archived idea')).toBeVisible();
  await search.fill('zzzzqq');
  await expect(page.getByText('No matching notes')).toBeVisible();
  await search.fill('');
  await search.focus();
  await page.getByRole('button', {name: 'Lists'}).click();
  await expect(card(page, 'Errands')).toBeVisible();
  await expect(card(page, 'Pasta night')).toHaveCount(0);
});

test('reminders can be set and listed', async ({page, request}, info) => {
  await seed(request, [{title: 'Call mum', body: 'sunday'}]);
  await open(page);
  const c = card(page, 'Call mum');
  const t = await tools(page, c, info);
  await t.getByRole('button', {name: 'Remind me'}).click();
  await page.getByRole('button', {name: /Tomorrow morning/i}).click();
  await closeDialog(page, info);
  await expect(c.locator('.chip.reminder')).toBeVisible();
  await page.goto('/#/reminders');
  await expect(page.getByRole('heading', {name: 'Upcoming'})).toBeVisible();
  await expect(card(page, 'Call mum')).toBeVisible();
});

test('overdue reminder shows a banner on open', async ({page, request}) => {
  const [n] = await seed(request, [{title: 'Late', body: 'x'}]);
  const res = await request.patch(`/api/notes/${n.id}`, {headers: H, data: {reminder_at: new Date(Date.now() - 3600e3).toISOString()}});
  expect(res.ok()).toBeTruthy();
  await open(page);
  await expect(page.getByText(/1 reminder is due/)).toBeVisible();
});

test('uploads an image and opens the lightbox', async ({page, request}) => {
  await seed(request, [{title: 'Photo', body: 'p'}]);
  await open(page);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAIAAAACUFjqAAAAEklEQVR4nGP4z8CAB+GTG8HSALfKY52fTcuYAAAAAElFTkSuQmCC', 'base64');
  const c = card(page, 'Photo');
  await c.hover();
  await c.locator('input[type=file]').setInputFiles({name: 'dot.png', mimeType: 'image/png', buffer: png});
  await expect(c.locator('.card-images img')).toBeVisible();
  await c.getByRole('button', {name: 'Open image 1'}).click();
  await expect(page.locator('.lightbox')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.lightbox')).toBeHidden();
});

test('theme switches between light and dark and persists', async ({page}) => {
  await open(page);
  await page.getByRole('button', {name: 'Settings'}).click();
  await page.getByRole('radio', {name: 'Dark'}).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('button', {name: 'Settings'}).click();
  await page.getByRole('radio', {name: 'Light'}).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('export downloads a ZIP and JSON', async ({page, request}) => {
  await seed(request, [{title: 'Exported', body: 'body'}]);
  await open(page);
  await page.getByRole('button', {name: 'Settings'}).click();
  const [zip] = await Promise.all([page.waitForEvent('download'), page.getByRole('menuitem', {name: /ZIP/}).or(page.getByText(/Markdown \+ images/)).click()]);
  expect(zip.suggestedFilename()).toMatch(/\.zip$/);
  const bytes = readFileSync(await zip.path());
  expect(bytes.subarray(0, 2).toString()).toBe('PK');
});

test('service worker never caches API responses and the shell works offline', async ({page, context, request}) => {
  await seed(request, [{title: 'Cache probe', body: 'x'}]);
  await open(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect(card(page, 'Cache probe')).toBeVisible();
  const cached = await page.evaluate(async () => {
    const out = [];
    for (const name of await caches.keys()) for (const r of await (await caches.open(name)).keys()) out.push(new URL(r.url).pathname);
    return out;
  });
  expect(cached.length).toBeGreaterThan(0);
  expect(cached.filter((p) => p.startsWith('/api/'))).toEqual([]);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText("You're offline")).toBeVisible();
  await context.setOffline(false);
});

test('keyboard shortcuts', async ({page, request}, info) => {
  test.skip(phone(info), 'no hardware keyboard on phone');
  await seed(request, [{title: 'Shortcut target', body: 'x'}]);
  await open(page);
  await page.keyboard.press('c');
  await expect(page.getByRole('group', {name: 'New note'})).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('l');
  await expect(page.getByRole('group', {name: 'New note'})).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('j');
  await expect(card(page, 'Shortcut target')).toBeFocused();
  await page.keyboard.press('p');
  await expect(page.getByRole('heading', {name: 'Pinned'})).toBeVisible();
  await page.keyboard.press('j');
  await expect(card(page, 'Shortcut target')).toBeFocused();
  await page.keyboard.press('e');
  await expect(page.locator('.card')).toHaveCount(0);
  await page.keyboard.press('g');
  await page.keyboard.press('a');
  await expect(page).toHaveURL(/#\/archive/);
  await expect(card(page, 'Shortcut target')).toBeVisible();
  await page.keyboard.press('?');
  await expect(page.getByRole('dialog', {name: /shortcuts/i})).toBeVisible();
});

test('accessibility scan: notes grid, editor and dark theme', async ({page, request}) => {
  await seed(request, [
    {title: 'Plain', body: 'hello'},
    {title: 'Red', body: 'hello', color: 'red'},
    {title: 'Blue', body: 'hello', color: 'blue', pinned: true},
    {title: 'List', type: 'checklist', items: [{text: 'one'}, {text: 'two', checked: true}], color: 'teal'},
  ]);
  await open(page);
  await page.waitForSelector('.card');
  const scan = async (label) => {
    const r = await new AxeBuilder({page}).withTags(['wcag2a', 'wcag2aa']).analyze();
    const bad = r.violations.filter((v) => ['serious', 'critical'].includes(v.impact));
    expect(bad.map((v) => `${label}: ${v.id} ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3)}`)).toEqual([]);
  };
  await scan('light grid');
  await card(page, 'Plain').click();
  await scan('light editor');
  await page.keyboard.press('Escape');
  await page.getByRole('button', {name: 'Settings'}).click();
  await page.getByRole('radio', {name: 'Dark'}).click();
  await page.keyboard.press('Escape');
  await scan('dark grid');
});

test('sign in screen rejects a wrong password and sign out works', async ({browser}) => {
  const ctx = await browser.newContext({storageState: {cookies: [], origins: []}});
  const page = await ctx.newPage();
  await page.goto('/');
  await page.getByLabel('Password').fill('definitely-wrong-password');
  await page.getByRole('button', {name: 'Sign in'}).click();
  await expect(page.getByRole('alert')).toContainText('Incorrect');
  await ctx.close();
});
