import { expect, test, type Page } from "@playwright/test";

// Runs against the test-only harness (e2e/viewer-harness), not against a route of the app.
// The GLB comes from another origin (port 4021) to exercise CORS like presigned URLs do.
const APP = "http://localhost:4020";
const GLB = "http://localhost:4021/sample-parts.glb";

interface PixelStats {
  painted: number;
  signature: string;
  corner: string;
}

/** Reads the WebGL canvas (it keeps its drawing buffer) and summarises its pixels. */
async function readCanvas(page: Page): Promise<PixelStats> {
  return page.evaluate(() => {
    const source = document.querySelector<HTMLCanvasElement>(".viewer3d-canvas canvas");
    if (!source) return { painted: 0, signature: "", corner: "" };
    const copy = document.createElement("canvas");
    copy.width = source.width;
    copy.height = source.height;
    const context = copy.getContext("2d")!;
    context.drawImage(source, 0, 0);
    const { data } = context.getImageData(0, 0, copy.width, copy.height);
    const corner = `${data[0]},${data[1]},${data[2]}`;
    let painted = 0;
    let hash = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (`${data[i]},${data[i + 1]},${data[i + 2]}` !== corner) painted += 1;
      hash = (hash * 31 + (data[i] ?? 0) + (data[i + 1] ?? 0) * 3 + (data[i + 2] ?? 0) * 7) | 0;
    }
    return { painted, signature: String(hash), corner };
  });
}

/** Waits until the canvas stops changing (the camera transition lasts 350 ms). */
async function settled(page: Page): Promise<PixelStats> {
  let previous = await readCanvas(page);
  for (let attempt = 0; attempt < 20; attempt += 1) {
    await page.waitForTimeout(300);
    const current = await readCanvas(page);
    if (current.signature === previous.signature) return current;
    previous = current;
  }
  throw new Error("The canvas never settled");
}

test.describe("3D viewer (WebGL in headless Chromium)", () => {
  test("renders the model, changes view and hides a part", async ({ page }) => {
    await page.goto(`${APP}/?glb=${encodeURIComponent(GLB)}`);
    const front = page.getByRole("button", { name: "Frontal" });
    await expect(front).toBeEnabled({ timeout: 30_000 });

    await expect
      .poll(async () => (await readCanvas(page)).painted, { timeout: 15_000 })
      .toBeGreaterThan(2000);
    const initial = await readCanvas(page);

    await front.click();
    await expect(page.getByText("Vista frontal")).toBeAttached();
    await expect.poll(async () => (await readCanvas(page)).signature).not.toBe(initial.signature);
    const frontal = await settled(page);

    await page.getByRole("button", { name: "Restablecer vista" }).click();
    await expect.poll(async () => (await readCanvas(page)).signature).toBe(initial.signature);

    await front.click();
    await expect.poll(async () => (await readCanvas(page)).signature).toBe(frontal.signature);
    const withParts = await settled(page);
    await page.getByLabel("Banca delantera").uncheck();
    await expect.poll(async () => (await readCanvas(page)).signature).not.toBe(withParts.signature);
    const hidden = await settled(page);
    expect(hidden.painted).toBeLessThan(withParts.painted);
    await page.getByLabel("Banca delantera").check();
    await expect.poll(async () => (await readCanvas(page)).signature).toBe(withParts.signature);
  });

  test("uses the background of the dark theme", async ({ page }) => {
    await page.goto(`${APP}/?glb=${encodeURIComponent(GLB)}`);
    await expect(page.getByRole("button", { name: "Frontal" })).toBeEnabled({ timeout: 30_000 });
    await expect.poll(async () => (await readCanvas(page)).painted).toBeGreaterThan(2000);
    const light = await readCanvas(page);
    await page.evaluate(() => {
      document.documentElement.dataset.theme = "dark";
    });
    await expect.poll(async () => (await readCanvas(page)).corner).not.toBe(light.corner);
  });

  test("shows a Spanish error when the download is rejected", async ({ page }) => {
    await page.goto(`${APP}/?glb=${encodeURIComponent("http://localhost:4021/forbidden.glb")}`);
    await expect(page.getByRole("alert")).toContainText("No se pudo cargar el modelo 3D");
    await expect(page.getByRole("button", { name: "Frontal" })).toHaveCount(0);
  });
});
