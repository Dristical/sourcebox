# SourceBox

A Chrome extension for research. Click once to save a page with its author, date and publisher. Keep quotes and notes, sort sources into projects, and copy citations in APA, MLA or Chicago style.

**It never makes things up.** If a page does not say who wrote it or when, SourceBox tells you what is missing instead of filling the gap.

![The SourceBox library: collections, a list of sources, and a source with highlights and a citation](docs/screenshots/library-light.png)

<img src="docs/screenshots/popup-light.png" width="300" alt="SourceBox popup after saving a highlight, light theme"> <img src="docs/screenshots/popup-dark.png" width="300" alt="SourceBox popup, dark theme">

Screenshots use invented sources.

## Features

- **Save in one click**, with the toolbar icon, the right-click menu or <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd>. Selected text becomes a highlight.
- **Details filled in from the page**: title, authors, date, site, journal, volume, pages and DOI, when the page provides them. You can correct everything.
- **Citations** in APA 7, MLA 9 and Chicago 17 (bibliography), plus in-text versions, for web pages, articles, journals, books, reports and videos.
- **Organise** with projects, collections, tags and stars. Search covers titles, notes, tags and highlights.
- **Duplicates**: saving the same page twice finds the first copy. Likely duplicates are listed for you to merge, and merging keeps every note.
- **Export** a formatted bibliography, Markdown notes, BibTeX or RIS (Zotero, EndNote).
- **Backups** that only ever add. Restoring one never deletes your work.

## Install

SourceBox is not in the Chrome Web Store yet.

1. Install [Node.js](https://nodejs.org) 22 or newer.
2. Run `npm install`, then `npm run build`.
3. Open `chrome://extensions`, switch on **Developer mode**, choose **Load unpacked** and pick the `dist` folder.

It needs Chrome 123 or newer.

## Permissions

| Permission | Why |
|---|---|
| `activeTab`, `scripting` | Read the page you are on, only at the moment you save it |
| `contextMenus` | The right-click menu |
| `unlimitedStorage` | Keep a large library from being cleared by Chrome |

There is no access to sites in the background, no server, and no network request.

## Limits

- Citations are only as good as the page's own data, which is sometimes wrong. Check them against your style guide.
- Titles are kept as published. APA wants sentence case, and changing capitals automatically would damage names.
- Names such as "Gabriel García Márquez" can be split in more than one way. Check the family name.
- PDFs open in Chrome's viewer can be saved, but only with their address and tab title.
- Less common source types and rules, such as editors, translators and editions, are not supported.

## Development

```
npm run dev        rebuild on every change
npm run check      types, lint, unit tests, build
npm run test:e2e   browser tests on the built extension (first: npx playwright install chromium --no-shell)
```

Built with TypeScript, React, Vite, IndexedDB, Zod, Vitest and Playwright. [How it works](docs/ARCHITECTURE.md).

Unit tests check citations against the published formats, and try every combination of missing fields for broken punctuation. Browser tests save real pages in Chromium, restart it, and check exports, merging, undo, narrow screens and accessibility. Chrome's toolbar cannot be clicked by a test, so tests open the popup page directly with access to a test site.

## Roadmap

- Chrome Web Store release
- Editors, editions and translators in citations
- Import from BibTeX and RIS

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) and the [code of conduct](CODE_OF_CONDUCT.md).

Developed with AI assistance (Claude Code). [MIT license](LICENSE). The bundled Schibsted Grotesk font uses the SIL Open Font License.
