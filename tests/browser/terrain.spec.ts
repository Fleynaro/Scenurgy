import { expect, test } from "@playwright/test";

/** Real page, traced worker, transferred mesh buffers, and a presented
 * Babylon frame. Logical commitment alone must never satisfy this case. */
test("renders and releases adjacent World terrain at mixed resolution", async ({ page }, info) => {
  await page.goto("/probe.html?terrain=1&seed=41017");
  const status = page.getByRole("status", { name: "Terrain status" });
  await expect(status).toHaveText("Terrain ready", { timeout: 45000 });
  await expect(status).toHaveAttribute("data-window-x", "-1");
  await expect(status).toHaveAttribute("data-world-revision", "1");
  await expect(status).toHaveAttribute("data-collision-ready", "true");
  await expect(status).toHaveAttribute("data-resident-tiles", "2");
  expect(page.workers()).toHaveLength(1);
  const pin = await status.getAttribute("data-recipe");
  expect(pin).toMatch(/^[a-f0-9]{64}$/);
  const viewport = page.getByLabel("Generated terrain window");
  for (const x of [-1, 0] as const) {
    if (x === 0) await page.getByRole("button", { name: "View eastern terrain" }).click();
    await expect(status).toHaveAttribute("data-window-x", String(x));
    await expect(status).toHaveAttribute("data-visual-ready", "true");
    // Physics always uses one independent fixed-detail recipe per cell, even
    // though screen detail changes. Each hit must identify the exact native body.
    await expect(status).toHaveAttribute("data-contact-ray-hits", "2");
    await expect(status).toHaveAttribute("data-resident-bodies", "2");
    // Both windows submit one detail-16 and one detail-8 tile. The renderer
    // reports installed index counts; counts are not estimated from camera distance.
    await expect(status).toHaveAttribute("data-triangles", "1232");
    expect(await status.getAttribute("data-recipe")).toBe(pin);
    const name = x < 0 ? "upland-west.png" : "upland-east.png";
    await info.attach(name, {
      body: await viewport.screenshot({ path: info.outputPath(name) }),
      contentType: "image/png",
    });
  }
  await page.getByRole("button", { name: "View western terrain" }).click();
  await expect(status).toHaveAttribute("data-window-x", "-1");
  await expect(status).toHaveAttribute("data-resident-tiles", "2");
  await page.getByRole("button", { name: "Release probe resources" }).click();
  await expect(status).toHaveText("Resources released");
  await expect(status).toHaveAttribute("data-resident-tiles", "0");
  await expect(status).toHaveAttribute("data-resident-bodies", "0");
  await expect(status).toHaveAttribute("data-collision-ready", "false");
  await expect.poll(() => page.workers().length).toBe(0);
});

/** Loss of the native backend is an observable capability failure, not a reason
 * to hide the terrain or claim it is a walkable flat plane. */
test("shows terrain when the Havok resource cannot be fetched", async ({ page }) => {
  await page.route(/HavokPhysics[^/]*[.]wasm/i, (route) => route.abort());
  await page.goto("/probe.html?terrain=1&seed=41017");
  const status = page.getByRole("status", { name: "Terrain status" });
  await expect(status).toHaveText("Terrain visible; static contact unavailable", {
    timeout: 45000,
  });
  await expect(status).toHaveAttribute("data-visual-ready", "true");
  await expect(status).toHaveAttribute("data-collision-ready", "false");
  await expect(status).toHaveAttribute("data-resident-bodies", "0");
  await page.getByRole("button", { name: "View eastern terrain" }).click();
  await expect(status).toHaveAttribute("data-window-x", "0");
  await expect(status).toHaveText("Terrain visible; static contact unavailable");
});
