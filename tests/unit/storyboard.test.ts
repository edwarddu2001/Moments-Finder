import assert from "node:assert/strict";
import { test } from "node:test";
import { heatPoints } from "../../src/core/heatmap";
import { byHeat, covers, parseSpec, prioritize, spreadOrder, storyboardLength } from "../../src/core/storyboard";

// Same shape as a real spec read from YouTube (4 levels, last one 320x180 in 3x3 grids every 2s).
const REAL_SHAPE =
  "https://i.ytimg.com/sb/dQw4w9WgXcQ/storyboard3_L$L/$N.jpg?sqp=abc|48#27#100#10#10#0#default#rs$1|80#45#108#10#10#2000#M$M#s1|160#90#108#5#5#2000#M$M#s2|320#180#108#3#3#2000#M$M#s3";

test("parseSpec builds one URL per grid from the sharpest level", () => {
  const sheets = parseSpec(REAL_SHAPE);
  assert.equal(sheets.length, 12); // 108 frames / 9 per grid
  assert.deepEqual(sheets[0], {
    url: "https://i.ytimg.com/sb/dQw4w9WgXcQ/storyboard3_L3/M0.jpg?sqp=abc&sigh=s3",
    w: 320, h: 180, cols: 3, rows: 3, count: 108, first: 0, step: 2,
  });
  assert.equal(sheets[11]?.url, "https://i.ytimg.com/sb/dQw4w9WgXcQ/storyboard3_L3/M11.jpg?sqp=abc&sigh=s3");
  assert.equal(sheets[11]?.first, 99);
  assert.equal(storyboardLength(sheets), 216);
});

test("parseSpec rejects anything malformed instead of guessing", () => {
  assert.deepEqual(parseSpec(""), []);
  assert.deepEqual(parseSpec("https://x|bad"), []);
  assert.deepEqual(parseSpec("https://x|160#90#25#5#5#0#M$M#s"), []); // no interval
  assert.deepEqual(parseSpec("https://x|160#90#abc#5#5#1000#M$M#s"), []);
  assert.equal(storyboardLength([]), 0);
});

test("covers knows which grid shows a time", () => {
  const [first, second] = parseSpec(REAL_SHAPE);
  assert.ok(first && second);
  assert.equal(covers(first, 0), true);
  assert.equal(covers(first, 17.9), true);
  assert.equal(covers(first, 18), false);
  assert.equal(covers(second, 18), true);
});

test("spreadOrder reads 0, 1/2, 1/4, 3/4, ...", () => {
  assert.deepEqual(spreadOrder([0, 1, 2, 3, 4, 5, 6, 7]), [0, 4, 2, 6, 1, 5, 3, 7]);
  assert.deepEqual(spreadOrder([]), []);
});

test("byHeat reads the most replayed grids first; prioritize moves wanted times ahead, keeping order", () => {
  const sheets = parseSpec("https://x|160#90#75#5#5#10000#M$M#s"); // 3 grids of 250s
  const order = byHeat(sheets, [[0.9, 80], [0.1, 20]], 750).map(s => s.first);
  assert.deepEqual(order, [50, 0, 25]);
  assert.deepEqual(prioritize(byHeat(sheets, [[0.9, 80], [0.1, 20]], 750), [300]).map(s => s.first), [25, 50, 0]);
  assert.deepEqual(prioritize(sheets, []).map(s => s.first), [0, 25, 50]);
});

test("heatPoints maps each chapter's graph onto the whole video and drops the intro spike", () => {
  const points = heatPoints([
    { left: 0, width: 50, path: "M 0,100 L 500,0 L 1000,50" },
    { left: 50, width: 50, path: "M 0,50 L 1000,100" },
  ]);
  assert.deepEqual(points, [[0.25, 100], [0.5, 50], [0.5, 50], [1, 0]]);
  assert.deepEqual(heatPoints([]), []);
});
