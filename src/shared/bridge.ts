// window.postMessage contract between the content script (isolated world) and the page bridge
// (main world), which is the only place YouTube's player object can be read.

export const BRIDGE = "moment-finder";

export interface SpecRequest {
  source: typeof BRIDGE;
  type: "spec-request";
}

export interface SpecResponse {
  source: typeof BRIDGE;
  type: "spec-response";
  videoId: string | null;
  spec: string | null;
}

const isBridgeMessage = (data: unknown, type: string): boolean =>
  typeof data === "object" && data !== null &&
  (data as { source?: unknown }).source === BRIDGE && (data as { type?: unknown }).type === type;

export const isSpecRequest = (data: unknown): data is SpecRequest => isBridgeMessage(data, "spec-request");

export const isSpecResponse = (data: unknown): data is SpecResponse => {
  if (!isBridgeMessage(data, "spec-response")) return false;
  const { videoId, spec } = data as { videoId?: unknown; spec?: unknown };
  return (videoId === null || typeof videoId === "string") && (spec === null || typeof spec === "string");
};
