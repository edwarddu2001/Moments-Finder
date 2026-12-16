// The floating panel shell, in its own shadow root: header, search box, and an area for results.
import { h, replayClass } from "./dom";
import css from "./panel.css";

const TAG = "moment-finder";

export class Panel {
  readonly host: HTMLElement = document.createElement(TAG);
  readonly query: HTMLInputElement;
  readonly results: HTMLElement;
  private readonly frame: HTMLElement;
  private readonly status: HTMLElement;
  private readonly collapseButton: HTMLButtonElement;

  constructor() {
    const root = this.host.attachShadow({ mode: "open" });
    this.status = h("span", { class: "status", text: "Moment Finder", attrs: { role: "status" } });
    this.collapseButton = h("button", { class: "collapse", text: "–", attrs: { "aria-label": "Collapse or expand" }, on: { click: () => this.setCollapsed(!this.collapsed) } });
    const closeButton = h("button", { class: "close", text: "✕", attrs: { "aria-label": "Close" }, on: { click: () => this.close() } });
    const bar = h("div", { class: "bar" }, this.status, h("span", { class: "bar-actions" }, this.collapseButton, closeButton));
    this.query = h("input", { class: "query", attrs: { placeholder: "Describe a moment", "aria-label": "Describe a moment, then press Enter" } });
    this.results = h("div", { class: "results" });
    this.frame = h("div", { class: "panel" }, bar, this.query, this.results);
    root.append(h("style", { text: css }), this.frame);
    this.makeDraggable(bar);
    // Keys typed in the panel must not reach YouTube's shortcuts (space = pause, f = fullscreen, ...).
    for (const type of ["keydown", "keyup", "keypress"] as const) this.host.addEventListener(type, event => event.stopPropagation());
  }

  /** Adds the panel to the page, replacing one left by an earlier copy of the extension. */
  mount(): void {
    for (const old of document.querySelectorAll(TAG)) old.remove();
    document.body.append(this.host);
  }

  /** Enter searches; Shift+Enter skips saved results. */
  onSearch(search: (text: string, fresh: boolean) => void): void {
    this.query.addEventListener("keydown", event => {
      if (event.key === "Enter") search(this.query.value, event.shiftKey);
    });
  }

  setStatus(text: string): void {
    this.status.textContent = text;
    this.frame.classList.toggle("is-ready", text === "Video ready"); // one green pulse
  }

  /** A plain message in place of results. Ending in "..." means work is in progress. */
  say(text: string): void {
    this.setBusy(text.endsWith("..."));
    this.results.textContent = text;
  }

  setBusy(busy: boolean): void {
    this.frame.classList.toggle("is-busy", busy);
  }

  clearResults(): void {
    this.results.textContent = "";
  }

  /** The pulse on the search box when a search starts. */
  pulseQuery(): void {
    replayClass(this.query, "is-sent");
    this.query.addEventListener("animationend", () => this.query.classList.remove("is-sent"), { once: true });
  }

  /** Hides the panel. Reading and saved data carry on. */
  close(): void {
    this.frame.hidden = true;
  }

  /** Shows it again (toolbar icon), expanded, with the entrance animation and the search box focused. */
  open(): void {
    this.frame.hidden = false;
    this.setCollapsed(false);
    this.frame.style.animation = "none";
    void this.frame.offsetWidth;
    this.frame.style.animation = "";
    this.query.focus();
  }

  private get collapsed(): boolean {
    return this.frame.classList.contains("is-collapsed");
  }

  private setCollapsed(collapsed: boolean): void {
    this.frame.classList.toggle("is-collapsed", collapsed);
    this.collapseButton.textContent = collapsed ? "+" : "–";
  }

  /** Drag by the header, staying inside the window. */
  private makeDraggable(handle: HTMLElement): void {
    handle.addEventListener("pointerdown", event => {
      if ((event.target as Element).closest("button")) return;
      const box = this.frame.getBoundingClientRect();
      const dx = event.clientX - box.left;
      const dy = event.clientY - box.top;
      const move = (e: PointerEvent) =>
        Object.assign(this.frame.style, {
          left: `${Math.max(0, Math.min(e.clientX - dx, innerWidth - box.width))}px`,
          top: `${Math.max(0, Math.min(e.clientY - dy, innerHeight - box.height))}px`,
          right: "auto",
          bottom: "auto",
        });
      addEventListener("pointermove", move);
      addEventListener("pointerup", () => removeEventListener("pointermove", move), { once: true });
    });
  }
}
