// Claude, as the content script sees it: typed requests to the service worker.
import { groundAndRank, parseMatches } from "../core/matches";
import { FIND_SYSTEM, findContent, parseSimilar, SIMILAR_SYSTEM, similarContent } from "../core/prompts";
import type { Result } from "../core/session";
import type { Sheet } from "../core/storyboard";
import { bracketTimes } from "../core/time";
import { formatTranscript, type TranscriptLine } from "../core/transcript";
import type { BackgroundRequest, BackgroundResponse } from "../shared/messages";
import { loadLessons } from "./store";

async function send(request: BackgroundRequest): Promise<string> {
  const response = (await chrome.runtime.sendMessage(request)) as BackgroundResponse | undefined;
  if (!response) throw new Error("Moment Finder was updated. Reload this page to keep using it.");
  if (!response.ok) throw new Error(response.error);
  return response.text;
}

export const describeSheet = (sheet: Sheet): Promise<string> => send({ kind: "describe-sheet", sheet });

export interface FindInput {
  query: string;
  transcript: readonly TranscriptLine[];
  notes: string;
  rejected: readonly number[];
  back: readonly number[];
  model?: string;
}

/** One search over everything known so far, grounded and ranked. */
export async function findMoments(input: FindInput): Promise<Result[]> {
  const lessons = await loadLessons();
  const reply = await send({
    kind: "complete",
    model: input.model,
    system: FIND_SYSTEM,
    content: findContent({ transcript: formatTranscript(input.transcript), notes: input.notes, lessons, rejected: input.rejected, query: input.query }),
  });
  const evidence = [...input.transcript.map(line => line.seconds), ...bracketTimes(input.notes)];
  return groundAndRank(parseMatches(reply), { evidence, rejected: input.rejected, back: input.back });
}

/** Which earlier prompt on this video meant the same moment, if any. Never fails a search. */
export async function findSimilarPrompt(query: string, earlier: readonly string[]): Promise<string | null> {
  if (!earlier.length) return null;
  try {
    return parseSimilar(await send({ kind: "complete", system: SIMILAR_SYSTEM, content: similarContent(earlier, query) }), earlier);
  } catch {
    return null;
  }
}
