import { defineConfig } from "@playwright/test";
import { ORIGIN, PORT } from "./e2e/origin";

const executablePath = process.env.CHROME_PATH || undefined;

export default defineConfig({
  testDir: "e2e",
  // The game draws about 10 frames per second with software GL, and fewer on a
  // busy runner. Game state follows the frames, so the waits must be long.
  timeout: 90_000,
  expect: { timeout: 20_000 },
  retries: 0,
  reporter: "list",
  use: {
    baseURL: ORIGIN,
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
    env: { PORT },
    url: ORIGIN,
    reuseExistingServer: false,
    timeout: 15_000,
  },
});
