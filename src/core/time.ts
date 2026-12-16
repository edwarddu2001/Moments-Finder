import { SAME_MOMENT_SECONDS } from "../shared/config";

/** Two times this close are the same moment. */
export const near = (a: number, b: number): boolean => Math.abs(a - b) <= SAME_MOMENT_SECONDS;

/** 83 -> "1:23", 3723 -> "1:02:03". */
export const clock = (seconds: number): string =>
  new Date(seconds * 1000).toISOString().slice(11, 19).replace(/^00:0?|^0/, "");

/** A transcript timestamp ("1:23" or "1:02:03") -> seconds, or null. */
export function parseClock(text: string): number | null {
  const m = text.trim().match(/^(?:(\d+):)?(\d+):(\d\d)$/);
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) : null;
}

/** What a user types: "1:23", "1:02:03", "83", "83s" or "1m23s" -> seconds, or null. */
export function parseTime(text: string): number | null {
  const t = text.trim().toLowerCase().replace(/\s+/g, "");
  const colon = t.match(/^(?:(\d+):)?(\d+):([0-5]?\d)$/);
  if (colon) return Number(colon[1] ?? 0) * 3600 + Number(colon[2]) * 60 + Number(colon[3]);
  const units = t.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/);
  if (!units || !t) return null;
  return Number(units[1] ?? 0) * 3600 + Number(units[2] ?? 0) * 60 + Number(units[3] ?? 0);
}

/** Every "[123]" time stamped into a block of notes. */
export const bracketTimes = (text: string): number[] => [...text.matchAll(/\[(\d+)\]/g)].map(m => Number(m[1]));
