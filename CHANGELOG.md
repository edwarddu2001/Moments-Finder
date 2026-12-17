# Changelog

## 0.3.1 — 2026-12-17

### Fixed
- After moving to another video, the previous video's transcript could be read and searched. Lines
  left in YouTube's transcript panel are now ignored until the new video's lines load.
- A new video sometimes wasn't read automatically. Video changes are now also noticed when YouTube's
  navigation event is missing or fired elsewhere.
- A transcript read still running for the old video could close the panel the new video's read had
  just opened.
- Coming back to the same video after visiting another page now reads it again.

## 0.3.0 — 2026-12-16

### Changed
- Rewritten as a typed, modular TypeScript project (esbuild, strict checks): pure core, YouTube
  adapters, UI, and a stateless service worker. Storage keys unchanged, so saved data carries over.
- The panel lives in a shadow DOM, isolated from YouTube's styles and keyboard shortcuts.
- Star and thumbs are aligned to the top of each row.

### Added
- "Show less" to go back to the top five.
- Unit tests and browser tests, including tests against the real unpacked extension.

### Fixed
- A failed thumbnail read stops cleanly instead of starting a duplicate reader.
- A malformed AI reply during a live update no longer replaces the results with an error.
- Typing in the search box no longer cancels a search that is still updating.
- Fast double clicks on ratings can't double-count.
- Ads no longer distort the video length used for the reading order.

### Security
- Thumbnails are only downloaded from YouTube's image hosts; the service worker only answers its
  own extension's typed messages.

## 0.2

### Added
- Reads the whole video on load from YouTube's seek-bar thumbnails, instead of while it plays.
- Transcript read automatically, without the transcript window ever appearing.
- Transcript-first, meaning-based matching; matches must sit near real speech or a real frame.
- Speech results first, then live updates at 10, 25, 35, 50, 60, 75, 90 and 100% read, reading
  the most replayed parts first.
- Ranked results with a short AI description each; best five first, "Show 5 more".
- A stronger model as a last try when nothing matches.
- Favorites (★), 👍/👎 with undo, and "None are right?" with Add, Skip and Cancel.
- Results marked wrong are demoted, not banned: they sometimes return in later searches, ranked lower.
- Ratings are used as examples in later searches; repeat and reworded searches reuse saved results.
- Floating panel: draggable, collapsible, closable (toolbar icon reopens it), with animations
  that respect reduced motion.

## 0.1

### Added
- Chrome extension that captures frames while a YouTube video plays and asks Claude where a
  described moment is.
