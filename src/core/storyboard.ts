// YouTube's storyboard: the grids of preview thumbnails shown when hovering the seek bar.

/** One grid image of thumbnails. Frame i of the grid shows time (first + i) * step. */
export interface Sheet {
  url: string;
  w: number;
  h: number;
  cols: number;
  rows: number;
  count: number;
  first: number;
  step: number;
}

/**
 * Spec format: baseUrl|w#h#count#cols#rows#intervalMs#name#sigh|... with one entry per quality
 * level. The last level is the sharpest. Returns [] for anything malformed.
 */
export function parseSpec(spec: string): Sheet[] {
  const [base, ...levels] = spec.split("|");
  const level = levels.length - 1;
  const fields = levels[level]?.split("#");
  if (!base || !fields || fields.length < 8) return [];
  const [w, h, count, cols, rows, intervalMs, name = "", sigh = ""] = fields;
  const size = { w: Number(w), h: Number(h), count: Number(count), cols: Number(cols), rows: Number(rows), step: Number(intervalMs) / 1000 };
  if (!Object.values(size).every(n => Number.isFinite(n) && n > 0)) return [];
  const perSheet = size.cols * size.rows;
  return Array.from({ length: Math.ceil(size.count / perSheet) }, (_, n) => ({
    url: base.replace("$L", String(level)).replace("$N", name).replace("$M", String(n)) + "&sigh=" + sigh,
    w: size.w, h: size.h, cols: size.cols, rows: size.rows, count: size.count,
    first: n * perSheet,
    step: size.step,
  }));
}

/** Seconds covered by all the frames: the video's length, give or take one frame. */
export const storyboardLength = (sheets: readonly Sheet[]): number => (sheets[0] ? sheets[0].count * sheets[0].step : 0);

/** Does this grid show the given time? */
export const covers = (sheet: Sheet, seconds: number): boolean =>
  seconds >= sheet.first * sheet.step && seconds < (sheet.first + sheet.cols * sheet.rows) * sheet.step;

/** Spread-out reading order (0, 1/2, 1/4, 3/4, ...), used when there is no replay graph. */
export function spreadOrder<T>(items: readonly T[]): T[] {
  const reversed = (n: number) => parseInt(n.toString(2).padStart(16, "0").split("").reverse().join(""), 2);
  return items.map((item, i) => ({ item, key: reversed(i) })).sort((a, b) => a.key - b.key).map(x => x.item);
}

/** Most replayed first. points: [fraction of the video, heat]. */
export function byHeat(sheets: readonly Sheet[], points: readonly (readonly [number, number])[], duration: number): Sheet[] {
  const heat = (sheet: Sheet) =>
    Math.max(0, ...points.filter(([at]) => covers(sheet, at * duration)).map(([, value]) => value));
  return [...sheets].sort((a, b) => heat(b) - heat(a));
}

/** Grids showing any of these times first; otherwise the order is kept. */
export const prioritize = (sheets: readonly Sheet[], times: readonly number[]): Sheet[] => {
  const wanted = (sheet: Sheet) => (times.some(t => covers(sheet, t)) ? 1 : 0);
  return [...sheets].sort((a, b) => wanted(b) - wanted(a));
};
