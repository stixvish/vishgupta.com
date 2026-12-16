// @ts-check
import { defineConfig } from "astro/config";

// https://astro.build/config
export default defineConfig({
  site: "https://vishgupta.com",
  vite: {
    server: {
      proxy: {
        "/api": "http://localhost:8787",
      },
    },
  },
});
