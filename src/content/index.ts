// Content script entry: puts the panel on YouTube and follows navigation between videos.
import { isTabMessage } from "../shared/messages";
import { App } from "./app";
import { Panel } from "./ui/panel";

const panel = new Panel();
panel.mount();
const app = new App(panel);

panel.onSearch((text, fresh) => void app.search(text, fresh));

// The toolbar icon (see the service worker) reopens a closed panel.
chrome.runtime.onMessage.addListener((message: unknown) => {
  if (isTabMessage(message) && message.kind === "open-panel") panel.open();
});

// YouTube is a single-page app: this fires on every move to another video.
addEventListener("yt-navigate-finish", () => app.load());
app.load();
