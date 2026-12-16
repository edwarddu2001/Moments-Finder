// Asks the page bridge (main world) for the storyboard spec of the current video.
import { BRIDGE, isSpecResponse, type SpecRequest, type SpecResponse } from "../../shared/bridge";
import { sleep } from "../../shared/async";

function askBridge(timeoutMs: number): Promise<SpecResponse | null> {
  return new Promise(resolve => {
    const finish = (reply: SpecResponse | null) => {
      clearTimeout(timer);
      removeEventListener("message", onMessage);
      resolve(reply);
    };
    const onMessage = (event: MessageEvent) => {
      if (event.source === window && isSpecResponse(event.data)) finish(event.data);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    addEventListener("message", onMessage);
    const request: SpecRequest = { source: BRIDGE, type: "spec-request" };
    postMessage(request, location.origin);
  });
}

/** The spec once the player has loaded this video (up to ~10s), or null. */
export async function requestStoryboardSpec(videoId: string): Promise<string | null> {
  for (let attempt = 0; attempt < 20; attempt++) {
    const reply = await askBridge(1000);
    if (reply?.videoId === videoId && reply.spec) return reply.spec;
    await sleep(500);
  }
  return null;
}
