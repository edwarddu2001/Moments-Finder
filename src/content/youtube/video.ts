// The YouTube watch page: which video is open, and its <video> element.

export const currentVideoId = (): string | null => new URL(location.href).searchParams.get("v");

/**
 * False while the watch page is still showing another video. The address changes first and the page
 * catches up a moment later; when YouTube doesn't mark which video it shows, this is true.
 */
export function pageShows(videoId: string): boolean {
  const shown = document.querySelector("ytd-watch-flexy")?.getAttribute("video-id");
  return !shown || shown === videoId;
}

const videoElement = (): HTMLVideoElement | null => document.querySelector<HTMLVideoElement>("video.html5-main-video");

/** While an ad plays, the <video> element holds the ad, not the video. */
const adShowing = (): boolean => document.querySelector(".html5-video-player.ad-showing") !== null;

/** Length in seconds, or NaN while unknown (including during ads). */
export const videoDuration = (): number => (adShowing() ? NaN : (videoElement()?.duration ?? NaN));

export function seek(seconds: number): void {
  const video = videoElement();
  if (video) video.currentTime = seconds;
}
