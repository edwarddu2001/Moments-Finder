// Renders one search session: the note, the rows, and the footer.
import { type Result, type Session, type Vote, view, voteOf } from "../../core/session";
import { clock } from "../../core/time";
import { PAGE_SIZE } from "../../shared/config";
import { h, replayClass } from "./dom";

export interface ResultHandlers {
  seek(result: Result): void;
  /** Resolves to whether it is now a favorite. */
  toggleFavorite(result: Result): Promise<boolean>;
  vote(result: Result, kind: Vote): Promise<void>;
  showMore(): void;
  showLess(): void;
  noneRight(): void;
  draft(text: string): void;
  /** Resolves to an error to show, or null. */
  addTime(text: string): Promise<string | null>;
  skip(): void;
  cancel(): void;
}

/** Favorites carry a star instead of a number; the rest are numbered in order. */
function renumber(rows: HTMLElement): void {
  let n = 0;
  for (const row of rows.children) {
    const rank = row.querySelector(".rank");
    const favorite = row.querySelector('.star[aria-pressed="true"]');
    if (rank) rank.textContent = favorite ? "" : `${++n}.`;
  }
}

function resultRow(s: Session, result: Result, delay: number | null, on: ResultHandlers): HTMLElement {
  const star = h("button", { class: "icon star" });
  const up = h("button", { class: "icon vote up", text: "👍", attrs: { "aria-label": "Correct" } });
  const down = h("button", { class: "icon vote down", text: "👎", attrs: { "aria-label": "Wrong" } });
  const jump = h(
    "button",
    { class: "jump", on: { click: () => on.seek(result) } },
    h("span", { class: "rank" }),
    h("span", { class: "time", text: clock(result.seconds) }),
    h("span", { class: "desc", text: result.description ?? "" }),
  );
  const row = h("div", { class: "row" }, star, jump, up, down);
  if (delay === null) row.style.animation = "none";
  else row.style.animationDelay = `${delay}ms`;

  const paint = () => {
    const favorite = !!result.favoriteOf;
    star.textContent = favorite ? "★" : "☆";
    star.setAttribute("aria-label", favorite ? "Remove favorite" : "Favorite");
    star.setAttribute("aria-pressed", String(favorite));
    const vote = voteOf(s, result.seconds);
    up.setAttribute("aria-pressed", String(vote === "up"));
    down.setAttribute("aria-pressed", String(vote === "down"));
    row.classList.toggle("is-wrong", vote === "down");
  };
  paint();

  star.addEventListener("click", async () => {
    const favorite = await on.toggleFavorite(result);
    paint();
    replayClass(star, "is-popping");
    const rows = row.parentElement;
    if (!rows) return;
    if (favorite) rows.prepend(row); // favorites rank first
    renumber(rows);
  });
  // Thumbs toggle: click again to undo. A row marked wrong stays where it is, dimmed.
  for (const [button, kind] of [[up, "up"], [down, "down"]] as const) {
    button.addEventListener("click", async () => {
      await on.vote(result, kind);
      paint();
    });
  }
  return row;
}

function addTimeForm(s: Session, on: ResultHandlers): HTMLFormElement {
  const error = h("span", { class: "error" });
  const input = h("input", { attrs: { placeholder: "Time, e.g. 1:23", "aria-label": "The right timestamp" } });
  input.value = s.draft;
  input.addEventListener("input", () => {
    on.draft(input.value);
    error.textContent = "";
  });
  const add = h("button", { class: "submit", text: "Add", attrs: { type: "submit" } });
  const skip = h("button", { text: "Skip", attrs: { type: "button" }, on: { click: () => on.skip() } });           // keep the marks
  const cancel = h("button", { text: "Cancel", attrs: { type: "button" }, on: { click: () => on.cancel() } });   // undo them too
  const form = h("form", { class: "add-time" }, input, add, skip, cancel, error);
  form.addEventListener("submit", async event => {
    event.preventDefault();
    error.textContent = (await on.addTime(input.value)) ?? "";
  });
  return form;
}

export function renderSession(out: HTMLElement, s: Session, note: string, on: ResultHandlers): void {
  const { list, page, more } = view(s);
  const rows = h("div", { class: "rows" });
  let fresh = 0; // only results that weren't on screen before animate in
  for (const result of list) {
    const isNew = !s.seen.has(result.seconds);
    s.seen.add(result.seconds);
    rows.append(resultRow(s, result, isNew ? fresh++ * 70 : null, on));
  }
  renumber(rows);

  const foot = h("div", { class: "foot" });
  if (more > 0) foot.append(h("button", { class: "more", text: `Show ${Math.min(PAGE_SIZE, more)} more`, on: { click: () => on.showMore() } }));
  if (page.length > PAGE_SIZE) foot.append(h("button", { class: "less", text: "Show less", on: { click: () => on.showLess() } }));
  if (!s.adding && (list.length || s.final)) {
    foot.append(h("button", { class: "none-right", text: list.length ? "None are right?" : "Add the right time", on: { click: () => on.noneRight() } }));
  }
  if (s.adding) foot.append(addTimeForm(s, on));

  const parts: Node[] = [];
  if (note) parts.push(h("div", { class: "note", text: note }));
  parts.push(rows);
  if (foot.childNodes.length) parts.push(foot);
  out.replaceChildren(...parts);
}
