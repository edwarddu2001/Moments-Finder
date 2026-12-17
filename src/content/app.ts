// The open video and the search pipeline.
import { sameTimes } from "../core/matches";
import { latestMark, nextMark } from "../core/progress";
import { favoritesFor, recallResults } from "../core/recall";
import { createResurfacer, ratedTimes } from "../core/resurface";
import { createSession, type Result } from "../core/session";
import { normalizeQuery, unique } from "../core/text";
import type { TranscriptLine } from "../core/transcript";
import { errorMessage } from "../shared/async";
import { MODELS, SAVE_FROM_PERCENT } from "../shared/config";
import { findMoments, findSimilarPrompt } from "./claude";
import { VideoReader } from "./reader";
import { ResultsController } from "./results-controller";
import * as store from "./store";
import type { Panel } from "./ui/panel";
import { grabTranscript } from "./youtube/transcript";
import { currentVideoId } from "./youtube/video";

export class App {
  private loadedId: string | null = null;
  private reader: VideoReader | null = null;
  private transcript: Promise<TranscriptLine[]> = Promise.resolve([]);
  /** Bumped by every search; an older search stops as soon as it notices. */
  private turn = 0;
  private readonly results: ResultsController;

  constructor(private readonly panel: Panel) {
    this.results = new ResultsController(panel, () => this.transcript);
  }

  /** Follows the open video: starts reading a new one, and stops when leaving a video. Safe to call often. */
  load(): void {
    const id = currentVideoId();
    if (id === this.loadedId) return;
    this.loadedId = id;
    this.reader?.stop();
    this.reader = null;
    this.transcript = Promise.resolve([]);
    this.panel.clearResults();
    if (!id) {
      this.panel.setStatus("Moment Finder"); // not on a video; coming back reads it again
      return;
    }
    this.transcript = grabTranscript(id).catch(() => []);
    const reader = (this.reader = new VideoReader(id, text => this.panel.setStatus(text)));
    reader.start().catch(error => {
      if (this.reader !== reader) return;
      this.loadedId = null; // the next search starts a fresh reader
      this.panel.setStatus(errorMessage(error));
    });
  }

  async search(text: string, fresh: boolean): Promise<void> {
    const query = normalizeQuery(text);
    const videoId = currentVideoId();
    if (!query || !videoId) return;
    const turn = ++this.turn;
    const stale = () => turn !== this.turn || currentVideoId() !== videoId;
    this.panel.pulseQuery();
    try {
      const { saved, feedback, strikes, favorites } = await store.loadVideo(videoId);
      // Results marked wrong before: hidden most of the time, sometimes back (ranked lower).
      const dice = createResurfacer(feedback, strikes);
      const wrong = ratedTimes(feedback, query, false);
      const rejected = wrong.filter(t => dice.hidden(query, t));
      const back = wrong.filter(t => dice.comesBack(query, t));
      const recall = (prompt: string) => recallResults(prompt, saved, feedback, dice);

      // Has this moment been searched before, in these or other words?
      let prompt: string | null = recall(query).length || favorites.some(f => f.query === query) ? query : null;
      if (!prompt) {
        this.panel.say("Checking saved searches...");
        prompt = await findSimilarPrompt(query, unique([...Object.keys(saved), ...Object.keys(feedback), ...favorites.map(f => f.query)]));
        if (stale()) return;
      }
      // Favorites for that prompt go on top, newest first, even on Shift+Enter.
      const pins = prompt ? favoritesFor(favorites, prompt) : [];
      const s = createSession({ videoId, query, rejected, back, pins });
      const remembered = !fresh && prompt ? recall(prompt) : []; // Shift+Enter skips saved results
      if (remembered.length || (!fresh && pins.length)) {
        s.matches = remembered;
        s.final = true;
        return this.results.show(s, `Saved from "${prompt}". Shift+Enter searches again.`);
      }

      this.load();
      const reader = this.reader;
      if (!reader) return;
      this.panel.say("Searching...");
      const transcript = await this.transcript;
      if (stale()) return;
      const lookup = (model?: string): Promise<Result[]> =>
        findMoments({ query, transcript, notes: reader.notesText(), rejected, back, ...(model ? { model } : {}) });

      // 1. Speech first: it is available at once.
      let first: Result[] = [];
      if (transcript.length) {
        first = await lookup();
        if (stale()) return;
        s.matches = first;
        reader.focusOn(first.map(m => m.seconds));
        this.results.show(s, first.length || pins.length ? "Checking visuals..." : "Nothing said matches. Checking visuals...");
      }

      // 2. Confirm those against the frames around them.
      if (first.length) {
        await reader.waitForFrames(first.map(m => m.seconds));
        if (stale()) return;
        const refined = await lookup();
        if (stale()) return;
        if (refined.length) s.matches = refined;
        this.results.show(s, "");
      }

      // 3. Refresh as more of the video is read. Matches already found are never discarded.
      let at = reader.percent;
      let lastRead = reader.done;
      if (!first.length && at === 100) at = 99; // nothing has run yet and the video is already read: search once
      while (at < 100) {
        await reader.waitForPercent(nextMark(at), stale);
        if (stale()) return;
        const mark = latestMark(reader.percent);
        at = mark;
        if (reader.done === lastRead && mark < 100) continue; // no new frames since the last search
        lastRead = reader.done;
        let found: Result[];
        try {
          found = await lookup();
          if (!found.length && mark === 100 && !s.matches.length) found = await lookup(MODELS.strong); // last chance
        } catch (error) {
          if (stale()) return;
          s.final = true;
          return this.results.show(s, `Couldn't update: ${errorMessage(error)}`); // keep what was found
        }
        if (stale()) return;
        const changed = !sameTimes(found, s.matches);
        if (found.length) s.matches = found;
        s.final = mark === 100;
        if (changed || s.final) {
          this.results.show(s, mark < 100 ? `Updated at ${mark}% read` : changed ? "Updated: whole video read" : "Whole video read");
        }
        if (s.matches.length && mark >= SAVE_FROM_PERCENT) await store.saveResults(videoId, query, s.matches);
      }
      if (!s.final) {
        s.final = true;
        this.results.show(s);
      }
    } catch (error) {
      if (!stale()) this.panel.say(errorMessage(error));
    }
  }
}
