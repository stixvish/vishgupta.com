import { bindings, defineConfig, triggers } from "cf/config";

// the same namespace the portfolio worker reads; this worker is the only writer
const KV_CONTENT_ID = "73c47fafa48e4b85ac7122133d75ec0d";

export default defineConfig(() => ({
  worker: {
    name: "portfolio-admin",
    compatibilityDate: "2026-12-15",
    entrypoint: "src/index.ts",
    observability: { enabled: true },
    domains: ["admin.vishgupta.com"], // only reachable through the custom domain, behind access
    assets: { runWorkerFirst: true }, // every request, the page included, passes the worker's access check before any file is served
    workersDev: false,
    previewUrls: false,
    triggers: [triggers.scheduled({ schedule: "*/10 * * * *" })],
    env: {
      CONTENT: bindings.kv({ id: KV_CONTENT_ID }),
      PHOTOS: bindings.r2({ name: "portfolio-photos" }),
      IMAGES: bindings.images({ dev: { remote: true } }),
      IMAGES_ORIGIN: bindings.text("https://img.vishgupta.com"),
      ICLOUD_ALBUM_TOKEN: bindings.secret(),
      ACCESS_TEAM_DOMAIN: bindings.text("https://stixvish.cloudflareaccess.com"),
      ACCESS_AUD: bindings.text("afa31d2b9b6eea538fe4fb9fd4df8678547cce9d97f90382e3faf72f11bd2b06"),
      ASSETS: bindings.assets(),
    },
  },
}));
