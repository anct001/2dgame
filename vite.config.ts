import { defineConfig } from "vitest/config";

export default defineConfig({
  base: "./",
  test: { include: ["tests/**/*.test.ts"], setupFiles: ["tests/setup_small_map.ts"] },
});
