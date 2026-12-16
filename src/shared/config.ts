// Every tunable number in one place.

export const MODELS = {
  /** Used for every search and every thumbnail description. */
  fast: "claude-haiku-5-5",
  /** One last try over the whole video when nothing else matched. */
  strong: "claude-sonnet-5-5",
} as const;

export const MAX_TOKENS = 2000;

/** Results shown at a time; "Show N more" adds this many. */
export const PAGE_SIZE = 5;

/**
 * Results refresh when this % of the video has been read. Denser early, when the notes are small
 * and cheap. If reading runs ahead and passes several marks during one search, only the latest is
 * searched, and a mark is skipped when no new frames were read since the last search.
 */
export const UPDATE_MARKS = [10, 25, 35, 50, 60, 75, 90, 100] as const;

/** Results are remembered for repeat searches once this much of the video has been read. */
export const SAVE_FROM_PERCENT = 90;

/** Thumbnail grids described in parallel. */
export const READ_WORKERS = 8;

/** Two times this close are treated as the same moment. */
export const SAME_MOMENT_SECONDS = 10;

/** A match must sit this close to real speech or a real frame. */
export const EVIDENCE_SECONDS = 30;

/**
 * A result marked wrong is demoted, not banned: in a later search it comes back with this chance
 * (ranked lower), and each extra "wrong" on the same time halves it, down to the floor.
 */
export const RESURFACE = { base: 0.2, floor: 0.04 } as const;
export const RESURFACED_SCORE_FACTOR = 0.5;

/** Past ratings sent to Claude as examples. */
export const LESSON_LIMIT = 30;

/** "None are right?" can mark many results; only this many become examples. */
export const NONE_RIGHT_LESSONS = 5;

/** Words of transcript used to describe a time the user added. */
export const ADDED_TIME_WORDS = 8;

/** Hosts storyboard (thumbnail) images may be downloaded from. */
export const THUMBNAIL_HOST = /^i\d*\.ytimg\.com$/;
