// Ondify worker: takes jobs from the `job` table, downloads in one lane and the heavy work
// (conversions, lyrics) in another, so a long list of links does not hold the conversions back.
import type { Job } from "@ondify/db";
import { claimJob, failJob, finishJob, heartbeat, housekeeping, trackPayload } from "./jobs";
import { MediaError } from "./media";
import { alignFailed, alignLyrics } from "./align-lyrics";
import { markTrackFailed, processTrack } from "./process-track";
import {
  LinkError,
  asksToWait,
  fetchLink,
  markLinkFailed,
  pauseLinks,
  resumeLinks,
} from "./fetch-link";
import { completeTrack } from "./complete-track";
import { nextPause } from "./pause";

const IDLE_MS = 2000;
const HOUSEKEEPING_MS = 60_000;

/** Each kind of job: what it does, and what the track shows once it gave up for good. */
const KINDS: Record<
  string,
  {
    run: (trackId: string) => Promise<void>;
    giveUp: (trackId: string, error: unknown) => Promise<void>;
  }
> = {
  "fetch-link": { run: fetchLink, giveUp: markLinkFailed },
  "process-track": { run: processTrack, giveUp: markTrackFailed },
  "align-lyrics": { run: alignLyrics, giveUp: alignFailed },
  // Nothing to show when it gives up: the track simply keeps what it has.
  "complete-track": { run: completeTrack, giveUp: async () => {} },
};

async function afterGivingUp(job: Job, error: unknown): Promise<void> {
  const payload = trackPayload.safeParse(job.payload);
  if (payload.success) await KINDS[job.kind]?.giveUp(payload.data.trackId, error);
}

let stopping = false;
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    stopping = true;
  });
}

/** Waits, a few seconds at a time so a stop request is heard. */
async function rest(ms: number): Promise<void> {
  for (const until = Date.now() + ms; !stopping && Date.now() < until;) {
    await Bun.sleep(Math.min(IDLE_MS, until - Date.now()));
  }
}

/** Runs a job; returns the error when it failed because the platform asks to wait. */
async function run(job: Job): Promise<unknown> {
  const stop = heartbeat(job);
  try {
    const kind = KINDS[job.kind];
    if (!kind) throw new Error(`Unknown job kind: ${job.kind}`);
    await kind.run(trackPayload.parse(job.payload).trackId);
    await finishJob(job);
    return null;
  } catch (error) {
    console.error(`Job ${job.id} (${job.kind}) failed, try ${job.attempts}`, error);
    const hopeless = error instanceof MediaError || error instanceof LinkError;
    const waited = asksToWait(error);
    if (await failJob(job, error, hopeless, waited)) await afterGivingUp(job, error);
    return waited ? error : null;
  } finally {
    stop();
  }
}

/** Takes these kinds of job one at a time. */
async function lane(kinds: string[]): Promise<void> {
  let pauseMs = 0;
  while (!stopping) {
    const job = await claimJob(kinds).catch((error) => {
      console.error("Could not read the job queue", error);
      return null;
    });
    if (!job) {
      await Bun.sleep(IDLE_MS);
      continue;
    }
    const wait = await run(job);
    const paused = pauseMs;
    pauseMs = nextPause(pauseMs, wait !== null);
    if (pauseMs) {
      console.info(
        `The platform asks to wait: ${kinds.join(", ")} paused ${pauseMs / 60_000} min.`,
      );
      // The queue keeps the pause too: it outlives a restart, and the import list shows it.
      await pauseLinks(pauseMs, wait).catch((error) => console.error("Pause not saved", error));
      await rest(pauseMs);
    } else if (paused) {
      await resumeLinks().catch((error) => console.error("Pause notes not cleared", error));
    }
  }
}

async function upkeep(): Promise<void> {
  while (!stopping) {
    const abandoned = await housekeeping().catch((error) => {
      console.error("Housekeeping failed", error);
      return [];
    });
    for (const old of abandoned) await afterGivingUp(old, new Error("Worker stopped."));
    await rest(HOUSEKEEPING_MS);
  }
}

console.info("Worker ready: waiting for jobs.");
const heavy = Object.keys(KINDS).filter((kind) => kind !== "fetch-link");
await Promise.all([lane(["fetch-link"]), lane(heavy), upkeep()]);
console.info("Worker stopped.");
process.exit(0);
