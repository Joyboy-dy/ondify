// Ondify worker: takes jobs from the `job` table and runs them one at a time.
import type { Job } from "@ondify/db";
import { z } from "zod";
import { claimJob, failJob, finishJob, heartbeat, housekeeping } from "./jobs";
import { MediaError } from "./media";
import { alignFailed, alignLyrics } from "./align-lyrics";
import { markTrackFailed, processTrack } from "./process-track";
import { LinkError, fetchLink, markLinkFailed } from "./fetch-link";

const IDLE_MS = 2000;
const HOUSEKEEPING_MS = 60_000;

const trackPayload = z.object({ trackId: z.string() });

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

console.info("Worker ready: waiting for jobs.");
let lastHousekeeping = 0;
while (!stopping) {
  if (Date.now() - lastHousekeeping > HOUSEKEEPING_MS) {
    const abandoned = await housekeeping().catch((error) => {
      console.error("Housekeeping failed", error);
      return [];
    });
    for (const old of abandoned) await afterGivingUp(old, new Error("Worker stopped."));
    lastHousekeeping = Date.now();
  }
  const job = await claimJob().catch((error) => {
    console.error("Could not read the job queue", error);
    return null;
  });
  if (!job) {
    await Bun.sleep(IDLE_MS);
    continue;
  }

  const stop = heartbeat(job);
  try {
    const kind = KINDS[job.kind];
    if (!kind) throw new Error(`Unknown job kind: ${job.kind}`);
    await kind.run(trackPayload.parse(job.payload).trackId);
    await finishJob(job);
  } catch (error) {
    console.error(`Job ${job.id} (${job.kind}) failed, try ${job.attempts}`, error);
    const hopeless = error instanceof MediaError || error instanceof LinkError;
    if (await failJob(job, error, hopeless)) await afterGivingUp(job, error);
  } finally {
    stop();
  }
}
console.info("Worker stopped.");
process.exit(0);
