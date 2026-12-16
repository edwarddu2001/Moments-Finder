import { UPDATE_MARKS } from "../shared/config";

export interface ReadState {
  done: number;
  total: number;
  finished: boolean;
}

export const percentRead = ({ done, total, finished }: ReadState): number =>
  finished ? 100 : total ? Math.floor((100 * done) / total) : 0;

/** The next mark to wait for after `at`. */
export const nextMark = (at: number): number => UPDATE_MARKS.find(p => p > at) ?? 100;

/** The latest mark already reached (only searched once, even if several were passed). */
export const latestMark = (percent: number): number => Math.max(0, ...UPDATE_MARKS.filter(p => p <= percent));
