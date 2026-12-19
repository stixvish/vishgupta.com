import { afterEach, describe, expect, it, vi } from "vitest";
import { runJobs } from "./jobs.ts";
import { syncLetterboxd } from "./letterboxd/sync.ts";
import { fakeEnv } from "./test/env.ts";
import { syncWakaTime } from "./wakatime/sync.ts";
import { syncXbox } from "./xbox/sync.ts";

vi.mock("./letterboxd/sync.ts", () => ({ syncLetterboxd: vi.fn() }));
vi.mock("./wakatime/sync.ts", () => ({ syncWakaTime: vi.fn() }));
vi.mock("./xbox/sync.ts", () => ({ syncXbox: vi.fn() }));

afterEach(() => {
  vi.resetAllMocks();
  vi.restoreAllMocks();
});

describe("runJobs", () => {
  it("runs every job", async () => {
    await runJobs(fakeEnv().env);
    expect(syncLetterboxd).toHaveBeenCalledOnce();
    expect(syncWakaTime).toHaveBeenCalledOnce();
    expect(syncXbox).toHaveBeenCalledOnce();
  });

  it("still runs the rest when one fails, then names the one that failed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(syncWakaTime).mockRejectedValueOnce(new Error("wakatime is down"));
    await expect(runJobs(fakeEnv().env)).rejects.toThrow("jobs failed: wakatime");
    expect(syncLetterboxd).toHaveBeenCalledOnce();
    expect(syncXbox).toHaveBeenCalledOnce();
  });
});
