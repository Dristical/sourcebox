import { test as base, chromium, type BrowserContext, type Page } from '@playwright/test';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Library } from '../src/core/schema';

const PAGES: Record<string, string> = {
  '/article': `<title>Tab title | The Daily</title><meta property="og:title" content="Rivers are changing"><meta property="og:site_name" content="The Daily"><meta property="og:description" content="A look at rivers.">
    <script type="application/ld+json">{"@type":"NewsArticle","headline":"x","author":{"@type":"Person","name":"Dana Price"},"datePublished":"2024-03-05T08:00:00Z"}</script><h1>Rivers are changing</h1><p id="quote">Water moves faster every spring.</p>`,
  '/bare': '<title>Bare page</title><p>Nothing here.</p>',
};

export interface Extension {
  context: BrowserContext;
  library: () => Promise<Page>;
  site: (path: string) => Promise<Page>;
  /** Opens the real popup page as if its icon was clicked on `page`. */
  popupOn: (page: Page) => Promise<Page>;
  seed: (library: Library) => Promise<void>;
  restart: () => Promise<void>;
  worker: () => ReturnType<BrowserContext['serviceWorkers']>[number];
}

/** Clicking the toolbar grants access to one tab. A test cannot click it, so a copy of the manifest gets access to the test site. */
export const test = base.extend<{ ext: Extension }>({
  // eslint-disable-next-line no-empty-pattern
  ext: async ({}, use) => {
    const temp = await mkdtemp(join(tmpdir(), 'sourcebox-'));
    const dist = join(temp, 'extension');
    await cp('dist', dist, { recursive: true });
    const manifest = JSON.parse(await readFile(`${dist}/manifest.json`, 'utf8')) as Record<string, unknown>;
    await writeFile(`${dist}/manifest.json`, JSON.stringify({ ...manifest, host_permissions: ['http://*.test/*'] }));
    const server = createServer((req, res) => res.setHeader('content-type', 'text/html').end(PAGES[new URL(req.url!, 'http://x').pathname] ?? ''));
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    const port = (server.address() as AddressInfo).port;
    let context!: BrowserContext;
    let id = '';
    const launch = async () => {
      context = await chromium.launchPersistentContext(join(temp, 'profile'), {
        channel: 'chromium', viewport: { width: 1360, height: 900 }, args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`, '--host-resolver-rules=MAP *.test 127.0.0.1'],
      });
      id = new URL((context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'))).url()).host;
    };
    await launch();
    const open = async (path: string, setup?: (p: Page) => Promise<unknown>) => {
      const page = await context.newPage();
      await setup?.(page);
      await page.goto(path);
      return page;
    };
    await use({
      get context() { return context; },
      library: () => open(`chrome-extension://${id}/library.html`),
      site: (path) => open(`http://daily.test:${port}${path}`),
      popupOn: (target) => open(`chrome-extension://${id}/popup.html`, async (p) => {
        await p.setViewportSize({ width: 348, height: 600 });
        await p.addInitScript((url) => {
          const query = chrome.tabs.query.bind(chrome.tabs);
          Object.assign(chrome.tabs, { query: async () => (await query({})).filter((t) => t.url === url) });
        }, target.url());
      }),
      seed: async (library) => {
        const page = await open(`chrome-extension://${id}/library.html`);
        await page.getByRole('button', { name: 'Backup and appearance' }).click();
        await page.getByLabel('Backup file').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ app: 'sourcebox', version: 1, exportedAt: '', data: library })) });
        await page.getByText('Done.').waitFor();
        await page.close();
      },
      restart: async () => { await context.close(); await launch(); },
      worker: () => context.serviceWorkers()[0]!,
    });
    await context.close();
    server.close();
    await rm(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  },
});
export { expect } from '@playwright/test';
