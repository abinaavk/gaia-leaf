import {readFileSync} from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import {card, createText, editor, expect, newListButton, newNoteButton, open, seed, test} from './helpers.js';

const H = {'X-Request': 'GaiaLeaf'};
const phone = (info) => info.project.name === 'phone';
/** Close the open note with Esc from inside the editor (it saves on the way out). */
const closeEditor = async (page) => {
  await editor(page).getByLabel('Title').focus();
  await page.keyboard.press('Escape');
  await expect(editor(page)).toHaveCount(0);
};

test('creates a text note and it survives a reload', async ({page}) => {
  await open(page);
  await createText(page, 'Groceries', 'Oat milk and basil');
  await expect(card(page, 'Groceries')).toBeVisible();
  await page.reload();
  await expect(card(page, 'Oat milk and basil')).toBeVisible();
});

test('a new note is saved while typing, before it is closed', async ({page}) => {
  await open(page);
  await newNoteButton(page).click();
  await page.getByLabel('Note', {exact: true}).fill('Written and never closed');
  await expect(editor(page).getByRole('status')).toHaveText('Saved', {timeout: 4000});
  await expect(card(page, 'Written and never closed')).toHaveCount(1);
  await page.reload();
  await expect(card(page, 'Written and never closed')).toBeVisible();
});

test('empty notes are discarded silently', async ({page}) => {
  await open(page);
  await newNoteButton(page).click();
  await expect(editor(page, 'New note')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(editor(page)).toHaveCount(0);
  await expect(page.locator('.note[data-id]')).toHaveCount(0);
});

test('creates a checklist and ticks an item from the list', async ({page}) => {
  await open(page);
  await newListButton(page).click();
  await page.getByLabel('Title').fill('Shopping');
  const first = editor(page).getByLabel('List item').first();
  await first.fill('Apples');
  await first.press('Enter');
  await page.keyboard.type('Pears');
  await closeEditor(page);
  const c = card(page, 'Shopping');
  await expect(c.locator('.mini-list li')).toHaveCount(2);
  await c.getByRole('checkbox', {name: /Apples/}).click();
  await expect(c.getByText('1 of 2 done')).toBeVisible();
  await page.reload();
  await expect(card(page, 'Shopping').getByText('1 of 2 done')).toBeVisible();
});

test('editing autosaves and shows Saved', async ({page, request}) => {
  await seed(request, [{title: 'Draft', body: 'one'}]);
  await open(page);
  await card(page, 'Draft').click();
  await editor(page).getByLabel('Note', {exact: true}).fill('one two three');
  await expect(editor(page).getByRole('status')).toHaveText('Saved', {timeout: 4000});
  await closeEditor(page);
  await page.reload();
  await expect(card(page, 'one two three')).toBeVisible();
});

test('color, pin and label a note', async ({page, request}) => {
  await seed(request, [{title: 'Styled', body: 'x'}, {title: 'Other', body: 'y'}]);
  await open(page);
  await card(page, 'Styled').click();
  const ed = editor(page);
  await ed.getByRole('button', {name: 'Note color'}).click();
  await page.getByRole('radio', {name: 'Green'}).click();
  await expect(ed).toHaveClass(/note-green/);
  await ed.getByRole('button', {name: 'Pin note'}).click();
  await ed.getByRole('button', {name: 'Labels'}).click();
  await page.getByLabel('Search or create label').fill('Home');
  await page.getByRole('button', {name: /Create .Home./}).click();
  await expect(page.getByRole('checkbox', {name: 'Home'})).toBeChecked();
  await page.keyboard.press('Escape');
  await expect(ed.locator('.tag', {hasText: 'Home'})).toBeVisible();
  await closeEditor(page);
  const c = card(page, 'Styled');
  await expect(c).toHaveClass(/note-green/);
  await expect(page.getByRole('heading', {name: /Pinned/})).toBeVisible();
  await expect(c.locator('.pill', {hasText: 'Home'})).toBeVisible();
  await page.reload();
  await expect(card(page, 'Styled').locator('.pill', {hasText: 'Home'})).toBeVisible();
  await page.getByRole('group', {name: 'Labels'}).getByRole('link', {name: 'Home'}).click();
  await expect(page).toHaveURL(/#\/label\//);
  await expect(card(page, 'Styled')).toBeVisible();
  await expect(card(page, 'Other')).toHaveCount(0);
});

test('archive, trash, restore and undo', async ({page, request}) => {
  await seed(request, [{title: 'Keep me', body: 'a'}, {title: 'Bin me', body: 'b'}]);
  await open(page);
  await card(page, 'Keep me').click();
  await editor(page).getByRole('button', {name: 'Archive'}).click();
  await expect(card(page, 'Keep me')).toHaveCount(0);
  await page.getByRole('button', {name: 'Undo', exact: true}).last().click();
  await expect(card(page, 'Keep me')).toBeVisible();

  await card(page, 'Bin me').click();
  await editor(page).getByRole('button', {name: 'Delete note'}).click();
  await expect(card(page, 'Bin me')).toHaveCount(0);
  await page.getByRole('link', {name: 'Trash'}).click();
  await expect(page.getByText('Notes in Trash are deleted after 7 days.')).toBeVisible();
  await card(page, 'Bin me').getByRole('button', {name: 'Restore'}).click();
  await expect(card(page, 'Bin me')).toHaveCount(0);
  await page.getByRole('link', {name: 'Notes', exact: true}).click();
  await expect(card(page, 'Bin me')).toBeVisible();
  await card(page, 'Keep me').click();
  await editor(page).getByRole('button', {name: 'Archive'}).click();
  await page.getByRole('link', {name: 'Archive'}).click();
  await expect(card(page, 'Keep me')).toBeVisible();
});

test('drag reorder persists after reload', async ({page, request}, info) => {
  test.skip(phone(info), 'mouse drag is exercised on desktop');
  await seed(request, [{title: 'First', body: '1'}, {title: 'Second', body: '2'}, {title: 'Third', body: '3'}]);
  await open(page);
  const titles = () => page.locator('.note[data-id] h3').allTextContents();
  const before = await titles();
  const a = await card(page, before[0]).boundingBox();
  const b = await card(page, before[before.length - 1]).boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 4, a.y + a.height / 2 + 10, {steps: 4});
  await page.mouse.move(b.x + b.width / 2, b.y + b.height - 6, {steps: 14});
  await page.mouse.up();
  await expect.poll(titles).not.toEqual(before);
  const after = await titles();
  await page.reload();
  await page.waitForSelector('.note[data-id]');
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
  if (phone(info)) await search.click();
  else await page.keyboard.press('Control+k');
  await expect(search).toBeFocused();
  await search.fill('tomat');
  await expect(card(page, 'Pasta night')).toBeVisible();
  await expect(page.locator('.note mark').first()).toBeVisible();
  await expect(page.locator('.note[data-id]')).toHaveCount(1);
  await search.fill('telesc');
  await expect(card(page, 'Archived idea')).toBeVisible();
  await search.fill('zzzzqq');
  await expect(page.getByText('No matching notes')).toBeVisible();
  await search.fill('');
  await page.getByRole('button', {name: 'Filters'}).click();
  await page.getByRole('button', {name: 'Lists'}).click();
  await page.keyboard.press('Escape');
  await expect(card(page, 'Errands')).toBeVisible();
  await expect(card(page, 'Pasta night')).toHaveCount(0);
  await page.getByRole('button', {name: 'Remove filter Lists'}).click();
  await expect(card(page, 'Pasta night')).toBeVisible();
});

test('reminders can be set and listed', async ({page, request}) => {
  await seed(request, [{title: 'Call mum', body: 'sunday'}]);
  await open(page);
  await card(page, 'Call mum').click();
  await editor(page).getByRole('button', {name: 'Remind me'}).click();
  await page.getByRole('button', {name: /Tomorrow morning/i}).click();
  await expect(editor(page).getByRole('button', {name: /^Reminder Tomorrow/})).toBeVisible();
  await closeEditor(page);
  await expect(card(page, 'Call mum').locator('.pill.reminder')).toBeVisible();
  await page.getByRole('link', {name: 'Reminders'}).click();
  await expect(page.getByRole('heading', {name: /Upcoming/})).toBeVisible();
  await expect(card(page, 'Call mum')).toBeVisible();
});

test('overdue reminder shows a banner and a badge on open', async ({page, request}) => {
  const [n] = await seed(request, [{title: 'Late', body: 'x'}]);
  const res = await request.patch(`/api/notes/${n.id}`, {headers: H, data: {reminder_at: new Date(Date.now() - 3600e3).toISOString()}});
  expect(res.ok()).toBeTruthy();
  await open(page);
  await expect(page.getByText(/1 reminder is due/)).toBeVisible();
  await expect(page.getByLabel('1 due')).toBeVisible();
  await page.getByRole('button', {name: '(done)'}).click();
  await expect(page.getByText(/1 reminder is due/)).toHaveCount(0);
});

test('uploads an image and opens the lightbox', async ({page, request}) => {
  await seed(request, [{title: 'Photo', body: 'p'}]);
  await open(page);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAIAAAACUFjqAAAAEklEQVR4nGP4z8CAB+GTG8HSALfKY52fTcuYAAAAAElFTkSuQmCC', 'base64');
  await card(page, 'Photo').click();
  await editor(page).locator('input[type=file]').setInputFiles({name: 'dot.png', mimeType: 'image/png', buffer: png});
  await expect(editor(page).locator('.images img')).toBeVisible();
  await editor(page).getByRole('button', {name: 'Open image 1'}).click();
  await expect(page.locator('.lightbox')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.lightbox')).toBeHidden();
  await closeEditor(page);
  await expect(card(page, 'Photo').locator('.thumb img')).toBeVisible();
});

test('a photo can start a new note', async ({page}) => {
  await open(page);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAIAAAACUFjqAAAAEklEQVR4nGP4z8CAB+GTG8HSALfKY52fTcuYAAAAAElFTkSuQmCC', 'base64');
  await newNoteButton(page).click();
  await page.getByLabel('Title').fill('Receipt');
  await editor(page).locator('input[type=file]').setInputFiles({name: 'dot.png', mimeType: 'image/png', buffer: png});
  await expect(editor(page).getByRole('status')).toHaveText('Saved', {timeout: 5000});
  await closeEditor(page);
  await expect(card(page, 'Receipt').locator('.thumb img')).toBeVisible();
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

test('order by last edited and compact list are remembered', async ({page, request}) => {
  await seed(request, [{title: 'Older', body: '1'}, {title: 'Newer', body: '2'}]);
  await open(page);
  const titles = () => page.locator('.note[data-id] h3').allTextContents();
  await expect.poll(titles).toEqual(['Newer', 'Older']);
  await card(page, 'Older').click();
  await editor(page).getByLabel('Note', {exact: true}).fill('1 edited');
  await expect(editor(page).getByRole('status')).toHaveText('Saved', {timeout: 4000});
  await closeEditor(page);
  await page.getByRole('button', {name: 'Settings'}).click();
  await page.getByRole('radio', {name: 'Last edited'}).click();
  await page.getByRole('radio', {name: 'Compact'}).click();
  await page.keyboard.press('Escape');
  await expect.poll(titles).toEqual(['Older', 'Newer']);
  await page.reload();
  await expect.poll(titles).toEqual(['Older', 'Newer']);
  await expect(page.locator('.app')).toHaveAttribute('data-density', 'compact');
});

test('export downloads a ZIP', async ({page, request}) => {
  await seed(request, [{title: 'Exported', body: 'body'}]);
  await open(page);
  await page.getByRole('button', {name: 'Settings'}).click();
  const [zip] = await Promise.all([page.waitForEvent('download'), page.getByText(/Markdown \+ images/).click()]);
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
  expect(cached.some((p) => p.startsWith('/fonts/'))).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText("You're offline").first()).toBeVisible();
  await expect(card(page, 'Cache probe')).toBeVisible();
  await context.setOffline(false);
});

test('a note written offline is kept and syncs on reconnect', async ({page, context}) => {
  await open(page);
  await context.setOffline(true);
  await newNoteButton(page).click();
  await page.getByLabel('Note', {exact: true}).fill('Written on the train');
  await expect(editor(page).getByRole('status')).toHaveText(/back online/, {timeout: 4000});
  await page.keyboard.press('Escape');
  await expect(card(page, 'Written on the train')).toHaveClass(/local/);
  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(card(page, 'Written on the train')).not.toHaveClass(/local/, {timeout: 8000});
  await page.reload();
  await expect(card(page, 'Written on the train')).toBeVisible();
});

test('phone: Back closes the open note and keeps the app', async ({page, request}, info) => {
  test.skip(!phone(info), 'phones only');
  await seed(request, [{title: 'Back test', body: 'x'}]);
  await open(page);
  await card(page, 'Back test').click();
  await expect(editor(page)).toBeVisible();
  await expect(page.locator('.list')).toHaveAttribute('inert', '');
  await page.goBack();
  await expect(editor(page)).toHaveCount(0);
  await expect(card(page, 'Back test')).toBeVisible();
});

test('keyboard shortcuts', async ({page, request}, info) => {
  test.skip(phone(info), 'no hardware keyboard on phone');
  await seed(request, [{title: 'Shortcut target', body: 'x'}]);
  await open(page);
  await page.keyboard.press('c');
  await expect(editor(page, 'New note')).toBeVisible();
  await expect(page.getByLabel('Note', {exact: true})).toBeFocused();
  await page.keyboard.press('Escape');
  await page.keyboard.press('l');
  await expect(editor(page, 'New note').getByLabel('List item')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(editor(page)).toHaveCount(0);
  await page.keyboard.press('j');
  await expect(card(page, 'Shortcut target')).toBeFocused();
  await expect(editor(page, 'Edit note').getByLabel('Title')).toHaveValue('Shortcut target');
  await page.keyboard.press('p');
  await expect(page.getByRole('heading', {name: /Pinned/})).toBeVisible();
  await page.keyboard.press('e');
  await expect(page.locator('.note[data-id]')).toHaveCount(0);
  await page.keyboard.press('g');
  await page.keyboard.press('a');
  await expect(page).toHaveURL(/#\/archive/);
  await expect(card(page, 'Shortcut target')).toBeVisible();
  // "c" from another view goes back to Notes and opens a new note there.
  await page.locator('body').click({position: {x: 5, y: 700}});
  await page.keyboard.press('c');
  await expect(page).toHaveURL(/#\/$/);
  await expect(editor(page, 'New note')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('?');
  await expect(page.getByRole('dialog', {name: /shortcuts/i})).toBeVisible();
});

test('accessibility scan: list, editor and dark theme', async ({page, request}) => {
  await seed(request, [
    {title: 'Plain', body: 'hello'},
    {title: 'Red', body: 'hello', color: 'red'},
    {title: 'Blue', body: 'hello', color: 'blue', pinned: true},
    {title: 'List', type: 'checklist', items: [{text: 'one'}, {text: 'two', checked: true}], color: 'teal'},
  ]);
  await open(page);
  const scan = async (label) => {
    const r = await new AxeBuilder({page}).withTags(['wcag2a', 'wcag2aa']).analyze();
    const bad = r.violations.filter((v) => ['serious', 'critical'].includes(v.impact));
    expect(bad.map((v) => `${label}: ${v.id} ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3)}`)).toEqual([]);
  };
  await scan('light list');
  await card(page, 'Red').click();
  await scan('light editor');
  await closeEditor(page);
  await page.getByRole('button', {name: 'Settings'}).click();
  await page.getByRole('radio', {name: 'Dark'}).click();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400); // let the colour transition finish
  await scan('dark list');
  await card(page, 'List').click();
  await scan('dark editor');
});

test('sign in screen rejects a wrong password', async ({browser}) => {
  const ctx = await browser.newContext({storageState: {cookies: [], origins: []}});
  const page = await ctx.newPage();
  await page.goto('/');
  await page.getByLabel('Password').fill('definitely-wrong-password');
  await page.getByRole('button', {name: 'Sign in'}).click();
  await expect(page.getByRole('alert')).toContainText('Incorrect');
  await ctx.close();
});
