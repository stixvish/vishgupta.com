// an in-memory stand-in for the worker env; only the KV methods the code uses
export function fakeEnv(entries: Record<string, string> = {}) {
  const store = new Map(Object.entries(entries));
  const cache = {
    async get(key: string, type?: "text" | "json") {
      const value = store.get(key) ?? null;
      return value !== null && type === "json" ? JSON.parse(value) : value;
    },
    async put(key: string, value: string) {
      store.set(key, value);
    },
    async delete(key: string) {
      store.delete(key);
    },
  };
  const env = {
    CACHE: cache,
    SPOTIFY_CLIENT_ID: "client-id",
    SPOTIFY_CLIENT_SECRET: "client-secret",
    SPOTIFY_REFRESH_TOKEN: "refresh-token",
    LETTERBOXD_USERNAME: "stixvish",
    WAKATIME_TOKEN: "waka-token",
  } as unknown as Env;
  return { env, store };
}
