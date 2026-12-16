// What the user can do to results. Each action updates the session and storage together.
import { type Result, type Session, type Vote, view, voteEntry, voteOf } from "../core/session";
import { parseTime } from "../core/time";
import { describeAt, type TranscriptLine } from "../core/transcript";
import { NONE_RIGHT_LESSONS } from "../shared/config";
import * as store from "./store";
import { videoDuration } from "./youtube/video";

/** Star or unstar. Returns whether it is now a favorite. */
export async function toggleFavorite(s: Session, r: Result): Promise<boolean> {
  const on = !r.favoriteOf;
  await store.setFavorite(s.videoId, on ? s.query : (r.favoriteOf ?? s.query), r, on);
  r.favoriteOf = on ? s.query : null;
  s.pins = on ? [r, ...s.pins] : s.pins.filter(p => p !== r);
  return on;
}

/** Mark up, down, or back to unmarked (null). Unmarking restores exactly what was stored before. */
export async function vote(s: Session, r: Result, next: Vote | null, { lesson = true } = {}): Promise<void> {
  const existing = voteEntry(s, r.seconds);
  if ((existing?.vote ?? null) === next) return;
  const entry = existing ?? { result: r, prior: await store.snapshot(s.videoId, s.query, r.seconds) };
  if (next === null) {
    await store.restore(s.videoId, s.query, entry.result.seconds, entry.prior);
    s.votes.delete(entry.result.seconds);
  } else {
    await store.rate(s.videoId, s.query, entry.result, next === "up", { lesson });
    entry.vote = next;
    s.votes.set(entry.result.seconds, entry);
  }
  if (next === "down" && r.favoriteOf) { // a wrong answer is no longer a favorite
    await store.setFavorite(s.videoId, r.favoriteOf, r, false);
    r.favoriteOf = null;
    s.pins = s.pins.filter(p => p !== r);
  }
}

/** Clicking a thumb toggles it. */
export const toggleVote = (s: Session, r: Result, kind: Vote): Promise<void> =>
  vote(s, r, voteOf(s, r.seconds) === kind ? null : kind);

/** Mark everything on the page as wrong (it stays visible and can be undone), then ask for the right time. */
export async function noneRight(s: Session): Promise<string> {
  const targets = view(s).page.filter(m => voteOf(s, m.seconds) === null);
  for (const [i, m] of targets.entries()) await vote(s, m, "down", { lesson: i < NONE_RIGHT_LESSONS });
  s.lastNoneRight = targets;
  s.adding = true;
  return targets.length ? "Marked all as wrong. Know the right time?" : "Know the right time?";
}

function closeAddTime(s: Session): void {
  s.adding = false;
  s.draft = "";
  s.lastNoneRight = [];
}

/** Close the box and keep the marks. */
export const skipAddTime = (s: Session): void => closeAddTime(s);

/** Close the box and undo what "None are right?" marked. */
export async function cancelNoneRight(s: Session): Promise<void> {
  for (const m of s.lastNoneRight) await vote(s, m, null);
  closeAddTime(s);
}

/** Save a time the user found as a favorite. Returns an error to show, or null on success. */
export async function addTime(s: Session, text: string, transcript: readonly TranscriptLine[]): Promise<string | null> {
  const seconds = parseTime(text);
  if (seconds === null) return "Use a time like 1:23 or 83";
  const length = videoDuration();
  if (Number.isFinite(length) && seconds > length) return "That is past the end of the video";
  const r: Result = { seconds, description: describeAt(transcript, seconds) };
  await store.setFavorite(s.videoId, s.query, r, true);
  r.favoriteOf = s.query;
  s.pins = [r, ...s.pins.filter(p => p.seconds !== seconds)];
  closeAddTime(s);
  return null;
}
