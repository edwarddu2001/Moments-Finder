// One search = one session. It holds everything on screen, so live updates, paging and ratings
// all work from the same state.
import { PAGE_SIZE } from "../shared/config";
import { near } from "./time";

export interface Result {
  seconds: number;
  description?: string | undefined;
  source?: string | undefined;
  quote?: string | undefined;
  score?: number | undefined;
  /** The prompt this result is a favorite under, if it is one. */
  favoriteOf?: string | null | undefined;
}

export type Vote = "up" | "down";

/** What was stored for a time before the user rated it, so an undo can put exactly that back. */
export interface StoredRating {
  feedback: boolean | undefined;
  strikes: number | undefined;
}

export interface VoteEntry {
  result: Result;
  prior: StoredRating;
  vote?: Vote;
}

export interface Session {
  readonly videoId: string;
  readonly query: string;
  /** Marked wrong in earlier searches and hidden this time. */
  readonly rejected: readonly number[];
  /** Marked wrong in earlier searches but allowed back this time, ranked lower. */
  readonly back: readonly number[];
  /** Favorites, always on top. */
  pins: Result[];
  /** Search results, most likely first. */
  matches: Result[];
  /** How many results are paged in. */
  visible: number;
  /** Times already on screen once (they don't animate in again). */
  seen: Set<number>;
  /** What the user marked during this search. */
  votes: Map<number, VoteEntry>;
  /** What the last "None are right?" marked, so Cancel can undo it. */
  lastNoneRight: Result[];
  adding: boolean;
  draft: string;
  /** The whole video has been searched. */
  final: boolean;
  note: string;
}

export function createSession(init: Pick<Session, "videoId" | "query" | "rejected" | "back" | "pins">): Session {
  return {
    ...init,
    matches: [],
    visible: PAGE_SIZE,
    seen: new Set(),
    votes: new Map(),
    lastNoneRight: [],
    adding: false,
    draft: "",
    final: false,
    note: "",
  };
}

/** Results that aren't already shown as favorites. */
export const others = (s: Session): Result[] => s.matches.filter(m => !s.pins.some(p => near(p.seconds, m.seconds)));

export const voteEntry = (s: Session, seconds: number): VoteEntry | undefined =>
  [...s.votes.values()].find(v => near(v.result.seconds, seconds));

export const voteOf = (s: Session, seconds: number): Vote | null => voteEntry(s, seconds)?.vote ?? null;

/**
 * What is on screen: favorites, the current page of results, and anything marked wrong. Marked-wrong
 * results stay (dimmed) even through live updates, so they can be undone.
 */
export function view(s: Session): { list: Result[]; page: Result[]; more: number } {
  const rest = others(s);
  const page = rest.slice(0, s.visible);
  const kept = [...s.votes.values()]
    .filter(v => v.vote === "down" && !page.some(m => near(m.seconds, v.result.seconds)) && !s.pins.some(p => near(p.seconds, v.result.seconds)))
    .map(v => v.result);
  const more = rest.slice(s.visible).filter(m => !kept.some(k => near(k.seconds, m.seconds))).length;
  return { list: [...s.pins, ...page, ...kept], page, more };
}

/** The line above the results. */
export function noteFor(s: Session): string {
  if (view(s).list.length || s.note) return s.note;
  return s.final ? "No match found." : "Still reading the video...";
}
