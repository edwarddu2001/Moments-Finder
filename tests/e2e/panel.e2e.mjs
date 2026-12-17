// Panel behaviour against a mock YouTube page, with Claude and storage stubbed in the page.
// Runs the built bundles (dist/bridge.js and dist/content.js) in a real Chromium.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(import.meta.url)("playwright");
const dist = fileURLToPath(new URL("../../dist/", import.meta.url));
const shots = process.env.SHOTS_DIR;

const html = `<!doctype html><html><style>
ytd-engagement-panel-section-list-renderer{width:300px;display:block}
ytd-engagement-panel-section-list-renderer[visibility$=HIDDEN]{display:none}
/* Hostile page styles: must not reach the panel inside its shadow root. */
button{background:rgb(255,0,0)!important;font-size:40px!important}
.row,.star,.icon{display:block!important;width:500px!important}
</style><body style="background:#0f0f0f;margin:0">
<video class="html5-main-video" style="width:640px;height:360px"></video><div id="movie_player"></div>
<ytd-video-description-transcript-section-renderer><button id="show">Show transcript</button></ytd-video-description-transcript-section-renderer>
<ytd-engagement-panel-section-list-renderer target-id="PAmodern_transcript_view" visibility="ENGAGEMENT_PANEL_VISIBILITY_HIDDEN"><div id="visibility-button"><button aria-label="Close">x</button></div><div id="segs"></div></ytd-engagement-panel-section-list-renderer>
<script>
const __p = document.querySelector('ytd-engagement-panel-section-list-renderer');
const __id = () => new URL(location.href).searchParams.get('v');
const __rowsFor = id => id === 'abc123' ? [[0,'0:00','(upbeat rock music)'],[29,'0:29','she was more like a beauty queen'],[120,'2:00','she said I am the one'],[200,'3:20','Billie Jean is not my lover']]
  : [[0,'0:00',id + ' intro'],[29,'0:29',id + ' first line'],[120,'2:00',id + ' middle'],[200,'3:20',id + ' ending']];
window.__showClicks = 0;
document.getElementById('show').onclick = () => { window.__showClicks++; const id = __id(); setTimeout(() => { __p.setAttribute('visibility','ENGAGEMENT_PANEL_VISIBILITY_EXPANDED');
  document.getElementById('segs').innerHTML = __rowsFor(id).map(r => '<transcript-segment-view-model><div class="ytwTranscriptSegmentViewModelTimestamp">'+r[1]+'</div><div class="ytwTranscriptSegmentViewModelTimestampA11yLabel">'+r[0]+' seconds</div><span class="ytAttributedStringHost">'+r[2]+'</span></transcript-segment-view-model>').join(''); }, 400); };
__p.querySelector('#visibility-button button').onclick = () => setTimeout(() => __p.setAttribute('visibility','ENGAGEMENT_PANEL_VISIBILITY_HIDDEN'), 300);
window.__everVisible = false;
setInterval(() => { const r = __p.getBoundingClientRect(); if (r.width > 0 && r.height > 0) window.__everVisible = true; }, 10);
window.__pageKeys = 0; document.addEventListener('keydown', () => window.__pageKeys++);
document.getElementById('movie_player').getPlayerResponse = () => ({ videoDetails: { videoId: new URL(location.href).searchParams.get('v') }, storyboards: { playerStoryboardSpecRenderer: { spec: 'https://i.ytimg.com/sb/abc/s_L$L/$N.jpg?sqp=x|48#27#10#5#5#10000#default#rs$a|160#90#500#5#5#10000#M$M#sigX' } } });
</script></body></html>`;

// chrome.* stub: storage in localStorage, Claude answers scripted. Sheets can be held back ("gated").
const stub = `(() => {
  const mem = JSON.parse(localStorage.getItem('mem') || '{}');
  const save = () => localStorage.setItem('mem', JSON.stringify(mem));
  window.__rand = 0.99; Math.random = () => window.__rand; window.__q = []; window.__gated = true; window.__findCalls = 0; window.__findLog = []; window.__transcripts = []; window.__sheetCalls = 0;
  const T = [29, 40, 51, 18, 7, 95, 106, 117, 128, 139, 175, 186];   // 12 results, all >10s apart
  const COUNTS = [4, 5, 6, 7, 8, 9, 10, 11, 12, 12];
  const NOTES = [7,18,29,40,51,95,106,117,128,139,175,186,200].map(t => '[' + t + '] note').join('\\n');
  window.__mf = s => document.querySelector('moment-finder')?.shadowRoot?.querySelector(s) ?? null;
  window.__mfAll = s => [...(document.querySelector('moment-finder')?.shadowRoot?.querySelectorAll(s) ?? [])];
  window.chrome = { storage: { local: {
    get: async k => (typeof k === 'string' ? { [k]: mem[k] } : Array.isArray(k) ? Object.fromEntries(k.map(x => [x, mem[x]])) : mem),
    set: async o => { Object.assign(mem, o); save(); }, remove: async () => {} } },
    runtime: { onMessage: { addListener: f => { window.__onMsg = f; } }, sendMessage: async req => {
      if (req.kind === 'describe-sheet') { window.__sheetCalls++; if (window.__gated) await new Promise(r => window.__q.push(r)); return { ok: true, text: NOTES }; }
      if (req.kind !== 'complete') return { ok: false, error: 'unknown request' };
      if (req.system.startsWith('You get a new description')) {
        const names = req.content.split('\\nNew:')[0].split('\\n').map(l => l.replace(/^\\d+: /, ''));
        const q = req.content.split('\\nNew: ')[1];
        return { ok: true, text: String(names.findIndex(n => n.includes('beauty') && q.includes('beauty'))) };
      }
      window.__transcripts.push(req.content[0].text);
      const n = COUNTS[Math.min(window.__findCalls++, COUNTS.length - 1)];
      window.__findLog.push(n);
      return { ok: true, text: JSON.stringify(T.slice(0, n).map((s, i) => ({ seconds: s, source: 'said', quote: 'q', score: 90 - i, description: s === 29 ? 'She describes a beauty queen from a movie scene' : 'Result at ' + s }))) };
    } } };
})();`;

let failed = 0;
const ok = (pass, message) => { console.log((pass ? "PASS " : "FAIL ") + message); if (!pass) failed++; };

const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 900, height: 800 }, deviceScaleFactor: 2 })).newPage();
page.on("pageerror", e => console.log("PAGEERROR", e.message));
await page.route("https://www.youtube.com/**", r => r.fulfill({ contentType: "text/html", body: html }));
await page.addInitScript(stub);
await page.goto("https://www.youtube.com/watch?v=abc123");
await page.addScriptTag({ content: readFileSync(dist + "bridge.js", "utf8") });
await page.addScriptTag({ content: readFileSync(dist + "content.js", "utf8") });
await page.waitForFunction(() => document.querySelector("ytd-engagement-panel-section-list-renderer").getAttribute("visibility").endsWith("HIDDEN") && window.__everVisible !== undefined, null, { timeout: 10000 });
await page.waitForTimeout(1500);
ok(!(await page.evaluate(() => window.__everVisible)), "transcript panel never visible");

const R = ".results .rows > .row";
const times = () => page.$$eval(R + " .time", e => e.map(x => x.textContent));
const count = () => page.$$eval(R, e => e.length);
const note = () => page.evaluate(() => __mf(".results .note")?.textContent || "");
const btn = t => page.evaluate(t => __mfAll(".results .foot button").map(b => b.textContent).find(x => x.includes(t)) || null, t);
const ask = async text => { await page.fill(".query", text); await page.press(".query", "Enter"); };
const store = k => page.evaluate(k => JSON.parse(localStorage.getItem("mem"))[k], k);
const until = (fn, arg, t = 15000) => page.waitForFunction(fn, arg, { timeout: t });
let released = 0;
const releaseTo = async k => { while (released < k) { const had = await page.evaluate(() => { const q = window.__q; if (!q.length) return false; q.shift()(); return true; }); if (had) released++; else await page.waitForTimeout(20); } };
const noteIs = t => until(t => (__mf(".results .note")?.textContent || "") === t, t);
const rowsAre = n => until(n => __mfAll(".results .rows > .row").length === n, n);

// =============== A. live updates at each mark, top 5 + show more ===============
await page.evaluate(() => { window.__findCalls = 0; });
await ask("beauty queen line");
await rowsAre(4);
ok((await note()) === "Checking visuals..." && !(await btn("Show")), "speech results appear first (4), nothing read yet");
await releaseTo(1);
await until(() => __mfAll(".results .rows > .row").length === 5 && !__mf(".results .note"));
ok((await count()) === 5 && !(await btn("Show")), "after the nearby frames are read: 5 results");
const calls0 = await page.evaluate(() => window.__findCalls);
await page.type(".query", " x"); // typing must not cancel the running search any more
await page.waitForTimeout(800);
ok((await page.evaluate(() => window.__findCalls)) === calls0 && (await note()) === "", "no refresh before the first mark (5% read)");
ok((await page.evaluate(() => window.__pageKeys)) === 0, "keys typed in the panel never reach YouTube's shortcuts");
const step = async (k, label, hidden) => {
  await releaseTo(k); await noteIs(label);
  ok(hidden === 0 ? !(await btn("Show")) : (await btn("Show ")) === "Show " + Math.min(5, hidden) + " more", label + " (" + (5 + hidden) + " found)");
};
await step(2, "Updated at 10% read", 1);
await step(5, "Updated at 25% read", 2);
await step(7, "Updated at 35% read", 3);
await step(10, "Updated at 50% read", 4);
await step(12, "Updated at 60% read", 5);
await step(15, "Updated at 75% read", 6);
await step(18, "Updated at 90% read", 7);
await releaseTo(20); await noteIs("Whole video read");
ok((await page.evaluate(() => window.__findLog.join())) === "4,5,6,7,8,9,10,11,12,12", "exactly one search per mark, and typing didn't cancel it: " + (await page.evaluate(() => window.__findLog.join())));
ok((await store("t:abc123"))["beauty queen line"].length === 12, "final 12 results saved (same storage key as before)");
await page.click(".more"); await page.waitForTimeout(500);
ok((await count()) === 10 && (await btn("Show 2 more")) === "Show 2 more", "Show more loads 5 more (10 shown)");
ok((await btn("Show less")) === "Show less", "Show less appears once more than 5 are showing");
await page.click(".more"); await page.waitForTimeout(500);
ok((await count()) === 12 && !(await btn("Show 2 more")) && (await btn("Show less")) === "Show less", "second Show more shows the last 2; only Show less is left");
await page.click(".less"); await page.waitForTimeout(500);
ok((await count()) === 5 && (await btn("Show 5 more")) === "Show 5 more" && !(await btn("Show less")), "Show less goes back to the top 5 (and Show 5 more returns)");
ok((await times()).join() === "0:29,0:40,0:51,0:18,0:07", "the top 5 are the best-ranked ones");
await page.click(".more"); await page.waitForTimeout(500);
ok((await count()) === 10, "Show more works again after Show less");
await page.evaluate(() => { window.__gated = false; });

// =============== B. favorites, with renumbering ===============
await page.fill(".query", ""); await ask("beauty queen line"); await page.waitForTimeout(1500);
const stars = () => page.$$eval(".star", e => e.map(x => x.textContent).join(""));
await page.click(".rows > .row:nth-child(3) .star"); await page.waitForTimeout(400);
ok((await stars()).startsWith("★☆") && (await store("one:abc123")).length === 1, "star favorites a result and moves it to the top");
ok((await page.$$eval(R + " .rank", e => e.map(x => x.textContent).join("|"))).startsWith("|1.|2."), "the favorite drops its number; the rest renumber");

// =============== C. "None are right?" ===============
await page.evaluate(() => { window.__findCalls = 0; });
await ask("totally different words"); await page.waitForTimeout(2500);
const beforeTimes = await times();
ok((await count()) === 5 && (await btn("None are right?")), "none-are-right button is at the bottom: " + beforeTimes.join(" "));
await page.click(".none-right"); await page.waitForTimeout(600);
const fb = (await store("fb:abc123"))["totally different words"];
ok(fb && Object.values(fb).length === 5 && Object.values(fb).every(v => v === false), "the 5 on screen were marked wrong: " + Object.keys(fb || {}).join());
const downCount = () => page.$$eval(R + ".is-wrong", e => e.length);
ok((await count()) === 5 && (await downCount()) === 5 && (await note()).startsWith("Marked all as wrong") && (await page.$(".add-time input")), "rows stay on screen, all 5 dimmed as thumbed down, add-time form opened");
ok((await page.$$eval(R + ' button[aria-label="Wrong"][aria-pressed="true"]', e => e.length)) === 5, "every row shows a lit thumbs-down");
ok((await page.$$eval(".add-time button", e => e.map(b => b.textContent).join())) === "Add,Skip,Cancel", "the form offers Add, Skip and Cancel");
if (shots) await page.screenshot({ path: shots + "/dimmed.png", clip: { x: 520, y: 330, width: 380, height: 470 } });
await page.click('.add-time button:has-text("Cancel")'); await page.waitForTimeout(500);
const fbAfter = ((await store("fb:abc123")) || {})["totally different words"] || {};
const noAfter = ((await store("no:abc123")) || {})["totally different words"] || {};
ok((await downCount()) === 0 && (await count()) === 5 && !(await page.$(".add-time")) && Object.keys(fbAfter).length === 0 && Object.keys(noAfter).length === 0, "Cancel puts everything back: rows neutral, form closed, stored ratings and strikes cleared");
await page.click(".none-right"); await page.waitForTimeout(600);
ok((await downCount()) === 5, "None are right again: all 5 dimmed again");
await page.fill(".add-time input", "abc"); await page.click(".add-time button[type=submit]");
await page.waitForTimeout(200);
ok((await page.textContent(".error")).includes("Use a time like"), "a bad time shows an error");
await page.fill(".add-time input", "1:23"); await page.click(".add-time button[type=submit]"); await page.waitForTimeout(600);
const pair = (await store("one:abc123")).find(p => p.query === "totally different words");
ok(pair && pair.seconds === 83 && pair.description === "she was more like a beauty queen", "user-found time saved as a favorite pair: " + JSON.stringify(pair && [pair.seconds, pair.description]));
ok((await stars()).startsWith("★") && (await times())[0] === "1:23" && (await note()) === "Added as a favorite", "it shows at the top with a filled star");
await ask("totally different words"); await page.waitForTimeout(1500);
ok((await times())[0] === "1:23" && (await stars()).startsWith("★"), "same prompt later: the added time ranks first");

// =============== H. wrong is a demotion, not a ban ===============
const rows = () => page.$$eval(R + " .time", e => e.map(x => x.textContent));
const redo = async (prompt, shift) => { await page.evaluate(() => { window.__findCalls = 0; }); await page.fill(".query", prompt); await page.press(".query", shift ? "Shift+Enter" : "Enter"); await page.waitForTimeout(1800); };
await redo("mix prompt");
ok((await rows()).join() === "0:29,0:40,0:51,0:18,0:07", "baseline results: " + (await rows()).join(" "));
await page.click('.rows > .row:nth-child(1) button[aria-label="Wrong"]'); await page.waitForTimeout(400);
ok((await rows())[0] === "0:29" && (await page.$(".rows > .row:nth-child(1).is-wrong")), "thumbs-down keeps the row where it is, dimmed");
ok((await store("no:abc123"))["mix prompt"]["29"] === 1 && (await store("fb:abc123"))["mix prompt"]["29"] === false, "it is stored as wrong with one strike");
await page.click('.rows > .row:nth-child(1) button[aria-label="Wrong"]'); await page.waitForTimeout(400);
ok(!(await page.$(".rows > .row:nth-child(1).is-wrong")) && (await store("no:abc123"))["mix prompt"]["29"] === undefined && (await store("fb:abc123"))["mix prompt"]["29"] === undefined, "re-clicking thumbs-down undoes it completely");
await page.click('.rows > .row:nth-child(1) button[aria-label="Wrong"]'); await page.waitForTimeout(400);
ok((await store("no:abc123"))["mix prompt"]["29"] === 1, "thumbs-down again: one strike");
await page.evaluate(() => { window.__rand = 0.99; }); await redo("mix prompt", true);
ok(!(await rows()).includes("0:29"), "later search, dice say stay hidden (most of the time): " + (await rows()).join(" "));
await page.evaluate(() => { window.__rand = 0.15; }); await redo("mix prompt", true);
ok((await rows()).join() === "0:40,0:51,0:18,0:07,0:29", "later search, dice say come back: returns, ranked last: " + (await rows()).join(" "));
await page.click('.rows > .row:nth-child(5) button[aria-label="Wrong"]'); await page.waitForTimeout(400);
ok((await store("no:abc123"))["mix prompt"]["29"] === 2, "second strike recorded");
await redo("mix prompt", true);
ok(!(await rows()).includes("0:29"), "after two strikes the same dice (0.15) keep it hidden: " + (await rows()).join(" "));
await page.evaluate(() => { window.__rand = 0.05; }); await redo("mix prompt", true);
ok((await rows()).includes("0:29"), "but a lucky roll (0.05) can still bring it back");
await page.click(".none-right"); await page.waitForTimeout(500);
await page.evaluate(() => { window.__rand = 0.99; }); await redo("mix prompt", true);
const rowsNow = await rows();
ok(!["0:29", "0:40", "0:51", "0:18", "0:07"].some(t => rowsNow.includes(t)), 'after "None are right?" none of those five come back by default: [' + rowsNow.join(" ") + "]");
await page.evaluate(() => { window.__rand = 0.0; }); await redo("mix prompt", true);
ok((await rows()).length === 5, "and can come back on a lucky roll: " + (await rows()).join(" "));
await page.evaluate(() => { window.__rand = 0.99; });

// =============== I. thumbs toggles, switching, Skip/Cancel, exact restore ===============
const rowOf = time => page.locator(R).filter({ has: page.locator(".time", { hasText: new RegExp("^" + time + "$") }) });
const rowBtn = (time, label) => rowOf(time).locator('button[aria-label="' + label + '"]');
const rowCls = time => rowOf(time).evaluate(e => e.className);
const fbq = async () => ((await store("fb:abc123")) || {})["toggle prompt"] || {};
const noq = async () => ((await store("no:abc123")) || {})["toggle prompt"] || {};
await redo("toggle prompt");
await rowBtn("0:40", "Wrong").click(); await page.waitForTimeout(300);
ok((await rowCls("0:40")).includes("is-wrong") && (await fbq())["40"] === false, "thumbs-down: dimmed and stored");
await rowBtn("0:40", "Wrong").click(); await page.waitForTimeout(300);
ok(!(await rowCls("0:40")).includes("is-wrong") && (await fbq())["40"] === undefined, "thumbs-down again: undone");
await rowBtn("0:40", "Correct").click(); await page.waitForTimeout(300);
ok((await fbq())["40"] === true && (await rowBtn("0:40", "Correct").getAttribute("aria-pressed")) === "true", "thumbs-up: lit and stored");
await rowBtn("0:40", "Wrong").click(); await page.waitForTimeout(300);
ok((await fbq())["40"] === false && (await rowBtn("0:40", "Correct").getAttribute("aria-pressed")) === "false" && (await rowCls("0:40")).includes("is-wrong"), "switching from up to down: up lights off, row dims");
await rowBtn("0:40", "Wrong").click(); await page.waitForTimeout(300);
ok((await fbq())["40"] === undefined && (await noq())["40"] === undefined, "undoing after a switch returns to the original state (nothing stored)");
await rowBtn("0:51", "Wrong").dblclick(); await page.waitForTimeout(500);
ok(!(await rowCls("0:51")).includes("is-wrong") && (await fbq())["51"] === undefined && (await noq())["51"] === undefined, "a fast double click is two clean toggles (down, then undone), not a double strike");
await page.click(".none-right"); await page.waitForTimeout(600);
ok((await downCount()) === 5 && Object.keys(await fbq()).length === 5, "None are right marks all 5");
await page.click('.add-time button:has-text("Cancel")'); await page.waitForTimeout(500);
ok((await downCount()) === 0 && Object.keys(await fbq()).length === 0, "Cancel reverts all 5");
await page.click(".none-right"); await page.waitForTimeout(600);
await page.click('.add-time button:has-text("Skip")'); await page.waitForTimeout(400);
ok((await downCount()) === 5 && !(await page.$(".add-time")) && Object.keys(await fbq()).length === 5, "Skip keeps the marks and closes the form");
await rowBtn("0:51", "Wrong").click(); await page.waitForTimeout(300);
ok((await downCount()) === 4 && (await fbq())["51"] === undefined, "one of the marked rows can be undone on its own");
await page.evaluate(() => { window.__rand = 0.0; }); await redo("toggle prompt", true);
await rowBtn("0:29", "Wrong").click(); await page.waitForTimeout(300);
ok((await noq())["29"] === 2, "a result that had one strike gets a second");
await rowBtn("0:29", "Wrong").click(); await page.waitForTimeout(300);
ok((await noq())["29"] === 1 && (await fbq())["29"] === false, "undo restores the earlier state exactly (one strike, still marked wrong)");
await page.evaluate(() => { window.__rand = 0.99; });

// =============== D. marked rows and the typed time survive live updates ===============
await page.evaluate(() => { window.__gated = true; window.__findCalls = 0; window.__q.length = 0; history.pushState({}, "", "/watch?v=def456"); document.dispatchEvent(new Event("yt-navigate-finish")); });
released = 0; await page.waitForTimeout(1500);
await ask("fresh prompt xyz");
await rowsAre(4);
const sentD = await page.evaluate(() => window.__transcripts.at(-1));
ok(sentD.includes("def456 first line") && !sentD.includes("beauty queen"), "after moving to another video, its own transcript is used, not the previous one's: " + JSON.stringify(sentD.slice(13, 70)));
await releaseTo(1); await rowsAre(5);
const settle = async () => { let n = -1, same = 0; while (same < 5) { const c = await page.evaluate(() => window.__findLog.length); same = c === n ? same + 1 : 0; n = c; await page.waitForTimeout(250); } };
await releaseTo(10); await settle();
await page.click(".none-right"); await page.waitForTimeout(500);
await page.fill(".add-time input", "1:2");
await releaseTo(15); await settle();
const downs = await page.$$eval(R + ".is-wrong .time", e => e.map(x => x.textContent));
ok(["0:29", "0:40", "0:51", "0:18", "0:07"].every(x => downs.includes(x)), "marked-wrong results stay on screen, dimmed, through later updates: " + downs.join(" "));
ok((await page.inputValue(".add-time input")) === "1:2", "the typed time survived the update");
await releaseTo(20); await page.waitForTimeout(500);
await page.evaluate(() => { window.__gated = false; });

// =============== F. a burst of reading triggers ONE search, not one per mark ===============
await page.evaluate(() => { window.__gated = true; window.__findCalls = 0; window.__findLog.length = 0; history.pushState({}, "", "/watch?v=ghi789"); });  // no navigation event at all
released = 0; await page.waitForTimeout(2500);
ok((await page.evaluate(() => __mf(".status")?.textContent)).startsWith("Reading video"), "a video change is noticed even when YouTube sends no navigation event");
await ask("burst prompt");
await rowsAre(4);
await releaseTo(1); await rowsAre(5);
await page.evaluate(() => { window.__gated = false; window.__q.splice(0).forEach(r => r()); }); // the rest is read at once
await noteIs("Updated: whole video read").catch(() => {}); await settle();
const log = await page.evaluate(() => window.__findLog.join());
ok(log.split(",").length === 3, "reading jumped 5% -> 100% in one go: one search for the latest mark, not eight (log " + log + ")");
ok((await page.evaluate(() => window.__transcripts.at(-1))).includes("ghi789 first line"), "the third video also gets its own transcript");

// =============== G. layout: round targets, at the top of the row, isolated from page styles ===============
const geo = await page.evaluate(() => {
  const r = __mfAll(".results .rows > .row").find(x => /Result at/.test(x.textContent));
  const box = e => { const b = e.getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height), x: Math.round(b.left), y: Math.round(b.top) }; };
  return { row: box(r), star: box(r.querySelector(".star")), thumbs: [...r.querySelectorAll(".icon:not(.star)")].map(box), jump: box(r.querySelector(".jump")),
    radius: getComputedStyle(r.querySelector(".star")).borderRadius, close: box(__mf(".close")), closeRadius: getComputedStyle(__mf(".close")).borderRadius,
    starBackground: getComputedStyle(r.querySelector(".star")).backgroundColor, closeFont: getComputedStyle(__mf(".close")).fontSize };
});
ok(geo.star.w === geo.star.h && geo.thumbs.every(t => t.w === t.h && t.w === geo.star.w) && geo.radius === "50%", "star and thumbs are circles of the same size (" + geo.star.w + "px)");
ok(geo.star.h < geo.row.h + 4 && geo.star.w < 40, "the circle is tight around the icon, not the row");
ok(geo.jump.w < 200, "the result button hugs its text instead of stretching: " + geo.jump.w + "px of a " + geo.row.w + "px row");
ok(geo.close.w === 28 && geo.close.h === 28 && geo.closeRadius === "50%", "header buttons are circles");
ok(geo.starBackground !== "rgb(255, 0, 0)" && geo.closeFont === "13px", "YouTube's page styles can't reach the panel (shadow DOM)");
await page.evaluate(() => { window.__rand = 0.99; }); await page.fill(".query", "long text"); await page.press(".query", "Enter"); await page.waitForTimeout(1800);
const wrap = await page.evaluate(() => {
  const row = __mfAll(".results .rows > .row").find(r => r.textContent.includes("beauty queen from a movie scene"));
  if (!row) return null;
  const d = row.querySelector(".jump > .desc"), j = row.querySelector(".jump").getBoundingClientRect(), t = row.querySelector(".icon:not(.star)").getBoundingClientRect();
  const range = document.createRange(); range.selectNodeContents(d);
  const top = e => Math.round(e.getBoundingClientRect().top);
  return { clipped: d.scrollWidth > d.clientWidth + 1, ellipsis: getComputedStyle(d).textOverflow === "ellipsis", lines: Math.round(range.getBoundingClientRect().height / parseFloat(getComputedStyle(d).lineHeight)),
    overlap: j.right > t.left, text: d.textContent, rowH: Math.round(row.getBoundingClientRect().height),
    tops: { row: top(row), jump: top(row.querySelector(".jump")), star: top(row.querySelector(".star")), up: top(row.querySelector(".vote.up")), down: top(row.querySelector(".vote.down")) },
    firstLineCenter: Math.round(range.getClientRects()[0].top + range.getClientRects()[0].height / 2), starCenter: Math.round(row.querySelector(".star").getBoundingClientRect().top + 15) };
});
console.log(JSON.stringify(wrap));
ok(wrap && !wrap.clipped && !wrap.ellipsis && wrap.text === "She describes a beauty queen from a movie scene", "the full description is in the DOM, not clipped or ellipsized");
ok(wrap && wrap.lines >= 2 && !wrap.overlap, "it wraps onto " + (wrap && wrap.lines) + " lines without running under the thumbs");
ok(wrap && wrap.rowH > 50 && [wrap.tops.star, wrap.tops.up, wrap.tops.down].every(t => t === wrap.tops.jump), "star and thumbs sit at the top of a tall row, level with the text: " + JSON.stringify(wrap && wrap.tops));
ok(wrap && Math.abs(wrap.firstLineCenter - wrap.starCenter) <= 2, "icons line up with the first line of text (centers " + (wrap && wrap.firstLineCenter) + " / " + (wrap && wrap.starCenter) + ")");
if (shots) {
  await page.screenshot({ path: shots + "/wrap.png", clip: { x: 540, y: 380, width: 360, height: 420 } });
  await page.hover(R + " .star"); await page.waitForTimeout(300);
  await page.screenshot({ path: shots + "/round.png", clip: { x: 540, y: 380, width: 360, height: 420 } });
}

// =============== K. leaving for the home page and coming back to the same video reads it again ===============
const sheetsBefore = await page.evaluate(() => window.__sheetCalls);
await page.evaluate(() => history.pushState({}, "", "/")); await page.waitForTimeout(1500);
await page.evaluate(() => { history.pushState({}, "", "/watch?v=ghi789"); document.dispatchEvent(new Event("yt-navigate-finish")); });
await until(() => __mf(".status")?.textContent === "Video ready", null, 10000).catch(() => {});
ok((await page.evaluate(() => window.__sheetCalls)) - sheetsBefore === 20 && (await page.evaluate(() => __mf(".status")?.textContent)) === "Video ready", "coming back to the same video after leaving reads it again (" + ((await page.evaluate(() => window.__sheetCalls)) - sheetsBefore) + " grids)");


// =============== E. close / reopen ===============
const shown = () => page.evaluate(() => __mf(".panel").getBoundingClientRect().width > 0);
await page.click(".close"); ok(!(await shown()), "close hides the panel");
await page.evaluate(() => window.__onMsg({ kind: "open-panel" })); await page.waitForTimeout(500);
ok(await shown(), "toolbar message reopens it");
ok(await page.evaluate(() => document.querySelector("moment-finder").shadowRoot.activeElement?.classList.contains("query")), "search box is focused after reopening");
await page.click(".collapse"); await page.click(".close"); await page.evaluate(() => window.__onMsg({ kind: "open-panel" })); await page.waitForTimeout(500);
ok(await page.evaluate(() => !__mf(".panel").classList.contains("is-collapsed")) && (await page.isVisible(".query")), "reopening also expands a collapsed panel");
ok(await page.evaluate(() => document.querySelectorAll("moment-finder").length === 1), "exactly one panel on the page");

console.log(failed ? `${failed} FAILED` : "ALL PASSED");
await browser.close();
process.exit(failed ? 1 : 0);
