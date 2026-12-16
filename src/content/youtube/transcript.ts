// Reads YouTube's own transcript panel. The panel is opened while fully hidden, read, and closed
// again, and it is only shown again once it is really closed, so it never appears on screen.
import { parseClock } from "../../core/time";
import type { TranscriptLine } from "../../core/transcript";
import { sleep } from "../../shared/async";
import { currentVideoId } from "./video";

const PANEL = 'ytd-engagement-panel-section-list-renderer[target-id*="transcript"]';
const SEGMENT = "ytd-transcript-segment-renderer, transcript-segment-view-model";
const TIMESTAMP = ".ytwTranscriptSegmentViewModelTimestamp, .segment-timestamp";
const WORDS = ".ytAttributedStringHost, .segment-text";
const SHOW_BUTTON = "ytd-video-description-transcript-section-renderer button";
const CLOSE_BUTTON = "#visibility-button button, button[aria-label*='Close']";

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

/** Waits up to 8s for the panel to fill in. */
async function waitForTranscript(): Promise<TranscriptLine[]> {
  for (let i = 0; i < 16; i++) {
    const lines = readTranscript();
    if (lines.length) return lines;
    await sleep(500);
  }
  return [];
}

export async function grabTranscript(videoId: string): Promise<TranscriptLine[]> {
  if (openPanel()) return waitForTranscript(); // the user opened it, so leave it alone
  const hide = document.createElement("style");
  hide.textContent = `${PANEL}{display:none!important}`;
  document.head.append(hide);
  try {
    let button: HTMLElement | null = null;
    for (let i = 0; i < 20 && currentVideoId() === videoId; i++) {
      button = document.querySelector<HTMLElement>(SHOW_BUTTON);
      if (button) break;
      await sleep(500);
    }
    if (!button || currentVideoId() !== videoId) return [];
    button.click();
    const lines = await waitForTranscript();
    for (let i = 0; i < 12 && openPanel(); i++) { // keep clicking close until it really is closed
      openPanel()?.querySelector<HTMLElement>(CLOSE_BUTTON)?.click();
      await sleep(250);
    }
    return currentVideoId() === videoId ? lines : [];
  } finally {
    const timer = setInterval(() => {
      if (openPanel()) return;
      hide.remove();
      clearInterval(timer);
    }, 250);
  }
}
