import { defineConfig } from "@playwright/test";

const executablePath = process.env.CHROME_PATH || undefined;

export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  retries: 0,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:4173/miasteczko/",
    viewport: { width: 1280, height: 720 },
    launchOptions: {
      executablePath,
      args: [
        "--use-gl=angle",
        "--use-angle=swiftshader",
        "--enable-webgl",
        "--ignore-gpu-blocklist",
        "--no-sandbox",
      ],
    },
  },
  webServer: {
    command: "node scripts/serve-dist.mjs",
    url: "http://127.0.0.1:4173/miasteczko/",
    reuseExistingServer: false,
    timeout: 15_000,
  },
});
