// Everything sent to Claude, in one place.
import type { ContentBlock } from "../shared/messages";
import type { Lesson } from "./recall";

export const FIND_SYSTEM = `Find the described moment in a video. The TRANSCRIPT is the primary evidence: read all of it, allowing for nicknames, slang, paraphrase, mis-heard words and reactions. VISUAL NOTES come from tiny thumbnails and may be wrong or incomplete. RATED EXAMPLES are this user's past judgments: learn what they count as a match, but never copy their times.
The moment is a DESCRIPTION, not a quote: match by meaning and context. The words in it need not appear anywhere in the video. Infer what people would say or show around such a moment. Include any plausible match rather than leaving weaker ones out, but never invent one with no supporting context. For each give: seconds (start of the scene), source "said" or "seen", quote (a short note of the supporting speech or visual, paraphrase is fine), score (1 to 100, how likely this is the described moment), description (at most 8 words saying what happens at that timestamp, based only on the transcript and visual notes). Reply with only JSON: [{"seconds":int,"source":str,"quote":str,"score":int,"description":str}], up to 15, most likely first (the user sees the best five and can ask for more), or [].`;

export const SIMILAR_SYSTEM =
  "You get a new description of a video moment and numbered earlier ones. Reply with only the number of the one that clearly means the same moment, or -1 if none does or you are unsure.";

export const SHEET_SYSTEM =
  "This is a grid of video frames. The yellow number on each is its time in seconds. For each numbered frame write one short line: [seconds] (seen) actions, objects, setting, in 10 words or fewer.";

const formatLesson = (l: Lesson): string =>
  `"${l.query}" -> ${l.good ? "correct" : "WRONG"} (${l.source || "saved"}: ${l.quote || "n/a"})`;

/** The transcript goes first and is cached, so repeated searches on one video reuse it. */
export function findContent(input: {
  transcript: string;
  notes: string;
  lessons: readonly Lesson[];
  rejected: readonly number[];
  query: string;
}): ContentBlock[] {
  return [
    { type: "text", text: `<transcript>\n${input.transcript || "unavailable"}\n</transcript>`, cache_control: { type: "ephemeral" } },
    {
      type: "text",
      text:
        `<visual_notes>\n${input.notes}\n</visual_notes>\n` +
        `<rated_examples>\n${input.lessons.map(formatLesson).join("\n")}\n</rated_examples>\n` +
        `Already marked wrong for this search (seconds): ${input.rejected.join(", ") || "none"}\n` +
        `Moment: ${input.query}`,
    },
  ];
}

export const similarContent = (earlier: readonly string[], query: string): string =>
  earlier.map((name, i) => `${i}: ${name}`).join("\n") + `\nNew: ${query}`;

/** The earlier prompt Claude picked, or null. Anything but a clean index means "none". */
export function parseSimilar(reply: string, earlier: readonly string[]): string | null {
  const trimmed = reply.trim();
  return /^-?\d+$/.test(trimmed) ? earlier[Number(trimmed)] ?? null : null;
}
