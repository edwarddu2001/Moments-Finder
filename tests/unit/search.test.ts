import assert from "node:assert/strict";
import { test } from "node:test";
import { groundAndRank, parseMatches, sameTimes } from "../../src/core/matches";
import { latestMark, nextMark, percentRead } from "../../src/core/progress";
import { findContent, parseSimilar } from "../../src/core/prompts";
import { favoritesFor, recallResults } from "../../src/core/recall";
import { chance, createResurfacer, ratedTimes } from "../../src/core/resurface";
import { createSession, noteFor, view, voteOf } from "../../src/core/session";

test("parseMatches tolerates prose and drops malformed items", () => {
  const reply = 'Here you go: [{"seconds": 29.4, "score": 90, "description": "x", "source": "said", "quote": "q"}, {"seconds": "bad"}, null, {"seconds": -1}, {"seconds": 40}] done';
  assert.deepEqual(parseMatches(reply), [
    { seconds: 29, score: 90, description: "x", source: "said", quote: "q" },
    { seconds: 40, score: 0, description: undefined, source: undefined, quote: undefined },
  ]);
  assert.deepEqual(parseMatches("no json here"), []);
  assert.deepEqual(parseMatches("[not json]"), []);
  assert.deepEqual(parseMatches('{"seconds": 1}'), []);
});

test("groundAndRank keeps grounded matches, hides rejected ones, demotes ones that came back", () => {
  const found = [{ seconds: 29, score: 50 }, { seconds: 200, score: 99 }, { seconds: 125, score: 70 }, { seconds: 40, score: 60 }];
  const evidence = [0, 29, 120];
  const seconds = (list: { seconds: number }[]) => list.map(m => m.seconds);
  assert.deepEqual(seconds(groundAndRank(found, { evidence, rejected: [], back: [] })), [125, 40, 29]); // 200 has no evidence nearby
  assert.deepEqual(seconds(groundAndRank(found, { evidence, rejected: [35], back: [] })), [125]); // 29 and 40 are within 10s of 35
  assert.deepEqual(seconds(groundAndRank(found, { evidence, rejected: [], back: [125] })), [40, 29, 125]); // 70 -> 35
  assert.equal(sameTimes([{ seconds: 1 }, { seconds: 2 }], [{ seconds: 1 }, { seconds: 2 }]), true);
  assert.equal(sameTimes([{ seconds: 1 }], [{ seconds: 1 }, { seconds: 2 }]), false);
});

test("wrong results come back 20% of the time, halving per strike, never below 4%", () => {
  assert.equal(chance(1), 0.2);
  assert.equal(chance(2), 0.1);
  assert.equal(chance(10), 0.04);
  const feedback = { q: { "29": false, "40": true, "51": false } };
  const strikes = { q: { "29": 2 } };
  assert.deepEqual(ratedTimes(feedback, "q", false), [29, 51]);
  let rolls = 0;
  const unlucky = createResurfacer(feedback, strikes, () => (rolls++, 0.15));
  assert.equal(unlucky.hidden("q", 29), true); // 0.15 >= 0.1 (two strikes)
  assert.equal(unlucky.hidden("q", 51), false); // 0.15 < 0.2 (one strike): comes back
  assert.equal(unlucky.comesBack("q", 51), true);
  assert.equal(unlucky.hidden("q", 40), false); // marked correct: never hidden
  unlucky.hidden("q", 29);
  assert.equal(rolls, 2, "one roll per time per search");
});

test("recall: thumbs-up first, then saved, minus hidden; ones that came back go last", () => {
  const saved = { q: [{ seconds: 29, description: "A" }, 40] }; // 40 is the old bare-seconds format
  const feedback = { q: { "100": true, "40": false } };
  const hiddenDice = createResurfacer(feedback, {}, () => 0.99);
  assert.deepEqual(recallResults("q", saved, feedback, hiddenDice), [{ seconds: 100, description: undefined }, { seconds: 29, description: "A" }]);
  const luckyDice = createResurfacer(feedback, {}, () => 0);
  assert.deepEqual(recallResults("q", saved, feedback, luckyDice).map(r => r.seconds), [100, 29, 40]);
  const favorites = [{ query: "q", seconds: 5, at: 1 }, { query: "q", seconds: 9, at: 2 }, { query: "other", seconds: 7, at: 3 }];
  assert.deepEqual(favoritesFor(favorites, "q").map(f => [f.seconds, f.favoriteOf]), [[9, "q"], [5, "q"]]);
});

test("view: favorites, a page of 5, and marked-wrong rows that stay", () => {
  const s = createSession({ videoId: "v", query: "q", rejected: [], back: [], pins: [{ seconds: 31, favoriteOf: "q" }] });
  s.matches = [10, 30, 50, 70, 90, 110, 130].map(seconds => ({ seconds }));
  let v = view(s);
  assert.deepEqual(v.list.map(r => r.seconds), [31, 10, 50, 70, 90, 110]); // 30 is the favorite at 31
  assert.equal(v.more, 1);
  const last = s.matches[6];
  assert.ok(last);
  s.votes.set(130, { result: last, prior: { feedback: undefined, strikes: undefined }, vote: "down" });
  v = view(s);
  assert.deepEqual(v.list.map(r => r.seconds), [31, 10, 50, 70, 90, 110, 130]);
  assert.equal(v.more, 0);
  assert.equal(voteOf(s, 135), "down");
  assert.equal(voteOf(s, 50), null);
});

test("noteFor explains an empty list", () => {
  const s = createSession({ videoId: "v", query: "q", rejected: [], back: [], pins: [] });
  assert.equal(noteFor(s), "Still reading the video...");
  s.final = true;
  assert.equal(noteFor(s), "No match found.");
  s.note = "Updated at 50% read";
  assert.equal(noteFor(s), "Updated at 50% read");
});

test("update marks: next to wait for, latest reached", () => {
  assert.equal(percentRead({ done: 3, total: 20, finished: false }), 15);
  assert.equal(percentRead({ done: 0, total: 0, finished: false }), 0);
  assert.equal(percentRead({ done: 3, total: 20, finished: true }), 100);
  assert.deepEqual([0, 5, 10, 25, 99].map(nextMark), [10, 10, 25, 35, 100]);
  assert.deepEqual([5, 12, 89, 100].map(latestMark), [0, 10, 75, 100]);
});

test("parseSimilar only accepts a clean index", () => {
  const earlier = ["a", "b", "c"];
  assert.equal(parseSimilar("2", earlier), "c");
  assert.equal(parseSimilar(" 0 ", earlier), "a");
  assert.equal(parseSimilar("-1", earlier), null);
  assert.equal(parseSimilar("7", earlier), null);
  assert.equal(parseSimilar("", earlier), null); // used to mean "the first one"
  assert.equal(parseSimilar("1.", earlier), null);
});

test("findContent puts the cached transcript first and fills empty parts", () => {
  const [transcript, rest] = findContent({ transcript: "", notes: "[0] note", lessons: [{ id: "v", query: "q", seconds: 3, good: false }], rejected: [], query: "the moment" });
  assert.deepEqual(transcript, { type: "text", text: "<transcript>\nunavailable\n</transcript>", cache_control: { type: "ephemeral" } });
  assert.equal(rest?.type, "text");
  assert.equal(
    rest?.type === "text" && rest.text,
    '<visual_notes>\n[0] note\n</visual_notes>\n<rated_examples>\n"q" -> WRONG (saved: n/a)\n</rated_examples>\nAlready marked wrong for this search (seconds): none\nMoment: the moment',
  );
});
