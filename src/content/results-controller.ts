// Connects the results view to the session actions. User actions run one at a time, so fast
// double clicks can't interleave their storage writes.
import { noteFor, type Result, type Session, type Vote } from "../core/session";
import type { TranscriptLine } from "../core/transcript";
import { createQueue, errorMessage } from "../shared/async";
import { PAGE_SIZE } from "../shared/config";
import * as actions from "./actions";
import type { Panel } from "./ui/panel";
import { renderSession, type ResultHandlers } from "./ui/results";
import { seek } from "./youtube/video";

export class ResultsController {
  private readonly queue = createQueue();

  constructor(
    private readonly panel: Panel,
    private readonly transcript: () => Promise<TranscriptLine[]>,
  ) {}

  /** Draws the session. A note, if given, replaces the line above the results. */
  show(s: Session, note?: string): void {
    if (note !== undefined) s.note = note;
    const text = noteFor(s);
    this.panel.setBusy(text.endsWith("..."));
    renderSession(this.panel.results, s, text, this.handlers(s));
  }

  /** Runs an action in turn; a failure is reported in the status line instead of breaking the panel. */
  private run<T>(task: () => Promise<T>, fallback: T): Promise<T> {
    return this.queue(task).catch(error => {
      this.panel.setStatus(errorMessage(error));
      return fallback;
    });
  }

  private handlers(s: Session): ResultHandlers {
    return {
      seek: (r: Result) => seek(r.seconds),
      toggleFavorite: (r: Result) => this.run(() => actions.toggleFavorite(s, r), !!r.favoriteOf),
      vote: (r: Result, kind: Vote) => this.run(() => actions.toggleVote(s, r, kind), undefined),
      showMore: () => {
        s.visible += PAGE_SIZE;
        this.show(s);
      },
      showLess: () => {
        s.visible = PAGE_SIZE; // back to the top five
        this.show(s);
      },
      noneRight: () => void this.run(async () => this.show(s, await actions.noneRight(s)), undefined),
      draft: (text: string) => {
        s.draft = text;
      },
      addTime: (text: string) =>
        this.run(async () => {
          const error = await actions.addTime(s, text, await this.transcript());
          if (!error) this.show(s, "Added as a favorite");
          return error;
        }, null),
      skip: () => {
        actions.skipAddTime(s);
        this.show(s, "");
      },
      cancel: () =>
        void this.run(async () => {
          await actions.cancelNoneRight(s);
          this.show(s, "");
        }, undefined),
    };
  }
}
