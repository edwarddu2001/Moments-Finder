// Service worker: a stateless dispatcher. It holds no per-video state (Chrome can stop it when idle);
// that lives in the tab. It owns the privileged work: the API key, Claude calls and image downloads.
import { errorMessage } from "../shared/async";
import { isBackgroundRequest, type BackgroundRequest, type BackgroundResponse, type TabMessage } from "../shared/messages";
import { complete } from "./anthropic";
import { runMigrations } from "./migrations";
import { describeSheet } from "./sheets";

const handle = (request: BackgroundRequest): Promise<string> =>
  request.kind === "describe-sheet" ? describeSheet(request.sheet) : complete(request);

chrome.runtime.onMessage.addListener((message: unknown, sender, sendResponse: (response: BackgroundResponse) => void) => {
  if (sender.id !== chrome.runtime.id || !isBackgroundRequest(message)) return false;
  handle(message).then(
    text => sendResponse({ ok: true, text }),
    error => sendResponse({ ok: false, error: errorMessage(error) }),
  );
  return true; // the reply is sent asynchronously
});

// The toolbar icon reopens the panel on the current tab, no reload needed.
chrome.action.onClicked.addListener(tab => {
  if (tab.id === undefined) return;
  const message: TabMessage = { kind: "open-panel" };
  chrome.tabs.sendMessage(tab.id, message).catch(() => undefined); // not a YouTube tab
});

chrome.runtime.onInstalled.addListener(() => void runMigrations());
