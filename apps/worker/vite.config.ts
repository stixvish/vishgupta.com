import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite";

export default defineConfig({
  // the built astro site becomes this worker's static assets
  publicDir: "../web/dist",
  server: {
    port: 8787,
    strictPort: true,
  },
  plugins: [cloudflare()],
});
