// Reads a video's storyboard thumbnails into short visual notes, most useful parts first.
import { heatPoints } from "../core/heatmap";
import { percentRead } from "../core/progress";
import { byHeat, parseSpec, prioritize, spreadOrder, storyboardLength, type Sheet } from "../core/storyboard";
import { bracketTimes, near } from "../core/time";
import { sleep } from "../shared/async";
import { READ_WORKERS } from "../shared/config";
import { describeSheet } from "./claude";
import { readHeatChapters } from "./youtube/heatmap";
import { requestStoryboardSpec } from "./youtube/storyboard";
import { currentVideoId, pageShows } from "./youtube/video";

interface Note {
  /** First frame of the grid, used to keep notes in video order. */
  at: number;
  text: string;
}

export class VideoReader {
  done = 0;
  total = 0;
  finished = false;
  private readonly notes: Note[] = [];
  private queue: Sheet[] = [];
  private focus: number[] = [];
  private ranked = false;
  private stopped = false;
  /** Video length in seconds, from the storyboard. */
  private length = 0;

  constructor(
    private readonly videoId: string,
    private readonly onStatus: (text: string) => void,
  ) {}

  get percent(): number {
    return percentRead(this);
  }

  /** Reads everything. Rejects if a grid can't be described; either way `finished` ends up true. */
  async start(): Promise<void> {
    try {
      await this.run();
    } finally {
      this.finished = true;
    }
  }

  /** Stop reading (the user moved to another video). */
  stop(): void {
    this.stopped = true;
  }

  /** All notes so far, in video order. */
  notesText(): string {
    return [...this.notes].sort((a, b) => a.at - b.at).map(n => n.text).join("\n");
  }

  /** Read the grids showing these times next. */
  focusOn(times: readonly number[]): void {
    this.focus = [...times];
    this.queue = prioritize(this.queue, times);
  }

  /** Until there are notes near every one of these times (or nothing is left to read). */
  async waitForFrames(times: readonly number[]): Promise<void> {
    const covered = () => times.length > 0 && times.every(t => this.notes.some(n => bracketTimes(n.text).some(x => near(x, t))));
    while (!this.finished && !covered()) await sleep(200);
  }

  /** Until this much of the video has been read, or `cancelled` says to stop waiting. */
  async waitForPercent(percent: number, cancelled: () => boolean): Promise<void> {
    while (!cancelled() && this.percent < percent) await sleep(300);
  }

  private active(): boolean {
    return !this.stopped && currentVideoId() === this.videoId;
  }

  private status(text: string): void {
    if (this.active()) this.onStatus(text);
  }

  private async run(): Promise<void> {
    this.status("Reading video...");
    const spec = await requestStoryboardSpec(this.videoId);
    const sheets = spec ? parseSpec(spec) : [];
    if (!sheets.length) return this.status("No thumbnails; transcript only");
    this.queue = prioritize(spreadOrder(sheets), this.focus);
    this.total = sheets.length;
    this.length = storyboardLength(sheets);
    let failure: unknown;
    const worker = async () => {
      while (this.queue.length && failure === undefined && this.active()) {
        this.rankByReplays();
        const sheet = this.queue.shift();
        if (!sheet) break;
        try {
          this.notes.push({ at: sheet.first, text: await describeSheet(sheet) });
        } catch (error) {
          failure ??= error; // stop all workers; a later search starts a fresh reader
          return;
        }
        this.done++;
        this.status(`Reading video ${Math.round((100 * this.done) / this.total)}%`);
      }
    };
    await Promise.all(Array.from({ length: READ_WORKERS }, worker));
    if (failure !== undefined) throw failure;
    if (this.done === this.total) this.status("Video ready");
  }

  /**
   * Once the replay graph is on the page, go down the most replayed list; searched-for times still
   * go first. The length comes from the storyboard itself, which ads can't change.
   */
  private rankByReplays(): void {
    if (this.ranked || !pageShows(this.videoId)) return; // the graph may still be the last video's
    const points = heatPoints(readHeatChapters());
    if (!points.length || !(this.length > 0)) return;
    this.queue = prioritize(byHeat(this.queue, points, this.length), this.focus);
    this.ranked = true;
  }
}
