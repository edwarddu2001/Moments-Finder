// Reads YouTube's own transcript panel. The panel is opened while fully hidden, read, and closed
// again, and it is only shown again once it is really closed, so it never appears on screen.
//
// YouTube is a single-page app: after moving to another video, the previous video's lines are still
// in the panel until the new ones load. Lines that were there before we asked are never accepted,
// and only the newest read may touch the panel, so a read can't pick up or close another's lines.
import { parseClock } from "../../core/time";
import { formatTranscript, type TranscriptLine } from "../../core/transcript";
import { sleep } from "../../shared/async";
import { currentVideoId, pageShows } from "./video";

const PANEL = 'ytd-engagement-panel-section-list-renderer[target-id*="transcript"]';
const SEGMENT = "ytd-transcript-segment-renderer, transcript-segment-view-model";
const TIMESTAMP = ".ytwTranscriptSegmentViewModelTimestamp, .segment-timestamp";
const WORDS = ".ytAttributedStringHost, .segment-text";
const SHOW_BUTTON = "ytd-video-description-transcript-section-renderer button";
const CLOSE_BUTTON = "#visibility-button button, button[aria-label*='Close']";

/** Bumped by every read; only the newest read may use the panel. */
let owner = 0;
/** The panel is open because we opened it (rather than the user). */
let weOpened = false;

const openPanel = (): Element | undefined =>
  [...document.querySelectorAll(PANEL)].find(p => p.getAttribute("visibility")?.endsWith("EXPANDED"));

/**
 * The lines currently in the panel. Time and words come from separate elements, so this also
 * works while the panel is hidden (its text would otherwise run together).
 */
export function readTranscript(): TranscriptLine[] {
  return [...document.querySelectorAll(SEGMENT)].flatMap(segment => {
    const seconds = parseClock(segment.querySelector(TIMESTAMP)?.textContent ?? "");
    const words = segment.querySelector(WORDS)?.textContent?.replace(/\s+/g, " ").trim();
    return seconds !== null && words ? [{ seconds, words }] : [];
  });
}

/** Waits up to 8s for lines other than the stale ones, while this read is still the current one. */
async function waitForNewLines(stale: string, current: () => boolean): Promise<TranscriptLine[]> {
  for (let i = 0; i < 16 && current(); i++) {
    const lines = readTranscript();
    if (lines.length && formatTranscript(lines) !== stale) return lines;
    await sleep(500);
  }
  return [];
}

/** Keeps clicking close until the panel really is closed. */
async function closePanel(): Promise<void> {
  for (let i = 0; i < 12 && openPanel(); i++) {
    openPanel()?.querySelector<HTMLElement>(CLOSE_BUTTON)?.click();
    await sleep(250);
  }
  if (!openPanel()) weOpened = false;
}

export async function grabTranscript(videoId: string): Promise<TranscriptLine[]> {
  const read = ++owner;
  const current = () => read === owner && currentVideoId() === videoId;
  const stale = formatTranscript(readTranscript()); // an earlier video's lines, if any
  if (openPanel() && !weOpened) return waitForNewLines(stale, current); // the user opened it, so leave it alone
  const hide = document.createElement("style");
  hide.textContent = `${PANEL}{display:none!important}`;
  document.head.append(hide);
  try {
    if (openPanel()) await closePanel(); // left open by an earlier read
    let button: HTMLElement | null = null;
    for (let i = 0; i < 20 && current(); i++) {
      button = document.querySelector<HTMLElement>(SHOW_BUTTON);
      if (button && pageShows(videoId)) break; // wait until the page has switched to this video
      button = null;
      await sleep(500);
    }
    if (!button || !current()) return [];
    weOpened = true;
    button.click();
    const lines = await waitForNewLines(stale, current);
    if (!current()) return []; // a newer read owns the panel now
    await closePanel();
    return lines;
  } finally {
    const timer = setInterval(() => {
      if (openPanel()) return;
      hide.remove();
      clearInterval(timer);
    }, 250);
  }
}
