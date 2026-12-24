import { captureTab } from '../capture/capture';
import { UserError } from '../core/schema';
import { listenForEdits } from '../data/edits';

listenForEdits();

/** Saving without opening the popup: the right-click menu and the keyboard shortcut. */
async function saveFrom(tab: chrome.tabs.Tab | undefined, selection = ''): Promise<void> {
  if (tab?.id === undefined) return;
  const tabId = tab.id;
  let text = '✓';
  let title: string;
  try {
    const { existed, highlight } = await captureTab(tab, selection);
    title = highlight ? 'Highlight saved' : existed ? 'Already in SourceBox' : 'Saved to SourceBox';
  } catch (e) {
    text = '!';
    title = e instanceof UserError ? e.message : 'This page could not be saved';
    if (!(e instanceof UserError)) console.error('SourceBox:', e);
  }
  // The badge belongs to this tab and disappears when it moves to another page.
  await Promise.allSettled([
    chrome.action.setBadgeBackgroundColor({ tabId, color: text === '✓' ? '#2f47c7' : '#a32a22' }),
    chrome.action.setBadgeTextColor({ tabId, color: '#ffffff' }),
    chrome.action.setBadgeText({ tabId, text }),
    chrome.action.setTitle({ tabId, title }),
  ]);
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: 'page', title: 'Save page to SourceBox', contexts: ['page'] });
    chrome.contextMenus.create({ id: 'selection', title: 'Save highlight to SourceBox', contexts: ['selection'] });
  });
});
chrome.contextMenus.onClicked.addListener((info, tab) => void saveFrom(tab, info.selectionText ?? ''));
chrome.commands.onCommand.addListener((command, tab) => {
  if (command === 'save-page') void saveFrom(tab);
});
