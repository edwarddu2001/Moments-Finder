import { ADDED_TIME_WORDS } from "../shared/config";

export interface TranscriptLine {
  seconds: number;
  words: string;
}

/** The transcript as Claude reads it: one "[seconds] words" line per caption. */
export const formatTranscript = (lines: readonly TranscriptLine[]): string =>
  lines.map(line => `[${line.seconds}] ${line.words}`).join("\n");

/** What was being said at or just before a time, as a short description. */
export function describeAt(lines: readonly TranscriptLine[], seconds: number): string {
  const line = lines.filter(l => l.seconds <= seconds).at(-1);
  return line ? line.words.split(/\s+/).slice(0, ADDED_TIME_WORDS).join(" ") : "Added by you";
}
