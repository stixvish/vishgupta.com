import { exportJWK, generateKeyPair, type JWTPayload, SignJWT } from "jose";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { authenticate } from "./access.ts";

const TEAM = "https://test.cloudflareaccess.com";
const AUD = "test-audience";
const KID = "test-key";
const ADMIN_URL = "https://admin.vishgupta.com/api/whoami";

const env = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD } as unknown as Env;

let accessKey: CryptoKey;
let otherKey: CryptoKey;
let jwks: { keys: object[] };

beforeAll(async () => {
  const access = await generateKeyPair("RS256", { extractable: true });
  accessKey = access.privateKey;
  otherKey = (await generateKeyPair("RS256")).privateKey;
  jwks = {
    keys: [{ ...(await exportJWK(access.publicKey)), kid: KID, alg: "RS256" }],
  };
});

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  // the worker fetches access's public keys from the team domain
  vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
    Response.json(jwks),
  );
});

interface TokenOptions {
  issuer?: string;
  audience?: string;
  expiresAt?: number | string;
  key?: CryptoKey;
}

function sign(claims: JWTPayload, options: TokenOptions = {}) {
  return new SignJWT(claims)
    .setProtectedHeader({ alg: "RS256", kid: KID })
    .setIssuer(options.issuer ?? TEAM)
    .setAudience(options.audience ?? AUD)
    .setIssuedAt()
    .setExpirationTime(options.expiresAt ?? "5m")
    .sign(options.key ?? accessKey);
}

function request(token?: string, url = ADMIN_URL) {
  const headers = new Headers();
  if (token !== undefined) {
    headers.set("Cf-Access-Jwt-Assertion", token);
  }
  return new Request(url, { headers });
}

describe("authenticate", () => {
  it("accepts a person logged in through access", async () => {
    const caller = await authenticate(
      request(await sign({ email: "me@example.com" })),
      env,
    );
    expect(caller).toEqual({ kind: "user", email: "me@example.com" });
  });

  it("accepts a service token", async () => {
    const caller = await authenticate(
      request(await sign({ common_name: "focus-shortcut" })),
      env,
    );
    expect(caller).toEqual({ kind: "service", name: "focus-shortcut" });
  });

  it("lets local dev through without a token", async () => {
    expect(
      await authenticate(
        request(undefined, "http://localhost:8788/api/whoami"),
        env,
      ),
    ).toEqual({
      kind: "local",
    });
  });

  it("rejects a request without a token", async () => {
    expect(await authenticate(request(), env)).toBeNull();
  });

  it.each([
    {
      why: "another team's issuer",
      options: { issuer: "https://evil.cloudflareaccess.com" },
    },
    {
      why: "another application's audience",
      options: { audience: "other-app" },
    },
    {
      why: "an expired token",
      options: { expiresAt: Math.floor(Date.now() / 1000) - 60 },
    },
  ])("rejects $why", async ({ options }) => {
    const token = await sign({ email: "me@example.com" }, options);
    expect(await authenticate(request(token), env)).toBeNull();
  });

  it("rejects a token signed with a different key", async () => {
    const token = await sign({ email: "me@example.com" }, { key: otherKey });
    expect(await authenticate(request(token), env)).toBeNull();
  });

  it("rejects a token that isn't a jwt", async () => {
    expect(await authenticate(request("not-a-token"), env)).toBeNull();
  });

  it("rejects a valid token with no identity in it", async () => {
    expect(await authenticate(request(await sign({})), env)).toBeNull();
  });
});
