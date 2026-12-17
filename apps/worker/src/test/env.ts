function fakeKv(entries: Record<string, string>) {
  const store = new Map(Object.entries(entries));
  const kv = {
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
  return { kv, store };
}

// an in-memory stand-in for the worker env; only the KV methods the code uses
export function fakeEnv(
  cacheEntries: Record<string, string> = {},
  contentEntries: Record<string, string> = {},
) {
  const cache = fakeKv(cacheEntries);
  const content = fakeKv(contentEntries);
  const env = {
    CACHE: cache.kv,
    CONTENT: content.kv,
    IMAGES_ORIGIN: "https://img.vishgupta.com",
    LETTERBOXD_USERNAME: "stixvish",
    SPOTIFY_CLIENT_ID: "client-id",
    SPOTIFY_CLIENT_SECRET: "client-secret",
    SPOTIFY_REFRESH_TOKEN: "refresh-token",
    WAKATIME_TOKEN: "waka-token",
    OPENXBL_API_KEY: "openxbl-key",
  } as unknown as Env;
  return { env, store: cache.store, content: content.store };
}
