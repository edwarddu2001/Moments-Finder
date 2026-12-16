// Everything saved per video, in chrome.storage.local. The keys are unchanged from earlier versions,
// so existing favorites and ratings carry over. Writes are queued so they never interleave.
import type { Favorite, Lesson, SavedResults } from "../core/recall";
import type { Feedback, Strikes } from "../core/resurface";
import type { Result, StoredRating } from "../core/session";
import { createQueue } from "../shared/async";
import { LESSON_LIMIT } from "../shared/config";

const KEYS = {
  saved: (id: string) => `t:${id}`,
  feedback: (id: string) => `fb:${id}`,
  strikes: (id: string) => `no:${id}`,
  favorites: (id: string) => `one:${id}`,
  lessons: "lessons",
} as const;

export interface VideoRecords {
  saved: SavedResults;
  feedback: Feedback;
  strikes: Strikes;
  favorites: Favorite[];
}

const queue = createQueue();

async function read<T>(key: string, fallback: T): Promise<T> {
  const got = await chrome.storage.local.get(key);
  return (got[key] as T | undefined) ?? fallback;
}

export async function loadVideo(id: string): Promise<VideoRecords> {
  const keys = [KEYS.saved(id), KEYS.feedback(id), KEYS.strikes(id), KEYS.favorites(id)];
  const got = await chrome.storage.local.get(keys);
  return {
    saved: (got[KEYS.saved(id)] as SavedResults | undefined) ?? {},
    feedback: (got[KEYS.feedback(id)] as Feedback | undefined) ?? {},
    strikes: (got[KEYS.strikes(id)] as Strikes | undefined) ?? {},
    favorites: (got[KEYS.favorites(id)] as Favorite[] | undefined) ?? [],
  };
}

export const loadLessons = (): Promise<Lesson[]> => read<Lesson[]>(KEYS.lessons, []);

/** Remember a full search's results for repeat searches. */
export const saveResults = (id: string, query: string, results: readonly Result[]): Promise<void> =>
  queue(async () => {
    const saved = await read<SavedResults>(KEYS.saved(id), {});
    saved[query] = results.map(({ seconds, description }) => ({ seconds, description }));
    await chrome.storage.local.set({ [KEYS.saved(id)]: saved });
  });

/** Mark correct or wrong. Correct forgives earlier strikes; wrong adds one. */
async function rateNow(id: string, query: string, result: Result, good: boolean, lesson: boolean): Promise<void> {
  const feedback = await read<Feedback>(KEYS.feedback(id), {});
  const strikes = await read<Strikes>(KEYS.strikes(id), {});
  (feedback[query] ??= {})[result.seconds] = good;
  if (good) {
    if (strikes[query]) delete strikes[query][result.seconds];
  } else {
    const forQuery = (strikes[query] ??= {});
    forQuery[result.seconds] = (forQuery[result.seconds] ?? 0) + 1;
  }
  const lessons = (await loadLessons()).filter(l => !(l.id === id && l.query === query && l.seconds === result.seconds));
  if (lesson) lessons.push({ id, query, seconds: result.seconds, good, source: result.source, quote: result.quote });
  await chrome.storage.local.set({
    [KEYS.feedback(id)]: feedback,
    [KEYS.strikes(id)]: strikes,
    [KEYS.lessons]: lessons.slice(-LESSON_LIMIT),
  });
}

export const rate = (id: string, query: string, result: Result, good: boolean, { lesson = true } = {}): Promise<void> =>
  queue(() => rateNow(id, query, result, good, lesson));

/** Star or unstar a (prompt, time) pair. Starring also counts as "correct". */
export const setFavorite = (id: string, query: string, result: Result, on: boolean): Promise<void> =>
  queue(async () => {
    const favorites = (await read<Favorite[]>(KEYS.favorites(id), [])).filter(f => !(f.query === query && f.seconds === result.seconds));
    if (on) favorites.push({ query, seconds: result.seconds, description: result.description, at: Date.now() });
    await chrome.storage.local.set({ [KEYS.favorites(id)]: favorites });
    if (on) await rateNow(id, query, result, true, true);
  });

/** What is stored for a time right now (taken before rating, for undo). */
export const snapshot = (id: string, query: string, seconds: number): Promise<StoredRating> =>
  queue(async () => {
    const feedback = await read<Feedback>(KEYS.feedback(id), {});
    const strikes = await read<Strikes>(KEYS.strikes(id), {});
    return { feedback: feedback[query]?.[seconds], strikes: strikes[query]?.[seconds] };
  });

/** Put back exactly what a snapshot recorded, and drop the example that rating created. */
export const restore = (id: string, query: string, seconds: number, prior: StoredRating): Promise<void> =>
  queue(async () => {
    const feedback = await read<Feedback>(KEYS.feedback(id), {});
    const strikes = await read<Strikes>(KEYS.strikes(id), {});
    const put = <T>(record: Record<string, Record<string, T>>, value: T | undefined) => {
      if (value === undefined) {
        if (record[query]) delete record[query][seconds];
      } else {
        (record[query] ??= {})[seconds] = value;
      }
    };
    put(feedback, prior.feedback);
    put(strikes, prior.strikes);
    const lessons = (await loadLessons()).filter(l => !(l.id === id && l.query === query && l.seconds === seconds));
    await chrome.storage.local.set({ [KEYS.feedback(id)]: feedback, [KEYS.strikes(id)]: strikes, [KEYS.lessons]: lessons });
  });
