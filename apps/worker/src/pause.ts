const PAUSE_MS = 60_000;
const MAX_PAUSE_MS = 16 * 60_000;
/** How long a platform may keep asking to wait before an import gives up. */
const WAIT_LIMIT_MS = 24 * 60 * 60_000;

/**
 * How long a lane rests after a job: nothing after one that went through; when the platform asks
 * to wait, 1 min, then twice as long each time it asks again, 16 min at most, since a burst of
 * tries would only prolong it.
 */
export const nextPause = (pauseMs: number, asked: boolean) =>
  asked ? Math.min(Math.max(pauseMs * 2, PAUSE_MS), MAX_PAUSE_MS) : 0;

/** True once a job made at `since` has been kept waiting by the platform for over a day. */
export const waitedTooLong = (since: Date, now = Date.now()) =>
  now - since.getTime() > WAIT_LIMIT_MS;
