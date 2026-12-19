import { afterEach, describe, expect, it, vi } from "vitest";
import { type AlbumSession, downloadUrl, fetchChanges, resolveAlbum } from "./client.ts";
import { ICloudError, type ICloudErrorKind } from "./errors.ts";

const env = { ICLOUD_ALBUM_TOKEN: "album-token" } as unknown as Env;

const SESSION: AlbumSession = {
  token: "album-token",
  accessToken: "access-token",
  partition: "https://p34-ckdatabasews.icloud.com:443",
  zoneID: { zoneName: "zone", ownerRecordName: "_owner" },
  ownerId: "_owner",
};

const PUBLIC_ALBUM = {
  results: [
    {
      zoneID: SESSION.zoneID,
      ownerIdentity: { userRecordName: "_owner" },
      anonymousPublicAccess: { token: "access-token", databasePartition: SESSION.partition },
    },
  ],
};

// every call to apple answers with this
function answer(body: unknown, status = 200) {
  const fetch = vi.fn(async (_url: string, _init?: RequestInit) => Response.json(body, { status }));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

async function kindOf(promise: Promise<unknown>): Promise<ICloudErrorKind | undefined> {
  try {
    await promise;
  } catch (err) {
    return err instanceof ICloudError ? err.kind : undefined;
  }
  return undefined;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("resolveAlbum", () => {
  it("opens a session on a public album", async () => {
    answer(PUBLIC_ALBUM);
    expect(await resolveAlbum(env)).toEqual(SESSION);
  });

  it.each([401, 403, 404])("treats a %i as an album that isn't public any more", async (status) => {
    answer({}, status);
    expect(await kindOf(resolveAlbum(env))).toBe("not-public");
  });

  it("treats a public album without public access as not public", async () => {
    answer({ results: [{ ...PUBLIC_ALBUM.results[0], anonymousPublicAccess: undefined }] });
    expect(await kindOf(resolveAlbum(env))).toBe("not-public");
  });

  it("treats a server error as apple being unavailable", async () => {
    answer({}, 503);
    expect(await kindOf(resolveAlbum(env))).toBe("unavailable");
  });

  it("treats a failed connection as apple being unavailable", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("network down");
    });
    expect(await kindOf(resolveAlbum(env))).toBe("unavailable");
  });
});

describe("fetchChanges", () => {
  it("returns a page of records with the next token", async () => {
    answer({ zones: [{ records: [{ recordName: "a1" }], syncToken: "next", moreComing: true }] });
    expect(await fetchChanges(SESSION, null)).toEqual({
      records: [{ recordName: "a1" }],
      syncToken: "next",
      moreComing: true,
    });
  });

  it("sends the token it's given, so only changes come back", async () => {
    const fetch = answer({ zones: [{ syncToken: "next" }] });
    await fetchChanges(SESSION, "earlier");
    const body = JSON.parse(String(fetch.mock.calls[0]?.[1]?.body));
    expect(body.zones[0].syncToken).toBe("earlier");
  });

  it("treats a refused token as rejected, so the sync lists everything instead", async () => {
    answer({ zones: [{ serverErrorCode: "BAD_SYNC_CONTINUATION" }] });
    expect(await kindOf(fetchChanges(SESSION, "stale"))).toBe("rejected");
  });

  it("treats a page without a token as rejected", async () => {
    answer({ zones: [{ records: [] }] });
    expect(await kindOf(fetchChanges(SESSION, null))).toBe("rejected");
  });
});

describe("downloadUrl", () => {
  it("fills in apple's file name placeholder", () => {
    // biome-ignore lint/suspicious/noTemplateCurlyInString: apple's placeholder, not a template
    expect(downloadUrl("https://cvws.icloud-content.com/B/x/${f}?o=1")).toBe(
      "https://cvws.icloud-content.com/B/x/photo.jpg?o=1",
    );
  });
});
