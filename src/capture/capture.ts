import { readPage, type RawPage } from '../core/metadata';
import { savePage, type SaveResult } from '../data/db';
import { UserError } from '../core/schema';

/** Runs inside the web page, so it can use nothing from this file. It only collects text. */
function collect(): Omit<RawPage, 'url' | 'title'> {
  const metas: [string, string][] = [];
  for (const m of document.querySelectorAll('meta[content]')) {
    const name = m.getAttribute('name') ?? m.getAttribute('property') ?? m.getAttribute('itemprop');
    if (name && metas.length < 1000) metas.push([name.toLowerCase(), (m.getAttribute('content') ?? '').slice(0, 5000)]);
  }
  return {
    canonical: document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href ?? '',
    metas,
    jsonLd: [...document.querySelectorAll('script[type="application/ld+json"]')].slice(0, 20).map((s) => (s.textContent ?? '').slice(0, 200_000)),
    selection: (getSelection()?.toString() ?? '').slice(0, 20_000),
  };
}

/** Works only on the tab the person just used SourceBox on (`activeTab`). */
export async function captureTab(tab: chrome.tabs.Tab | undefined, selected = ''): Promise<SaveResult> {
  if (tab?.id === undefined || !tab.url || !/^https?:/.test(tab.url)) throw new UserError('This page belongs to the browser, so it cannot be saved. Open a normal web page and try again.');
  let page: Omit<RawPage, 'url' | 'title'> = { canonical: '', metas: [], jsonLd: [], selection: '' };
  try {
    const [result] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: collect });
    if (result?.result) page = result.result;
  } catch {
    // PDFs and protected pages cannot be read. The address and tab title are still worth saving.
  }
  return savePage(readPage({ ...page, url: tab.url, title: tab.title ?? '' }), selected || page.selection);
}
