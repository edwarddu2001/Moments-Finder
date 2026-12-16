import { RESURFACE } from "../shared/config";

/** prompt -> seconds -> true (correct) / false (wrong). */
export type Feedback = Record<string, Record<string, boolean>>;
/** prompt -> seconds -> how many times it was marked wrong. */
export type Strikes = Record<string, Record<string, number>>;

/** Chance a result marked wrong comes back in a later search. */
export const chance = (strikes: number): number => Math.max(RESURFACE.floor, RESURFACE.base / strikes);

export const ratedTimes = (feedback: Feedback, prompt: string, good: boolean): number[] =>
  Object.entries(feedback[prompt] ?? {}).filter(([, g]) => g === good).map(([t]) => Number(t));

/**
 * One coin flip per (prompt, time), made once per search: hidden most of the time, sometimes back.
 */
export function createResurfacer(feedback: Feedback, strikes: Strikes, random: () => number = Math.random) {
  const coin = new Map<string, boolean>();
  const hidden = (prompt: string, seconds: number): boolean => {
    if (!ratedTimes(feedback, prompt, false).includes(seconds)) return false;
    const key = `${prompt}|${seconds}`;
    let result = coin.get(key);
    if (result === undefined) {
      result = random() >= chance(strikes[prompt]?.[seconds] || 1);
      coin.set(key, result);
    }
    return result;
  };
  const comesBack = (prompt: string, seconds: number): boolean =>
    ratedTimes(feedback, prompt, false).includes(seconds) && !hidden(prompt, seconds);
  return { hidden, comesBack };
}

export type Resurfacer = ReturnType<typeof createResurfacer>;
