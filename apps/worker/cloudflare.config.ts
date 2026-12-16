import { defineConfig } from "cf/config";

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
  },
});
