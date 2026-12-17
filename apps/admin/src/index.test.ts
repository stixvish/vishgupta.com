import { describe, expect, it } from "vitest";
import worker from "./index.ts";

const env = {
  ACCESS_TEAM_DOMAIN: "https://test.cloudflareaccess.com",
  ACCESS_AUD: "test",
} as unknown as Env;

describe("admin worker", () => {
  it("refuses requests without an access token", async () => {
    const response = await worker.fetch(
      new Request("https://admin.vishgupta.com/api/health"),
      env,
    );
    expect(response.status).toBe(403);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("answers locally without one", async () => {
    const response = await worker.fetch(
      new Request("http://localhost:8788/api/health"),
      env,
    );
    expect(response.status).toBe(200);
  });
});
