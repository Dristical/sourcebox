# How SourceBox works

- `src/core`: metadata, citations, duplicates, search and export, as pure functions.
- `src/data`: IndexedDB (`db.ts`) and edits sent to the service worker (`edits.ts`).
- `src/capture`: a small function that runs in the page and returns raw text, and the code that saves it.
- `src/library`, `src/popup`: React pages. They reload when any other page changes the library.

## Decisions

**The page is not trusted.** The injected function only collects strings. Interpreting them happens afterwards in tested code, and the result must pass a schema before it is stored. Nothing from a page is ever inserted as HTML.

**Unclear means unsplit or empty.** "Stanford University" is not a person called University. `03/04/2024` could be March or April, so only the year is kept. A canonical link that points to the home page is ignored.

**Citations are pieces, not strings.** Each formatter returns text pieces marked italic or not. The same result is shown on screen, copied as rich text, and written to Markdown.

**Edits go through the service worker.** A popup is destroyed the moment someone clicks elsewhere. A test showed that a note typed just before that was lost, because the browser cancelled the database write. Sending a message is immediate, and the worker outlives the popup.

**One transaction per save.** Looking for an existing copy and adding a new one happen together, so a double click cannot save a page twice.

**Backups merge.** Restoring adds what is missing and keeps the newer copy of anything in both.
