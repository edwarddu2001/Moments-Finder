import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeQuery, unique } from "../../src/core/text";
import { bracketTimes, clock, near, parseClock, parseTime } from "../../src/core/time";
import { describeAt, formatTranscript } from "../../src/core/transcript";

test("clock formats seconds like YouTube", () => {
  assert.equal(clock(0), "0:00");
  assert.equal(clock(29), "0:29");
  assert.equal(clock(83), "1:23");
  assert.equal(clock(600), "10:00");
  assert.equal(clock(3723), "1:02:03");
});

test("parseClock reads transcript timestamps", () => {
  assert.equal(parseClock("1:23"), 83);
  assert.equal(parseClock(" 3:20 "), 200);
  assert.equal(parseClock("1:02:03"), 3723);
  assert.equal(parseClock("0:00"), 0);
  assert.equal(parseClock("3:233 minutes"), null);
  assert.equal(parseClock(""), null);
});

test("parseTime accepts the ways people type a time", () => {
  for (const [input, seconds] of [["1:23", 83], ["1:02:03", 3723], ["83", 83], ["83s", 83], ["1m23s", 83], ["1h", 3600], ["1 : 23", 83], ["0", 0]] as const) {
    assert.equal(parseTime(input), seconds, input);
  }
  for (const input of ["abc", "", "1:75", "h", "1:2:3:4"]) assert.equal(parseTime(input), null, input);
});

test("near treats times within 10s as the same moment", () => {
  assert.equal(near(0, 10), true);
  assert.equal(near(0, 11), false);
  assert.equal(near(40, 29), false);
});

test("bracketTimes finds every [seconds] stamp", () => {
  assert.deepEqual(bracketTimes("[0] intro\n[29] (seen) a girl\nno stamp\n[120] chorus"), [0, 29, 120]);
});

test("normalizeQuery ignores case and punctuation but keeps any language", () => {
  assert.equal(normalizeQuery("  When He DROPS his phone!! "), "when he drops his phone");
  assert.equal(normalizeQuery("Café — scène"), "café scène");
  assert.equal(normalizeQuery("?!"), "");
  assert.deepEqual(unique([3, 1, 3, 2, 1]), [3, 1, 2]);
});

test("describeAt uses what was said at or just before the time", () => {
  const lines = [{ seconds: 10, words: "one two three four five six seven eight nine ten" }, { seconds: 29, words: "she was more like a beauty queen" }];
  assert.equal(describeAt(lines, 83), "she was more like a beauty queen");
  assert.equal(describeAt(lines, 29), "she was more like a beauty queen");
  assert.equal(describeAt(lines, 15), "one two three four five six seven eight");
  assert.equal(describeAt(lines, 5), "Added by you");
  assert.equal(formatTranscript(lines.slice(1)), "[29] she was more like a beauty queen");
});
