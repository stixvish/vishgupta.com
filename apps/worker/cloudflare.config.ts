import { bindings, defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "portfolio",
    compatibilityDate: "2026-12-15",
    entrypoint: "src/index.ts",
    observability: {
      enabled: true,
    },
    assets: {
      notFoundHandling: "404-page",
      runWorkerFirst: ["/api/*"],
    },
    env: {
      SPOTIFY_CLIENT_ID: bindings.text("61f593a9a3104104925c1f4dda152f15"),
      SPOTIFY_CLIENT_SECRET: bindings.secret(),
      SPOTIFY_REFRESH_TOKEN: bindings.secret(),
    },
  },
});
