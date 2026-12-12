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
  // Borrow this canvas's live context only between the two handoffs.
  // The probe has no post-process target. Count actual offscreen instanced
  // work, not the proposed trees or the opaque colour pass.
  const depth = await viewport.evaluateHandle((node) => {
    if (!(node instanceof HTMLCanvasElement)) throw Error("Missing viewport");
    const gl = node.getContext("webgl2");
    if (!gl) throw Error("Missing terrain WebGL context");
    const submit = gl.drawElementsInstanced.bind(gl);
    const passes: [number, number][] = [];
    let pages = 0,
      triangles = 0;
    gl.drawElementsInstanced = (mode, count, type, offset, instances) => {
      submit(mode, count, type, offset, instances);
      if (mode !== gl.TRIANGLES || !gl.getParameter(gl.FRAMEBUFFER_BINDING)) return;
      if (!pages)
        queueMicrotask(() => {
          passes.push([pages, triangles]);
          pages = triangles = 0;
        });
      pages++;
      triangles += (count / 3) * instances;
    };
    return {
      passes,
      close: () => {
        gl.drawElementsInstanced = submit;
      },
    };
  });
  const westPages = Number(await status.getAttribute("data-tree-draw-meshes"));
  const westTrees = Number(await status.getAttribute("data-tree-instances"));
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
    const trees = Number(await status.getAttribute("data-tree-instances"));
    expect(trees).toBeGreaterThan(0);
    expect(trees).toBeLessThanOrEqual(40);
    // Two shared prototypes per nonempty cell; count work drawn across
    // accepted instances rather than reporting prototype geometry alone.
    expect(Number(await status.getAttribute("data-tree-triangles"))).toBe(128 * trees);
    const pages = Number(await status.getAttribute("data-tree-draw-meshes"));
    expect(pages).toBeLessThanOrEqual(4);
    if (x === 0) {
      await expect
        .poll(() => depth.evaluate((probe) => probe.passes))
        .toContainEqual([pages, 128 * trees]);
      // This seed actually drains into a closed pond in the right tile.
      // Read uploaded triangle counts; a full-cell blue material is not water.
      await expect(status).toHaveAttribute("data-water-meshes", /^[1-2]$/);
      expect(Number(await status.getAttribute("data-water-triangles"))).toBeGreaterThan(0);
    }
    const name = x < 0 ? "upland-west.png" : "upland-east.png";
    await info.attach(name, {
      body: await viewport.screenshot({ path: info.outputPath(name) }),
      contentType: "image/png",
    });
  }
  await depth.evaluate((probe) => {
    probe.passes.length = 0;
  });
  await page.getByRole("button", { name: "View western terrain" }).click();
  await expect(status).toHaveAttribute("data-window-x", "-1");
  await expect(status).toHaveAttribute("data-tree-instances", String(westTrees));
  await expect(status).toHaveAttribute("data-resident-tiles", "2");
  await expect
    .poll(() => depth.evaluate((probe) => probe.passes))
    .toContainEqual([westPages, 128 * westTrees]);
  await depth.evaluate((probe) => {
    probe.close();
  });
  await depth.dispose();
  await page.getByRole("button", { name: "Release probe resources" }).click();
  await expect(status).toHaveText("Resources released");
  await expect(status).toHaveAttribute("data-resident-tiles", "0");
  await expect(status).toHaveAttribute("data-resident-bodies", "0");
  await expect(status).toHaveAttribute("data-collision-ready", "false");
  await expect(status).toHaveAttribute("data-water-meshes", "0");
  await expect(status).toHaveAttribute("data-tree-instances", "0");
  await expect(status).toHaveAttribute("data-tree-draw-meshes", "0");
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

/** Drive the real focused camera and the same worker used by the button. A
 * latest-only burst must not leave a late mesh/body pair from an intermediate
 * window. No player collision, navmesh or whole-cell coverage is inferred. */
test("streams the latest camera window and retains one pair inside the hysteresis band", async ({
  page,
}) => {
  await page.goto("/probe.html?terrain=1&seed=41017");
  const status = page.getByRole("status", { name: "Terrain status" });
  const canvas = page.getByLabel("Generated terrain window");
  await expect(status).toHaveText("Terrain ready", { timeout: 45000 });
  const worker = page.workers()[0];
  await canvas.focus();
  // A held key moves on render time even without keyboard repeat events.
  await page.keyboard.down("d");
  try {
    await expect
      .poll(async () => Number(await status.getAttribute("data-camera-x")))
      .toBeGreaterThanOrEqual(60);
  } finally {
    await page.keyboard.up("d");
  }
  await expect(status).toHaveText("Terrain ready");
  await expect(status).toHaveAttribute("data-window-x", "0");
  // Return to the centre of the shared cell: this is in the deadband, so
  // the viewer must keep the eastern pair instead of reversing at x=32.
  await canvas.evaluate((node) => {
    for (let i = 0; i < 7; i++)
      for (const type of ["keydown", "keyup"])
        node.dispatchEvent(new KeyboardEvent(type, { code: "KeyA", bubbles: true }));
  });
  expect(Number(await status.getAttribute("data-camera-x"))).toBeGreaterThan(24);
  await expect(status).toHaveAttribute("data-completed-windows", "2");
  // Burst W→E→W synchronously in one browser event turn, before any pending
  // shader, worker or Havok callback can finish. Only the final west publishes.
  await canvas.evaluate((node) => {
    const tap = (code: string, count: number) => {
      for (let i = 0; i < count; i++)
        for (const type of ["keydown", "keyup"])
          node.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
    };
    tap("KeyA", 16);
    tap("KeyD", 16);
    tap("KeyA", 16);
  });
  await expect(status).toHaveText("Terrain ready");
  await expect(status).toHaveAttribute("data-window-x", "-1");
  await expect(status).toHaveAttribute("data-completed-windows", "3");
  await expect(status).toHaveAttribute("data-resident-tiles", "2");
  await expect(status).toHaveAttribute("data-resident-bodies", "2");
  await expect(status).toHaveAttribute("data-contact-ray-hits", "2");
  expect(page.workers()).toEqual([worker]);
  await page.getByRole("button", { name: "Release probe resources" }).click();
  await expect(status).toHaveAttribute("data-resident-tiles", "0");
  await expect(status).toHaveAttribute("data-resident-bodies", "0");
  await expect.poll(() => page.workers().length).toBe(0);
});
