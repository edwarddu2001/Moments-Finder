// YouTube's "most replayed" graph above the seek bar, one SVG per chapter.
import type { HeatChapter } from "../../core/heatmap";

export const readHeatChapters = (): HeatChapter[] =>
  [...document.querySelectorAll<HTMLElement>(".ytp-heat-map-chapter")].map(chapter => ({
    left: parseFloat(chapter.style.left) || 0,
    width: parseFloat(chapter.style.width) || 0,
    path: chapter.querySelector(".ytp-heat-map-path")?.getAttribute("d") ?? "",
  }));
