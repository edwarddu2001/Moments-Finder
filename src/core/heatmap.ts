/** One chapter's slice of YouTube's "most replayed" graph, as read from the page. */
export interface HeatChapter {
  /** Position and width of the chapter along the seek bar, in any consistent unit. */
  left: number;
  width: number;
  /** The SVG path: points "x,y" with x in 0..1000 across the chapter and y 0 (hot) .. 100 (cold). */
  path: string;
}

/** The graph as [fraction of the whole video, heat 0..100] points, without the intro spike. */
export function heatPoints(chapters: readonly HeatChapter[]): [number, number][] {
  const total = Math.max(0, ...chapters.map(c => c.left + c.width));
  if (!total) return [];
  return chapters
    .flatMap(c => (c.path.match(/[\d.]+,[\d.]+/g) ?? []).map(pair => {
      const [x = 0, y = 0] = pair.split(",").map(Number);
      return [(c.left + (x / 1000) * c.width) / total, 100 - y] as [number, number];
    }))
    .filter(([at]) => at > 0.02 && at <= 1);
}
