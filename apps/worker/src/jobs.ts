import type { Job } from "@ondify/db";
import { z } from "zod";
import { waitedTooLong } from "./pause";
import { prisma } from "./services";

/** What every job carries: the track it works on. */
export const trackPayload = z.object({ trackId: z.string() });

export const MAX_ATTEMPTS = 5;
/** A running job whose worker stopped beating for this long goes back in the queue. */
const STALE_MS = 5 * 60 * 1000;
const HEARTBEAT_MS = 60 * 1000;

/** 30 s, 1 min, 2 min, 4 min between tries. */
export const retryDelayMs = (attempts: number) => 30_000 * 2 ** Math.max(0, attempts - 1);

/** Takes the next due job of these kinds. SKIP LOCKED lets several workers share the queue. */
export async function claimJob(kinds: string[]): Promise<Job | null> {
  const rows = await prisma.$queryRaw<Job[]>`
    update job
    set status = 'RUNNING', "lockedAt" = now(), attempts = attempts + 1, "updatedAt" = now()
    where id = (
      select id from job
      where status = 'PENDING' and "runAt" <= now() and kind = any(${kinds})
      order by "runAt"
      limit 1
      for update skip locked
    )
    returning *`;
  return rows[0] ?? null;
}

/** Keeps a long job marked alive, so it is not taken for abandoned. Returns the stop function. */
export function heartbeat(job: Job): () => void {
  const timer = setInterval(() => {
    prisma.job.update({ where: { id: job.id }, data: { lockedAt: new Date() } }).catch(() => {});
  }, HEARTBEAT_MS);
  return () => clearInterval(timer);
}

export const finishJob = (job: Job) =>
  prisma.job.update({ where: { id: job.id }, data: { status: "DONE", lockedAt: null } });

/**
 * Schedules another try, or gives up for good. Returns true when it gave up. A try the platform
 * turned away (`waited`) does not count: that job gives up only once it has waited over a day.
 */
export async function failJob(
  job: Job,
  error: unknown,
  giveUp = false,
  waited = false,
): Promise<boolean> {
  const final = giveUp || (waited ? waitedTooLong(job.createdAt) : job.attempts >= MAX_ATTEMPTS);
  await prisma.job.update({
    where: { id: job.id },
    data: {
      status: final ? "FAILED" : "PENDING",
      lockedAt: null,
      error: String(error).slice(0, 2000),
      runAt: new Date(Date.now() + (final ? 0 : retryDelayMs(job.attempts))),
      ...(waited ? { attempts: { decrement: 1 } } : {}),
    },
  });
  return final;
}

/**
 * Puts abandoned jobs back in the queue, gives up on those that used all their tries (each
 * one cut off by a stopped worker) and forgets finished jobs after a day. Returns the jobs
 * it gave up on.
 */
export async function housekeeping(): Promise<Job[]> {
  const now = Date.now();
  const stale = { status: "RUNNING" as const, lockedAt: { lt: new Date(now - STALE_MS) } };
  await prisma.job.updateMany({
    where: { ...stale, attempts: { lt: MAX_ATTEMPTS } },
    data: { status: "PENDING", lockedAt: null },
  });
  const abandoned = await prisma.job.findMany({ where: stale });
  for (const job of abandoned) await failJob(job, "The worker stopped during every try.", true);
  await prisma.job.deleteMany({
    where: { status: "DONE", updatedAt: { lt: new Date(now - 24 * 60 * 60 * 1000) } },
  });
  return abandoned;
}
