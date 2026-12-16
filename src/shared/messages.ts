// The typed contract between the content script and the service worker.
import type { Sheet } from "../core/storyboard";

export type ContentBlock =
  | { type: "text"; text: string; cache_control?: { type: "ephemeral" } }
  | { type: "image"; source: { type: "base64"; media_type: "image/jpeg"; data: string } };

/** Content script -> service worker: one Claude call. */
export interface CompleteRequest {
  kind: "complete";
  system: string;
  content: string | ContentBlock[];
  model?: string;
}

/** Content script -> service worker: describe one thumbnail grid. */
export interface DescribeSheetRequest {
  kind: "describe-sheet";
  sheet: Sheet;
}

export type BackgroundRequest = CompleteRequest | DescribeSheetRequest;
export type BackgroundResponse = { ok: true; text: string } | { ok: false; error: string };

/** Service worker -> tab: the toolbar icon was clicked. */
export interface OpenPanelMessage {
  kind: "open-panel";
}
export type TabMessage = OpenPanelMessage;

const kindOf = (message: unknown): unknown =>
  typeof message === "object" && message !== null ? (message as { kind?: unknown }).kind : undefined;

export const isBackgroundRequest = (message: unknown): message is BackgroundRequest =>
  kindOf(message) === "complete" || kindOf(message) === "describe-sheet";

export const isTabMessage = (message: unknown): message is TabMessage => kindOf(message) === "open-panel";
