# Moments Finder

A Chrome extension for YouTube: describe a moment ("when he drops his phone") and jump to it. It reads
the video's transcript and its seek-bar thumbnails, and asks Claude where the moment is.

## Use it

1. Run `npm install` and `npm run build`, or use a ready-built `dist/` folder.
2. Open `chrome://extensions`, turn on Developer mode, click **Load unpacked** and pick `dist/`.
3. Open the extension's **Options** and paste an Anthropic API key.

## Develop

```sh
npm install
npx playwright install chromium   # once, for the browser tests
npm test                          # typecheck, build, unit tests, browser tests
```

| Script | Does |
| --- | --- |
| `npm run build` | Bundles `src/` into `dist/` with esbuild |
| `npm run typecheck` | Strict TypeScript over the source and the unit tests |
| `npm run test:unit` | Node's built-in test runner over the pure core |
| `npm run test:e2e` | The panel against a mock YouTube page, then the real unpacked extension in Chromium |

## Architecture

```
src/
  core/        Pure logic. No DOM, no chrome.*; unit tested.
               time, text, transcript, storyboard, heatmap, matches, resurface,
               recall, session, progress, prompts
  shared/      Used by every part: config (all tunable numbers), typed messages,
               the page-bridge contract, async helpers
  background/  Service worker: Claude calls, thumbnail drawing, migrations
  content/     Content script, one instance per YouTube tab
    youtube/   Adapters for YouTube's page: video, transcript panel, storyboard, replay graph
    ui/        The panel (shadow DOM), its stylesheet, and the results view
    app.ts     Video lifecycle and the search pipeline
    reader.ts  Reads the storyboard into visual notes, most useful parts first
    actions.ts What the user can do to results (star, thumbs, none-right, add time)
    store.ts   Everything saved, in chrome.storage.local
    claude.ts  Typed requests to the service worker
  page/        A tiny main-world bridge: the only code that reads YouTube's player object
  options/     The API key page
```

Decisions, and why:

- **Plain TypeScript and esbuild, no extension framework.** There is one injected panel and one
  service worker, so a framework adds churn without solving a problem. The output is a plain
  folder you load as it is, and the layout maps one-to-one onto WXT's entrypoints if that ever
  becomes worth it.
- **The service worker is a stateless dispatcher.** Chrome stops idle service workers, so
  per-video work (reading progress, the current search) lives in the tab. The worker holds only
  privileged work: the API key, network calls and image drawing. It answers only typed messages
  from this extension, and only downloads thumbnails from YouTube's image hosts.
- **The panel lives in an open shadow root.** YouTube's styles can't reach it and its styles can't
  leak out. Keys typed in it never reach YouTube's shortcuts.
- **Pure core, thin adapters.** Ranking, paging, resurfacing, storyboard parsing and prompts are
  plain functions with unit tests. Everything that touches YouTube's DOM is in `content/youtube/`,
  so a YouTube change is a one-file fix.
- **Storage keys are unchanged** (`t:`, `fb:`, `no:`, `one:` per video, plus `lessons` and `key`),
  so data saved by earlier versions keeps working. Writes go through a queue so they never
  interleave, and user actions run one at a time, so fast double clicks are safe.
