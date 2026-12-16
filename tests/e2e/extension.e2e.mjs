// The real, unpacked extension (dist/) in Chromium: manifest, service worker, page bridge, content
// script, chrome.storage and messaging. Only the network is stubbed, inside the service worker.
import { createRequire } from "node:module";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(import.meta.url)("playwright");
const dist = fileURLToPath(new URL("../../dist", import.meta.url));

const html = `<!doctype html><html><style>ytd-engagement-panel-section-list-renderer[visibility$=HIDDEN]{display:none}</style><body>
<video class="html5-main-video"></video><div id="movie_player"></div>
<ytd-video-description-transcript-section-renderer><button id="show">Show transcript</button></ytd-video-description-transcript-section-renderer>
<ytd-engagement-panel-section-list-renderer target-id="engagement-panel-searchable-transcript" visibility="ENGAGEMENT_PANEL_VISIBILITY_HIDDEN"><div id="visibility-button"><button aria-label="Close">x</button></div><div id="segs"></div></ytd-engagement-panel-section-list-renderer>
<script>
const p = document.querySelector('ytd-engagement-panel-section-list-renderer');
document.getElementById('show').onclick = () => setTimeout(() => { p.setAttribute('visibility','ENGAGEMENT_PANEL_VISIBILITY_EXPANDED');
  document.getElementById('segs').innerHTML = [['0:29','she was more like a beauty queen'],['2:00','she said I am the one']].map(r => '<transcript-segment-view-model><div class="ytwTranscriptSegmentViewModelTimestamp">'+r[0]+'</div><span class="ytAttributedStringHost">'+r[1]+'</span></transcript-segment-view-model>').join(''); }, 200);
p.querySelector('#visibility-button button').onclick = () => setTimeout(() => p.setAttribute('visibility','ENGAGEMENT_PANEL_VISIBILITY_HIDDEN'), 200);
document.getElementById('movie_player').getPlayerResponse = () => ({ videoDetails: { videoId: 'abc123' }, storyboards: { playerStoryboardSpecRenderer: { spec: 'https://i.ytimg.com/sb/abc123/storyboard3_L$L/$N.jpg?sqp=x|48#27#10#5#5#0#default#rs$a|320#180#108#3#3#2000#M$M#sig' } } });
</script></body></html>`;

let failed = 0;
const ok = (pass, message) => { console.log((pass ? "PASS " : "FAIL ") + message); if (!pass) failed++; };

const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "mf-")), {
  channel: "chromium", // the new headless mode, which runs extensions
  headless: true,
  args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
});
try {
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
  const extensionId = new URL(worker.url()).host;
  ok((await worker.evaluate(() => chrome.runtime.getManifest().version)) === "0.3.0", "the manifest loads and the module service worker starts");

  // Stub the network inside the service worker: Claude, and a real JPEG for every thumbnail grid.
  await worker.evaluate(() => {
    self.__requests = [];
    self.fetch = async (input, init) => {
      const url = String(input);
      if (url.startsWith("https://i.ytimg.com/")) {
        self.__requests.push({ kind: "thumbnails", url });
        const canvas = new OffscreenCanvas(960, 540);
        canvas.getContext("2d").fillRect(0, 0, 960, 540);
        return new Response(await canvas.convertToBlob({ type: "image/jpeg" }));
      }
      if (url === "https://api.anthropic.com/v1/messages") {
        const body = JSON.parse(init.body);
        const headers = init.headers;
        self.__requests.push({ kind: "claude", body, headers });
        const text = body.system.startsWith("This is a grid") ? "[0] (seen) a stage\n[29] (seen) a woman dancing"
          : body.system.startsWith("You get a new description") ? "-1"
          : JSON.stringify([{ seconds: 29, source: "said", quote: "beauty queen", score: 90, description: "The beauty queen line" }, { seconds: 120, source: "said", quote: "the one", score: 40, description: "She says he is the one" }]);
        return new Response(JSON.stringify({ content: [{ type: "text", text }] }), { headers: { "content-type": "application/json" } });
      }
      throw new Error("unexpected request to " + url);
    };
  });
  await worker.evaluate(() => chrome.storage.local.set({
    key: "test-key",
    // Data saved by the previous version must still work.
    "one:abc123": [{ query: "old favorite", seconds: 120, description: "Saved before the rewrite", at: 1 }],
  }));

  await context.route("https://www.youtube.com/**", route => route.fulfill({ contentType: "text/html", body: html }));
  const page = await context.newPage();
  page.on("pageerror", e => console.log("PAGEERROR", e.message));
  await page.goto("https://www.youtube.com/watch?v=abc123");
  const inPanel = (fn, arg) => page.evaluate(([fn, arg]) => new Function("root", "arg", fn)(document.querySelector("moment-finder")?.shadowRoot, arg), [fn, arg]);

  await page.waitForFunction(() => document.querySelector("moment-finder")?.shadowRoot?.querySelector(".status")?.textContent === "Video ready", null, { timeout: 30000 });
  ok(true, "the content script mounted the panel and read the whole video through the service worker");
  const requests = await worker.evaluate(() => self.__requests);
  const sheetCalls = requests.filter(r => r.kind === "claude" && r.body.system.startsWith("This is a grid"));
  const image = sheetCalls[0]?.body.messages[0].content[0];
  ok(requests.filter(r => r.kind === "thumbnails").length === 12 && sheetCalls.length === 12, "the page bridge passed the storyboard spec: 12 grids downloaded and described");
  ok(image?.type === "image" && image.source.media_type === "image/jpeg" && image.source.data.startsWith("/9j/"), "each grid is stamped on a canvas and sent as a JPEG");
  ok(sheetCalls[0]?.headers["x-api-key"] === "test-key" && sheetCalls[0]?.headers["anthropic-version"] === "2023-06-01" && sheetCalls[0]?.body.model === "claude-haiku-5-5", "Claude is called from the service worker with the saved key and the fast model");
  const closed = await page.waitForFunction(() => document.querySelector("ytd-engagement-panel-section-list-renderer").getAttribute("visibility").endsWith("HIDDEN") && ![...document.querySelectorAll("style")].some(style => style.textContent.includes('[target-id*="transcript"]')), null, { timeout: 5000 }).then(() => true, () => false);
  ok(closed, "the transcript panel was opened, closed again, and its hiding style removed");

  // Data from the previous version: a favorite saved under "old favorite".
  await page.fill(".query", "old favorite"); await page.press(".query", "Enter");
  await page.waitForFunction(() => document.querySelector("moment-finder").shadowRoot.querySelectorAll(".row").length > 0, null, { timeout: 10000 });
  ok(await inPanel("return root.querySelector('.row .time').textContent === '2:00' && root.querySelector('.row .star').textContent === '★'", null), "a favorite saved by the previous version still shows, starred");

  // A real search.
  await page.fill(".query", "the beauty queen bit"); await page.press(".query", "Enter");
  await page.waitForFunction(() => document.querySelector("moment-finder").shadowRoot.querySelector(".note")?.textContent === "Whole video read" || document.querySelector("moment-finder").shadowRoot.querySelector(".none-right"), null, { timeout: 20000 });
  ok(await inPanel("return [...root.querySelectorAll('.row .time')].map(e => e.textContent).join() === '0:29,2:00'", null), "a search returns ranked results in the panel");
  const find = (await worker.evaluate(() => self.__requests)).filter(r => r.kind === "claude" && r.body.system.startsWith("Find the described moment")).at(-1);
  const [transcriptBlock, rest] = find?.body.messages[0].content ?? [];
  ok(transcriptBlock?.cache_control?.type === "ephemeral" && transcriptBlock.text.includes("[29] she was more like a beauty queen") && rest?.text.includes("(seen) a woman dancing") && rest.text.endsWith("Moment: the beauty queen bit"), "the search sends the cached transcript, the visual notes and the prompt");

  await page.click(".row:nth-child(1) .star"); await page.waitForTimeout(400);
  const stored = await worker.evaluate(() => chrome.storage.local.get(["one:abc123", "fb:abc123"]));
  ok(stored["one:abc123"].some(f => f.query === "the beauty queen bit" && f.seconds === 29) && stored["fb:abc123"]["the beauty queen bit"]["29"] === true, "starring writes to chrome.storage under the same keys as before");

  // The toolbar icon's message reopens a closed panel.
  await page.click(".close");
  ok(!(await inPanel("return root.querySelector('.panel').getBoundingClientRect().width > 0", null)), "close hides the panel");
  // Without the "tabs" permission tab URLs are hidden, so send to every tab, as a click would to its own tab.
  await worker.evaluate(async () => { for (const tab of await chrome.tabs.query({})) await chrome.tabs.sendMessage(tab.id, { kind: "open-panel" }).catch(() => undefined); });
  await page.waitForTimeout(400);
  ok(await inPanel("return root.querySelector('.panel').getBoundingClientRect().width > 0", null), "the service worker's open-panel message reopens it");

  // The service worker only does what it is meant to.
  const options = await context.newPage();
  await options.goto(`chrome-extension://${extensionId}/options.html`);
  const refused = await options.evaluate(() => chrome.runtime.sendMessage({ kind: "describe-sheet", sheet: { url: "https://evil.example/x.jpg", w: 1, h: 1, cols: 1, rows: 1, count: 1, first: 0, step: 1 } }));
  ok(refused?.ok === false && refused.error.includes("evil.example"), "thumbnail downloads are limited to YouTube's image hosts: " + JSON.stringify(refused));
  const unknown = await options.evaluate(() => chrome.runtime.sendMessage({ kind: "something-else" }).then(r => r ?? "no reply", e => "no reply"));
  ok(unknown === "no reply", "unknown messages are ignored");
  ok((await options.inputValue("#key")) === "test-key", "the options page shows the saved key");
  await options.fill("#key", "  new-key  "); await options.click("button[type=submit]"); await options.waitForTimeout(300);
  ok((await worker.evaluate(() => chrome.storage.local.get("key"))).key === "new-key" && (await options.textContent("#saved")) === "Saved", "saving the key trims it and confirms");
} finally {
  await context.close();
}
console.log(failed ? `${failed} FAILED` : "ALL PASSED");
process.exit(failed ? 1 : 0);
