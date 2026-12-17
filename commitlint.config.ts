import type { UserConfig } from "@commitlint/types";

export default {
  extends: ["@commitlint/config-conventional"],
  rules: {
    "scope-enum": [
      2,
      "always",
      ["repo", "vscode", "deps", "ci", "web", "worker", "shared", "admin"],
    ],
  },
} satisfies UserConfig;
