import { bindings, defineConfig, triggers } from "cf/config";

const KV_CACHE = {
  production: "a97b8084f7cb43c78df852a0ea1724b7",
  preview: "64192c0639bd42d682360be525769977",
};
const KV_CONTENT = {
  production: "73c47fafa48e4b85ac7122133d75ec0d",
  preview: "4b4d34647cd5464b9cc939b54599d196",
};

export default defineConfig(({ isPreview }) => ({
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
    // previews get caching from the dashboard
    cache: {
      enabled: true,
    },
    // previews don't run crons, and cf refuses preview uploads that declare them
    triggers: isPreview ? [] : [triggers.scheduled({ schedule: "0 * * * *" })],
    env: {
      LETTERBOXD_USERNAME: bindings.text("stixvish"),
      SPOTIFY_CLIENT_ID: bindings.text("61f593a9a3104104925c1f4dda152f15"),
      SPOTIFY_CLIENT_SECRET: bindings.secret(),
      SPOTIFY_REFRESH_TOKEN: bindings.secret(),
      WAKATIME_TOKEN: bindings.secret(),
      CONTENT: bindings.kv({
        id: isPreview ? KV_CONTENT.preview : KV_CONTENT.production,
      }),
      IMAGES_ORIGIN: bindings.text("https://img.vishgupta.com"),
      CACHE: bindings.kv({
        id: isPreview ? KV_CACHE.preview : KV_CACHE.production,
      }),
    },
  },
}));
