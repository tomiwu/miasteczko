import { defineConfig } from "vitest/config";

export default defineConfig({
  base: "/miasteczko/",
  build: {
    target: "chrome156",
    outDir: "dist",
  },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.ts"],
    coverage: {
      provider: "istanbul",
      reporter: ["json", "text"],
      reportsDirectory: "coverage",
      include: ["src/**/*.ts"],
      exclude: ["src/**/*.test.ts", "src/main.ts"],
      thresholds: {
        lines: 90,
        branches: 85,
      },
    },
  },
});
