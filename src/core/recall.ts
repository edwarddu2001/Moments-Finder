// What is remembered between searches, and how a repeat search is answered from it.
import { ratedTimes, type Feedback, type Resurfacer } from "./resurface";
import type { Result } from "./session";
import { unique } from "./text";

type SavedEntry = { seconds: number; description?: string | undefined } | number;
/** prompt -> results remembered from a full search (older versions stored bare seconds). */
export type SavedResults = Record<string, SavedEntry[]>;

/** A (prompt, time) pair the user starred or added. Pairs can overlap in both directions. */
export interface Favorite {
  query: string;
  seconds: number;
  description?: string | undefined;
  at: number;
}

/** A past rating, sent to Claude as an example. */
export interface Lesson {
  id: string;
  query: string;
  seconds: number;
  good: boolean;
  source?: string | undefined;
  quote?: string | undefined;
}

const secondsOf = (entry: SavedEntry): number => (typeof entry === "number" ? entry : entry.seconds);
const descriptionOf = (entry: SavedEntry): string | undefined => (typeof entry === "number" ? undefined : entry.description);

/** Repeat search: thumbs-up times first, then saved ones, minus hidden ones; ones that came back go last. */
export function recallResults(prompt: string, saved: SavedResults, feedback: Feedback, dice: Resurfacer): Result[] {
  const entries = saved[prompt] ?? [];
  return unique([...ratedTimes(feedback, prompt, true), ...entries.map(secondsOf)])
    .filter(seconds => !dice.hidden(prompt, seconds))
    .map(seconds => ({ seconds, description: descriptionOf(entries.find(e => secondsOf(e) === seconds) ?? seconds) }))
    .sort((a, b) => Number(dice.comesBack(prompt, a.seconds)) - Number(dice.comesBack(prompt, b.seconds)));
}

/** Favorites under a prompt, newest first. */
export const favoritesFor = (favorites: readonly Favorite[], prompt: string): Result[] =>
  favorites
    .filter(f => f.query === prompt)
    .sort((a, b) => b.at - a.at)
    .map(f => ({ seconds: f.seconds, description: f.description, favoriteOf: f.query }));
