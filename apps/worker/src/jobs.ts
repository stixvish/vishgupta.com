import { syncLetterboxd } from "./letterboxd/sync.ts";
import { syncWakaTime } from "./wakatime/sync.ts";
import { syncXbox } from "./xbox/sync.ts";

type Job = (env: Env) => Promise<unknown>;

const jobs: Record<string, Job> = {
  letterboxd: syncLetterboxd,
  wakatime: syncWakaTime,
  xbox: syncXbox,
};

// every job runs even if another fails; failures are logged, then reported together
export async function runJobs(env: Env): Promise<void> {
  const names = Object.keys(jobs);
  const results = await Promise.allSettled(
    Object.values(jobs).map((job) => job(env)),
  );

  const failed = results.flatMap((result, i) => {
    if (result.status === "fulfilled") {
      return [];
    }
    console.error(`job ${names[i]} failed`, result.reason);
    return [names[i]];
  });

  if (failed.length > 0) {
    throw new Error(`jobs failed: ${failed.join(", ")}`);
  }
}
