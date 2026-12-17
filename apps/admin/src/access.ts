import { createRemoteJWKSet, type JWTPayload, jwtVerify } from "jose";

// access's public signing keys; created once per isolate, and jose refetches them when access rotates keys
let keys: ReturnType<typeof createRemoteJWKSet> | undefined;

function signingKeys(env: Env) {
  keys ??= createRemoteJWKSet(
    new URL("/cdn-cgi/access/certs", env.ACCESS_TEAM_DOMAIN),
  );
  return keys;
}

// local dev has no access in front of it; production requests can't arrive with these hostnames
const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1"]);

export type Caller =
  | { kind: "local" }
  | { kind: "user"; email: string }
  | { kind: "service"; name: string };

// null means reject: no token, a bad signature, the wrong issuer or audience, or an expired token
export async function authenticate(
  request: Request,
  env: Env,
): Promise<Caller | null> {
  if (LOCAL_HOSTNAMES.has(new URL(request.url).hostname)) {
    return { kind: "local" };
  }

  const token = request.headers.get("Cf-Access-Jwt-Assertion");
  if (token === null) {
    return null;
  }

  let payload: JWTPayload;
  try {
    ({ payload } = await jwtVerify(token, signingKeys(env), {
      issuer: env.ACCESS_TEAM_DOMAIN,
      audience: env.ACCESS_AUD,
    }));
  } catch (err) {
    console.warn("rejected access token", err);
    return null;
  }

  // people carry an email; service tokens carry the token's name instead
  if (typeof payload.email === "string") {
    return { kind: "user", email: payload.email };
  }
  if (typeof payload.common_name === "string") {
    return { kind: "service", name: payload.common_name };
  }
  return null;
}
