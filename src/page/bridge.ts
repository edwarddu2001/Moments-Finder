// Runs in the page's own JavaScript world: the only place YouTube's player object can be read.
// It answers one question, the storyboard spec for the current video, and nothing else.
import { BRIDGE, isSpecRequest, type SpecResponse } from "../shared/bridge";

interface PlayerResponse {
  videoDetails?: { videoId?: string };
  storyboards?: { playerStoryboardSpecRenderer?: { spec?: string } };
}

interface Player extends HTMLElement {
  getPlayerResponse?: () => PlayerResponse | undefined;
}

window.addEventListener("message", event => {
  if (event.source !== window || !isSpecRequest(event.data)) return;
  const player = document.getElementById("movie_player") as Player | null;
  const response = player?.getPlayerResponse?.();
  const reply: SpecResponse = {
    source: BRIDGE,
    type: "spec-response",
    videoId: response?.videoDetails?.videoId ?? null,
    spec: response?.storyboards?.playerStoryboardSpecRenderer?.spec ?? null,
  };
  window.postMessage(reply, location.origin);
});
