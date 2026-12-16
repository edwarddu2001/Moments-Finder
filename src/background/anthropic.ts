// The only place the API key is read and Anthropic is called.
import { sleep } from "../shared/async";
import { MAX_TOKENS, MODELS } from "../shared/config";
import type { CompleteRequest } from "../shared/messages";

const ENDPOINT = "https://api.anthropic.com/v1/messages";
const ATTEMPTS = 4;
/** Rate limited, overloaded, or a temporary server error: worth retrying. */
const RETRY_STATUSES = new Set([429, 500, 502, 503, 504, 529]);

interface ApiReply {
  content?: { type: string; text?: string }[];
  error?: { message?: string };
}

async function apiKey(): Promise<string> {
  const { key } = await chrome.storage.local.get("key");
  if (typeof key !== "string" || !key) throw new Error("Add your API key in the extension's options.");
  return key;
}

export async function complete({ system, content, model = MODELS.fast }: Omit<CompleteRequest, "kind">): Promise<string> {
  const key = await apiKey();
  const body = JSON.stringify({ model, max_tokens: MAX_TOKENS, system, messages: [{ role: "user", content }] });
  let response: Response | undefined;
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    response = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true",
      },
      body,
    });
    if (!RETRY_STATUSES.has(response.status) || attempt === ATTEMPTS - 1) break;
    const retryAfter = Number(response.headers.get("retry-after"));
    await sleep(1000 * (retryAfter > 0 ? retryAfter : 2 ** attempt));
  }
  if (!response) throw new Error("Claude could not be reached.");
  const reply = (await response.json().catch(() => ({}))) as ApiReply;
  if (!response.ok) throw new Error(reply.error?.message || `Claude API error ${response.status}`);
  return (reply.content ?? []).filter(block => block.type === "text").map(block => block.text ?? "").join("");
}
