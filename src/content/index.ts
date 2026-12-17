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

// YouTube is a single-page app, and its navigation event isn't always delivered in the same place (or
// at all: autoplay, the miniplayer). So listen for it everywhere and also check the address once a
// second. load() does nothing when the video hasn't changed.
const follow = () => app.load();
addEventListener("yt-navigate-finish", follow);
document.addEventListener("yt-navigate-finish", follow);
addEventListener("popstate", follow);
setInterval(follow, 1000);
follow();
