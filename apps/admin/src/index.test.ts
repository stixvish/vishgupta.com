import { afterEach, describe, expect, it, vi } from "vitest";
import { authenticate } from "./access.ts";
import worker from "./index.ts";

// the real access check, which a test can swap for one call to play a particular caller
vi.mock("./access.ts", async (importOriginal) => {
  const real = await importOriginal<typeof import("./access.ts")>();
  return { ...real, authenticate: vi.fn(real.authenticate) };
});

// what workers receive; a request built outside a fetch call defaults to the outgoing kind
type IncomingRequest = Request<unknown, IncomingRequestCfProperties>;

// enough for authenticate(); requests to localhost skip the token check
const ACCESS_ENV = {
  ACCESS_TEAM_DOMAIN: "https://test.cloudflareaccess.com",
  ACCESS_AUD: "test",
  ASSETS: {
    fetch: async () =>
      new Response("<!doctype html>", { headers: { "Cache-Control": "public, max-age=3600" } }),
  },
} as unknown as Env;

const SYNCED = JSON.stringify({
  syncToken: "token",
  photos: [
    {
      id: "a1",
      masterId: "m1",
      file: `${"a".repeat(32)}.jpg`,
      width: 1536,
      height: 2048,
      addedAt: "2026-12-01T00:00:00.000Z",
    },
  ],
});

const GALLERY_URL = "http://localhost:8788/api/gallery";
const EDITS_URL = "http://localhost:8788/api/gallery/edits";

// an in-memory content namespace; the store shows what was written
function withContent(entries: Record<string, string>) {
  const store = new Map(Object.entries(entries));
  const content = {
    get: async (key: string) => store.get(key) ?? null,
    put: async (key: string, value: string) => {
      store.set(key, value);
    },
  };
  const env = { ...ACCESS_ENV, CONTENT: content, IMAGES_ORIGIN: "https://img.vishgupta.com" };
  return { env: env as unknown as Env, store };
}

function save(body: string, contentType = "application/json"): IncomingRequest {
  return new Request<unknown, IncomingRequestCfProperties>(EDITS_URL, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body,
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("access", () => {
  it("refuses requests without an access token", async () => {
    const response = await worker.fetch(
      new Request("https://admin.vishgupta.com/api/health"),
      ACCESS_ENV,
    );
    expect(response.status).toBe(403);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("answers locally without one", async () => {
    const response = await worker.fetch(
      new Request("http://localhost:8788/api/health"),
      ACCESS_ENV,
    );
    expect(response.status).toBe(200);
  });
});

describe("GET /api/gallery", () => {
  it("lists the synced photos with their edits", async () => {
    const { env } = withContent({
      "gallery:synced": SYNCED,
      "gallery:edits": '{"a1":{"alt":"A lake"}}',
    });
    const response = await worker.fetch(new Request(GALLERY_URL), env);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const body = (await response.json()) as { photos: { id: string }[]; edits: unknown };
    expect(body.photos.map((photo) => photo.id)).toEqual(["a1"]);
    expect(body.edits).toEqual({ a1: { alt: "A lake" } });
  });

  it("lists nothing before the first sync", async () => {
    const { env } = withContent({});
    const response = await worker.fetch(new Request(GALLERY_URL), env);
    expect(await response.json()).toEqual({ photos: [], edits: {} });
  });

  it("refuses to show broken edits as empty", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { env } = withContent({ "gallery:synced": SYNCED, "gallery:edits": "{" });
    const response = await worker.fetch(new Request(GALLERY_URL), env);
    expect(response.status).toBe(500);
  });
});

describe("PUT /api/gallery/edits", () => {
  it("saves the whole edits map", async () => {
    const { env, store } = withContent({});
    const response = await worker.fetch(save('{"a1":{"alt":"A lake"}}'), env);
    expect(response.status).toBe(200);
    expect(JSON.parse(store.get("gallery:edits") ?? "")).toEqual({ a1: { alt: "A lake" } });
  });

  it("drops fields the schema doesn't know", async () => {
    const { env, store } = withContent({});
    await worker.fetch(save('{"a1":{"alt":"A lake","extra":true}}'), env);
    expect(JSON.parse(store.get("gallery:edits") ?? "")).toEqual({ a1: { alt: "A lake" } });
  });

  it.each<{ why: string; request: () => IncomingRequest; status: number }>([
    { why: "an empty alt text", request: () => save('{"a1":{"alt":""}}'), status: 400 },
    { why: "a body that isn't json", request: () => save("{"), status: 400 },
    {
      why: "a form post",
      request: () => save("alt=x", "application/x-www-form-urlencoded"),
      status: 415,
    },
  ])("refuses $why and writes nothing", async ({ request, status }) => {
    const { env, store } = withContent({});
    const response = await worker.fetch(request(), env);
    expect(response.status).toBe(status);
    expect(store.has("gallery:edits")).toBe(false);
  });
});

describe("the editor page", () => {
  it("is served without caching, even when the file says otherwise", async () => {
    const response = await worker.fetch(new Request("http://localhost:8788/"), ACCESS_ENV);
    expect(await response.text()).toBe("<!doctype html>");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });

  it("is refused without an access token", async () => {
    const response = await worker.fetch(new Request("https://admin.vishgupta.com/"), ACCESS_ENV);
    expect(response.status).toBe(403);
  });

  it("isn't served for an unknown api path", async () => {
    const response = await worker.fetch(new Request("http://localhost:8788/api/nope"), ACCESS_ENV);
    expect(response.status).toBe(404);
    expect(response.headers.get("Content-Type")).toContain("application/json");
  });
});

const STATUS_URL = "http://localhost:8788/api/status";

function report(body: string): IncomingRequest {
  return new Request<unknown, IncomingRequestCfProperties>(STATUS_URL, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body,
  });
}

describe("PUT /api/status", () => {
  it("stores what the site may show, never the focus name", async () => {
    const { env, store } = withContent({});
    const response = await worker.fetch(report('{"focus":"Driving"}'), env);
    expect(response.status).toBe(200);
    const saved = store.get("status:current") ?? "";
    expect(JSON.parse(saved)).toMatchObject({ presence: "away" });
    expect(saved).not.toContain("Driving");
  });

  it("keeps the start time across heartbeats", async () => {
    const start = "2026-12-19T09:00:00.000Z";
    const { env, store } = withContent({
      "status:current": JSON.stringify({ presence: "work", since: start, checkedAt: start }),
    });
    await worker.fetch(report('{"focus":"Work"}'), env);
    const saved = JSON.parse(store.get("status:current") ?? "");
    expect(saved.since).toBe(start);
    expect(saved.checkedAt).not.toBe(start);
  });

  it("treats a report without a focus as no focus", async () => {
    const { env, store } = withContent({});
    await worker.fetch(report("{}"), env);
    expect(JSON.parse(store.get("status:current") ?? "")).toMatchObject({ presence: "free" });
  });

  it("refuses a body that isn't a report and writes nothing", async () => {
    const { env, store } = withContent({});
    const response = await worker.fetch(report('{"focus":5}'), env);
    expect(response.status).toBe(400);
    expect(store.has("status:current")).toBe(false);
  });
});

describe("service tokens", () => {
  const SERVICE = { kind: "service", name: "iphone focus status" } as const;

  it.each<{ why: string; request: () => IncomingRequest }>([
    { why: "the gallery", request: () => new Request("https://admin.vishgupta.com/api/gallery") },
    { why: "the editor page", request: () => new Request("https://admin.vishgupta.com/") },
    { why: "who's asking", request: () => new Request("https://admin.vishgupta.com/api/whoami") },
  ])("are refused $why", async ({ request }) => {
    vi.mocked(authenticate).mockResolvedValueOnce(SERVICE);
    const response = await worker.fetch(request(), withContent({}).env);
    expect(response.status).toBe(403);
  });

  it("can't save gallery edits, and nothing is written", async () => {
    vi.mocked(authenticate).mockResolvedValueOnce(SERVICE);
    const { env, store } = withContent({});
    const response = await worker.fetch(save('{"a1":{"alt":"A lake"}}'), env);
    expect(response.status).toBe(403);
    expect(store.has("gallery:edits")).toBe(false);
  });

  it("can report the status", async () => {
    vi.mocked(authenticate).mockResolvedValueOnce(SERVICE);
    const { env, store } = withContent({});
    const response = await worker.fetch(report('{"focus":"Work"}'), env);
    expect(response.status).toBe(200);
    expect(store.has("status:current")).toBe(true);
  });
});
