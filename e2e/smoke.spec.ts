import { expect, test } from "@playwright/test";

test("renders visible 3D pixels without page errors", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => {
    pageErrors.push(error.message);
  });
  page.on("console", (message) => {
    if (message.type() === "error") pageErrors.push(message.text());
  });

  await page.goto("./", { waitUntil: "networkidle" });
  await expect(page.locator("#title")).toHaveText("Miasteczko");

  const canvas = page.locator("#viewport canvas");
  await expect(canvas).toBeVisible();

  const stats = await canvas.evaluate((el) => {
    const htmlCanvas = el as HTMLCanvasElement;
    const gl =
      htmlCanvas.getContext("webgl2") ??
      htmlCanvas.getContext("webgl") ??
      htmlCanvas.getContext("experimental-webgl");
    if (!gl) {
      return {
        width: htmlCanvas.width,
        height: htmlCanvas.height,
        uniqueColors: 0,
      };
    }
    const w = htmlCanvas.width;
    const h = htmlCanvas.height;
    const pixels = new Uint8Array(w * h * 4);
    (gl as WebGLRenderingContext).readPixels(
      0,
      0,
      w,
      h,
      (gl as WebGLRenderingContext).RGBA,
      (gl as WebGLRenderingContext).UNSIGNED_BYTE,
      pixels,
    );
    const colors = new Set<string>();
    const step = Math.max(1, Math.floor((w * h) / 2000));
    for (let i = 0; i < w * h; i += step) {
      const idx = i * 4;
      const r = pixels[idx] ?? 0;
      const g = pixels[idx + 1] ?? 0;
      const b = pixels[idx + 2] ?? 0;
      const a = pixels[idx + 3] ?? 0;
      if (a > 0) {
        colors.add(`${r >> 4},${g >> 4},${b >> 4}`);
      }
    }
    return { width: w, height: h, uniqueColors: colors.size };
  });

  expect(stats.width).toBeGreaterThan(0);
  expect(stats.height).toBeGreaterThan(0);
  expect(stats.uniqueColors).toBeGreaterThanOrEqual(3);
  expect(pageErrors).toEqual([]);

  await page.screenshot({ path: "test-results/e2e-smoke.png" });
});
