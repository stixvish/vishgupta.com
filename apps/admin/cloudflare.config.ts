import { bindings, defineConfig } from "cf/config";

// the same namespace the portfolio worker reads; this worker is the only writer
const KV_CONTENT_ID = "73c47fafa48e4b85ac7122133d75ec0d";

export default defineConfig(() => ({
  worker: {
    name: "portfolio-admin",
    compatibilityDate: "2026-12-15",
    entrypoint: "src/index.ts",
    observability: { enabled: true },
    domains: ["admin.vishgupta.com"],
    // only reachable through the custom domain, behind access
    workersDev: false,
    previewUrls: false,
    env: {
      CONTENT: bindings.kv({ id: KV_CONTENT_ID }),
    },
  },
}));
