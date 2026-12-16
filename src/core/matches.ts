import { EVIDENCE_SECONDS, RESURFACED_SCORE_FACTOR } from "../shared/config";
import type { Result } from "./session";
import { near } from "./time";

const text = (value: unknown): string | undefined => (typeof value === "string" ? value : undefined);

/**
 * Claude's JSON reply -> results. Tolerates prose around the JSON; anything malformed is dropped
 * rather than failing the whole search.
 */
export function parseMatches(reply: string): Result[] {
  const start = reply.indexOf("[");
  const end = reply.lastIndexOf("]");
  if (start < 0 || end < start) return [];
  let data: unknown;
  try {
    data = JSON.parse(reply.slice(start, end + 1));
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  return data.flatMap((item: unknown): Result[] => {
    if (typeof item !== "object" || item === null) return [];
    const r = item as Record<string, unknown>;
    const seconds = Number(r.seconds);
    if (!Number.isFinite(seconds) || seconds < 0) return [];
    const score = Number(r.score);
    return [{
      seconds: Math.round(seconds),
      source: text(r.source),
      quote: text(r.quote),
      score: Number.isFinite(score) ? score : 0,
      description: text(r.description),
    }];
  });
}

export interface Grounding {
  /** Times of real speech and real frames. */
  evidence: readonly number[];
  /** Hidden this search. */
  rejected: readonly number[];
  /** Allowed back but ranked lower. */
  back: readonly number[];
}

/** Matching is by meaning; this only checks each time sits near something real, then ranks. */
export const groundAndRank = (matches: readonly Result[], { evidence, rejected, back }: Grounding): Result[] =>
  matches
    .filter(m => !rejected.some(t => near(t, m.seconds)) && evidence.some(t => Math.abs(t - m.seconds) <= EVIDENCE_SECONDS))
    .map(m => (back.some(t => near(t, m.seconds)) ? { ...m, score: (m.score ?? 0) * RESURFACED_SCORE_FACTOR } : m))
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0));

/** Same times in the same order? */
export const sameTimes = (a: readonly Result[], b: readonly Result[]): boolean =>
  a.length === b.length && a.every((m, i) => m.seconds === b[i]?.seconds);
