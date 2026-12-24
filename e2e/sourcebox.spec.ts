import { AxeBuilder } from '@axe-core/playwright';
import { readFile } from 'node:fs/promises';
import { expect, test } from './fixtures';
import { sample } from './sample';

test('one click saves a page with its details and the selected text', async ({ ext }) => {
  const article = await ext.site('/article?utm_source=mail');
  await article.locator('#quote').selectText();
  let popup = await ext.popupOn(article);
  await expect(popup.getByRole('status')).toHaveText('Highlight saved');
  await expect(popup.getByLabel('Title')).toHaveValue('Rivers are changing');
  await popup.getByLabel('Notes').fill('For the intro');
  await popup.getByLabel('Tags').fill('Rivers, water');
  await popup.getByLabel('Collection').selectOption({ label: 'New collection…' });
  await popup.getByLabel('New collection name').fill('Essay');
  await popup.keyboard.press('Enter');
  await expect(popup.getByLabel('Collection')).toHaveValue(/.+/);
  await popup.close();

  popup = await ext.popupOn(article);
  await expect(popup.getByLabel('Notes')).toHaveValue('For the intro');
  await popup.close();

  await ext.restart();
  const library = await ext.library();
  await expect(library.locator('.card')).toHaveCount(1);
  await library.getByRole('button', { name: /^Essay/ }).click();
  await library.locator('.card').click();
  await expect(library.getByTestId('reference')).toHaveText(/^Price, D\. \(2024, March 5\)\. Rivers are changing\. The Daily\. http:\/\/daily\.test:\d+\/article$/);
  await expect(library.getByText('Water moves faster every spring.')).toBeVisible();
  await expect(library.getByText('Not found on the page')).toHaveCount(0);
});

test('missing details are named, and filling them in completes the citation', async ({ ext }) => {
  const popup = await ext.popupOn(await ext.site('/bare'));
  await expect(popup.getByText('this still needs: author, publication date, website name')).toBeVisible();
  const page = await ext.library();
  await page.locator('.card').click();
  await expect(page.getByRole('note')).toContainText('Not found on the page: author, publication date, website name');
  await page.getByLabel('Published').fill('someday');
  await expect(page.getByText('Use a date like 2024-03-05')).toBeVisible();
  await page.getByLabel('Published').fill('2023-02');
  await page.getByLabel(/^Authors/).fill('Lovelace, Ada\nData Desk');
  await page.getByLabel('Website or publication').fill('Bare Site');
  await expect(page.getByTestId('reference')).toHaveText(/^Lovelace, A\., & Data Desk\. \(2023, February\)\. Bare page\. Bare Site\./);
  await expect(page.getByRole('note')).toHaveCount(0);
  await page.getByLabel('Citation style').selectOption('mla');
  await expect(page.getByTestId('reference')).toHaveText(/^Lovelace, Ada, and Data Desk\. “Bare page\.” Bare Site, Feb\. 2023/);
});

test('browser pages are refused with an explanation', async ({ ext }) => {
  const page = await ext.context.newPage();
  await page.goto('chrome://version');
  const popup = await ext.popupOn(page);
  await expect(popup.getByRole('heading', { name: 'Not saved' })).toBeVisible();
  await expect(popup.getByText('belongs to the browser')).toBeVisible();
});

test('typing is not lost when the popup closes at once', async ({ ext }) => {
  const popup = await ext.popupOn(await ext.site('/article'));
  await popup.getByLabel('Notes').fill('Quick thought');
  await popup.goto('about:blank');
  const library = await ext.library();
  await library.locator('.card').click();
  await expect(library.getByRole('textbox', { name: 'Notes' })).toHaveValue('Quick thought');
});

test('search, projects, duplicates, delete and undo', async ({ ext }) => {
  await ext.seed(sample);
  const page = await ext.library();
  await expect(page.locator('.card')).toHaveCount(6);
  await page.getByLabel('Search').fill('eleven days');
  await expect(page.locator('.card')).toHaveCount(1);
  await page.getByLabel('Search').fill('');
  await page.getByRole('button', { name: 'Geography coursework', exact: true }).click();
  await expect(page.locator('.card')).toHaveCount(4);

  await page.getByRole('button', { name: /^Possible duplicates/ }).click();
  await page.getByRole('button', { name: 'Merge 2' }).click();
  await expect(page.getByText('No duplicates found.')).toBeVisible();

  await page.getByRole('button', { name: /^All sources/ }).click();
  await expect(page.locator('.card')).toHaveCount(5);
  await page.locator('.card', { hasText: 'Spring floods' }).click();
  await page.getByRole('button', { name: 'Delete source' }).click();
  await expect(page.locator('.card')).toHaveCount(4);
  await page.getByRole('button', { name: 'Undo' }).click();
  await page.locator('.card', { hasText: 'Spring floods' }).click();
  await expect(page.getByText('eleven days earlier')).toBeVisible();

  page.on('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: 'Delete City planning' }).click();
  await page.getByRole('button', { name: /^Inbox/ }).click();
  await expect(page.locator('.card', { hasText: 'Streets for Water' })).toBeVisible();
});

test('exports, clipboard and backups', async ({ ext }) => {
  await ext.seed(sample);
  await ext.context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const page = await ext.library();
  await page.getByRole('button', { name: /^River flooding/ }).click();
  const save = async (name: string) => {
    if (!(await page.locator('.menu').getAttribute('open').then((x) => x !== null))) await page.getByText('Export', { exact: true }).click();
    const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name }).click()]);
    return { name: file.suggestedFilename(), text: await readFile(await file.path(), 'utf8') };
  };
  const bib = await save('BibTeX');
  expect(bib.name).toBe('river-flooding.bib');
  expect(bib.text.match(/^@/gm)).toHaveLength(3);
  expect((await save('RIS')).text.match(/^TY {2}- /gm)).toHaveLength(3);
  expect((await save('Markdown')).text).toContain('> In all three valleys');
  await page.getByRole('button', { name: 'Copy APA bibliography' }).click();
  await expect(page.getByText('Bibliography copied')).toBeVisible();
  const clip = await page.evaluate(async () => { const [i] = await navigator.clipboard.read(); return { types: i!.types, text: await navigator.clipboard.readText() }; });
  expect(clip.types).toContain('text/html');
  expect(clip.text).toMatch(/^How flood maps are made\. \(n\.d\.\)[\s\S]*\r?\n\r?\nMarsh, E\. R\., & Okafor, D\./);

  await page.getByRole('button', { name: 'Backup and appearance' }).click();
  await page.getByLabel('Backup file').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('nope') });
  await expect(page.getByRole('alert')).toContainText('not a SourceBox backup');
  const [backup] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save a backup' }).click()]);
  const parsed = JSON.parse(await readFile(await backup.path(), 'utf8')) as { data: typeof sample };
  expect(parsed.data.sources).toHaveLength(6);
  expect(parsed.data.highlights).toHaveLength(2);
});

test('the keyboard shortcut and right-click menu save without the popup', async ({ ext }) => {
  const article = await ext.site('/article');
  await article.bringToFront();
  const badge = await ext.worker().evaluate(async (url) => {
    const [tab] = (await chrome.tabs.query({})).filter((t) => t.url === url);
    // Fires the same event Chrome sends when the shortcut is pressed or the menu is used.
    const fire = (event: unknown, ...args: unknown[]) => (event as { dispatch: (...a: unknown[]) => void }).dispatch(...args);
    fire(chrome.commands.onCommand, 'save-page', tab);
    fire(chrome.contextMenus.onClicked, { menuItemId: 'selection', selectionText: 'Picked text' }, tab);
    await new Promise((r) => setTimeout(r, 1200));
    return chrome.action.getBadgeText({ tabId: tab!.id! });
  }, article.url());
  expect(badge).toBe('✓');
  const page = await ext.library();
  await expect(page.locator('.card')).toHaveCount(1);
  await page.locator('.card').click();
  await expect(page.getByText('Picked text')).toBeVisible();
});

for (const theme of ['light', 'dark'] as const) {
  test(`accessible and usable at every width in ${theme}`, async ({ ext }) => {
    await ext.seed(sample);
    const page = await ext.library();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.evaluate((t) => localStorage.setItem('theme', t), theme);
    await page.reload();
    await page.locator('.card').first().focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('reference')).toBeVisible();
    const scan = async (where: string) => {
      const { violations } = await new AxeBuilder({ page }).analyze();
      expect(violations.map((v) => `${where}: ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), where).toBeLessThanOrEqual(0);
    };
    await scan('wide');
    if (process.env.SCREENSHOTS) await page.screenshot({ path: `docs/screenshots/library-${theme}.png` });
    await page.setViewportSize({ width: 820, height: 900 });
    await scan('tablet');
    await page.setViewportSize({ width: 360, height: 740 });
    await scan('phone');
    await page.getByRole('button', { name: 'Back' }).click();
    await expect(page.locator('.card').first()).toBeVisible();
    await scan('phone list');
    if (process.env.SCREENSHOTS) {
      const article = await ext.site('/article');
      await article.locator('#quote').selectText();
      const popup = await ext.popupOn(article);
      await popup.getByLabel('Notes').fill('Good opening line');
      await popup.waitForTimeout(700);
      await popup.screenshot({ path: `docs/screenshots/popup-${theme}.png` });
    }
    expect(errors).toEqual([]);
  });
}
