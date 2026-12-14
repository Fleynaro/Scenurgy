import { expect, test } from "@playwright/test";
import type { Locator, Page, TestInfo } from "@playwright/test";

/** Use the ordinary menu and player document, then a new page in the same origin.
 * The scenario must render accepted tiles, not report readiness from storage alone. */
test("creates, explores and cold-continues a saved player world", async ({
  page,
  context,
}, info) => {
  await page.goto("/");
  await page.getByRole("link", { name: "New world" }).click();
  await expect(page).toHaveURL(/\/world\.html$/u);
  const status = page.getByRole("status", { name: "World status" });
  const heading = page.getByRole("heading", { name: "Explore a world" });
  await expect(heading).toBeVisible();
  // Opening setup is cold; no worker or canvas lifecycle exists before Generate.
  expect(page.workers()).toHaveLength(0);
  await expect(page.getByLabel("Generated terrain window")).toBeHidden();
  const seed = page.getByLabel("World seed");
  // Different from the form default and the historical terrain demo seed.
  await seed.fill("41018");
  await page.getByRole("button", { name: "Generate world" }).click();
  await expect(status).toHaveText("Terrain ready", { timeout: 45000 });
  await expect(status).toHaveAttribute("data-world-source", "fresh");
  await expect(status).toHaveAttribute("data-world-seed", "41018");
  await expect(status).toHaveAttribute("data-world-revision", "1");
  await expect(status).toHaveAttribute("data-resident-tiles", "2");
  await expect(status).toHaveAttribute("data-collision-ready", "true");
  expect(page.workers()).toHaveLength(1);

  // The camera crosses the admitted neighborhood using the same worker and World, rather
  // than switching to a second sample scene or silently making another creation request.
  await page.getByRole("button", { name: "View eastern terrain" }).click();
  await expect(status).toHaveAttribute("data-window-x", "0");
  await expect(status).toHaveText("Terrain ready");
  const id = await status.getAttribute("data-world-id"),
    root = await status.getAttribute("data-timeline"),
    recipe = await status.getAttribute("data-recipe");
  if (!id || !recipe || !root) throw Error("Missing checked World identity");
  await page.getByRole("button", { name: "Save checkpoint" }).click();
  await expect(page.getByRole("status", { name: "Checkpoint status" })).toHaveText(
    "Checkpoint saved.",
  );
  await page
    .getByLabel("Generated terrain window")
    .screenshot({ path: info.outputPath("player-terrain.png") });
  await page.getByRole("button", { name: "Close world" }).click();
  await expect.poll(() => page.workers().length).toBe(0);

  // A separate editing attempt cannot damage the existing save, even if Director JSON
  // requests a foreign World right before the normal Continue flow.
  await page.getByText("Director JSON", { exact: true }).click();
  await page.getByRole("button", { name: "Build JSON draft" }).click();
  await expect(status).toHaveText("Draft ready to review. No World has been generated.");
  const editor = page.getByLabel("World.Generate JSON");
  const foreign = (await editor.inputValue()).replace(
    /"world":"[^"]+"/u,
    '"world":"other:foreign"',
  );
  await editor.fill(foreign);
  await page.getByRole("button", { name: "Generate from JSON" }).click();
  await expect(status).toHaveText("Request rejected at /world.");
  expect(page.workers()).toHaveLength(0);

  const cold = await context.newPage();
  await cold.goto("/");
  await cold.getByRole("link", { name: "Continue" }).click();
  const recovered = cold.getByRole("status", { name: "World status" });
  await expect(recovered).toHaveText("Terrain ready", { timeout: 45000 });
  await expect(recovered).toHaveAttribute("data-world-source", "restored");
  await expect(recovered).toHaveAttribute("data-world-id", id);
  await expect(recovered).not.toHaveAttribute("data-timeline", root);
  await expect(recovered).toHaveAttribute("data-world-revision", "1");
  await expect(recovered).toHaveAttribute("data-recipe", recipe);
  await expect(recovered).toHaveAttribute("data-collision-ready", "true");
  await expect(cold.getByLabel("Generated terrain window")).toBeVisible();
  await cold.close();
});

test("empty Continue does not silently generate a replacement world", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Continue" }).click();
  await expect(page.getByRole("status", { name: "World status" })).toHaveText(
    "No saved world yet. Generate a world first.",
  );
  expect(page.workers()).toHaveLength(0);
  await expect(page.getByLabel("Generated terrain window")).toBeHidden();
  await expect(page.getByRole("button", { name: "Generate world" })).toBeEnabled();
});

test("a retired player launch cannot install a late renderer", async ({ page }) => {
  await page.goto("/world.html");
  await expect(page.getByRole("button", { name: "Generate world" })).toBeEnabled();
  // Submit and stop in the same browser turn so this exercises pending import/prepare
  // cancellation deterministically, not a timing guess about the GPU.
  await page.evaluate(() => {
    const form = document.querySelector("#world-form");
    const stop = document.querySelector("#world-stop");
    if (!(form instanceof HTMLFormElement) || !(stop instanceof HTMLButtonElement))
      throw Error("Missing startup controls");
    form.requestSubmit();
    stop.click();
  });
  await expect(page.getByRole("status", { name: "World status" })).toHaveText(
    "World generation cancelled.",
  );
  await expect(page.getByLabel("Generated terrain window")).toBeHidden();
  await expect(page.getByLabel("World seed")).toBeFocused();
  expect(page.workers()).toHaveLength(0);
});

test("director JSON keeps the same authority and starts no renderer until admitted", async ({
  page,
}) => {
  const resources: string[] = [];
  page.on("request", (request) => {
    resources.push(request.url());
  });
  await page.goto("/world.html");
  await page.getByText("Director JSON", { exact: true }).click();
  await page.getByRole("button", { name: "Build JSON draft" }).click();
  const status = page.getByRole("status", { name: "World status" });
  await expect(status).toHaveText("Draft ready to review. No World has been generated.");
  expect(page.workers()).toHaveLength(0);
  const json = page.getByLabel("World.Generate JSON");
  const draft = await json.inputValue();
  // Use raw text, preserving the production gateway's strict parsing and original host seed.
  expect(draft).toContain('"seed":"41017"');
  await json.fill(draft.replace('"seed":"41017"', '"seed":41018'));
  await page.getByRole("button", { name: "Generate from JSON" }).click();
  await expect(status).toHaveText("Request rejected at /seed.");
  await expect(page.getByLabel("Generated terrain window")).toBeHidden();
  expect(page.workers()).toHaveLength(0);
  expect(
    resources.filter((url) => /terrain-view[-.]|compute\.worker|havok|babylonjs/i.test(url)),
  ).toEqual([]);
  await json.fill(draft.replace('"seed":"41017"', '"seed":41017'));
  await page.getByRole("button", { name: "Generate from JSON" }).click();
  await expect(status).toHaveText("Terrain ready", { timeout: 45000 });
  await expect(status).toHaveAttribute("data-world-revision", "1");
  await expect(status).toHaveAttribute("data-world-seed", "41017");
  await expect(status).toHaveAttribute("data-request-hash", /^[a-f\d]{64}$/);
});

/**
 * Inspect the browser's composed pixels, not a renderer's own "ready" flag. Sampling the
 * middle removes the CSS outline; a clear-color-only WebGL canvas must fail even though
 * it may have real dimensions, a render loop and a fully populated DOM report.
 * @param page - The ordinary player document; no fixture or production route is injected.
 * @param viewport - The visible display surface after the install has declared its first paint.
 * @param info - Per-profile artifact destination; images are candidates, never accepted goldens.
 * @param name - Distinguishes the independently opened fresh and restored documents.
 */
async function checkPlayerFrame(
  page: Page,
  viewport: Locator,
  info: TestInfo,
  name: string,
): Promise<void> {
  await expect(viewport).toBeVisible();
  const png = await viewport.screenshot({ path: info.outputPath(name) });
  await info.attach(name, { body: png, contentType: "image/png" });
  const spread = await page.evaluate(async (encoded) => {
    const image = new Image();
    image.src = "data:image/png;base64," + encoded;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = 60;
    canvas.height = 40;
    const painter = canvas.getContext("2d");
    if (!painter) throw Error("Cannot inspect captured player pixels");
    painter.drawImage(
      image,
      image.width * 0.08,
      image.height * 0.08,
      image.width * 0.84,
      image.height * 0.84,
      0,
      0,
      canvas.width,
      canvas.height,
    );
    const rgba = painter.getImageData(0, 0, canvas.width, canvas.height).data;
    const luminance: number[] = [];
    for (let i = 0; i < rgba.length; i += 4) {
      // sRGB luma here only separates distinct rendered regions, it is not a color/art oracle.
      luminance.push(
        0.2126 * (rgba[i] ?? 0) + 0.7152 * (rgba[i + 1] ?? 0) + 0.0722 * (rgba[i + 2] ?? 0),
      );
    }
    luminance.sort((left, right) => left - right);
    // Ignore tiny outliers (a cursor, one stray triangle, edge/shadow noise). Enough of
    // the interior must differ for this to be useful evidence for a player first view.
    return (
      (luminance[Math.floor(luminance.length * 0.95)] ?? 0) -
      (luminance[Math.floor(luminance.length * 0.05)] ?? 0)
    );
  }, png.toString("base64"));
  expect(
    spread,
    "Composited viewport must contain visible surfaces, not just clear color",
  ).toBeGreaterThan(8);
}

/** Go through the shipped player UI, not the geometrical review venue; its standalone picks
 * and Havok probes test different things. A continuation must reopen the same accepted root
 * and projection even after an admitted but physically impossible cut was attempted. */
test("the player opens a terrain passage and cold-continues its checked geometry", async ({
  page,
  context,
}, info) => {
  await page.goto("/");
  await page.getByRole("link", { name: "New world" }).click();
  await expect(page).toHaveURL(/\/world\.html$/u);
  const kind = page.getByRole("combobox", { name: "World type" });
  await kind.selectOption("terrain-portal");
  const status = page.getByRole("status", { name: "World status" });
  const viewport = page.locator("#viewport");

  // Deliberately use the other survey axis, custom width, roof and seed. A shell that ignores
  // form placement and always starts its original X-directed showcase is not the target.
  await page.getByLabel("World seed").fill("41027");
  await page.locator("#portal-from-x").fill("9");
  await page.locator("#portal-from-z").fill("2");
  await page.locator("#portal-to-x").fill("9");
  await page.locator("#portal-to-z").fill("11");
  await page.locator("#portal-width").fill("2");
  await page.locator("#portal-headroom").fill("2");
  await expect(viewport).toBeHidden();
  await page.getByRole("button", { name: "Generate world" }).click();
  await expect(status).toHaveAttribute("data-view", "static-surfaces", { timeout: 45000 });
  await expect(status).toHaveAttribute("data-world-source", "fresh");
  await expect(status).toHaveAttribute("data-visual-ready", "true");
  // The body is installed from independently sealed collision triangles; handing a
  // visible route to an unconstrained free camera would fail the wall check below.
  await expect(status).toHaveAttribute("data-collision-ready", "true");
  await expect(status).toHaveAttribute("data-contact-bodies", "1");
  await expect(status).toHaveAttribute("data-world-seed", "41027");
  await expect(status).toHaveAttribute("data-world-revision", "1");
  await expect(status).toHaveAttribute("data-witness", /^[0-9a-f]{64}$/u);
  await expect(status).toHaveAttribute("data-recipe", /^[0-9a-f]{64}$/u);
  const world = await status.getAttribute("data-world-id"),
    timeline = await status.getAttribute("data-timeline"),
    witness = await status.getAttribute("data-witness"),
    recipe = await status.getAttribute("data-recipe"),
    triangles = await status.getAttribute("data-triangles");
  if (!world || !timeline || !witness || !recipe || !triangles)
    throw Error("Missing committed passage identity");
  // Independent boundary-area oracle for this pinned metre grid: the seed's survey datum
  // has three solid base layers (first seed-draw byte 0x49), topped by a 7 × 7 × 6 rise.
  // The 2 × 2 blind cut runs six covered metres: its mouth and rear wall cancel in area;
  // the floor, roof and two walls add the perimeter times the covered length. A quad is
  // two submitted triangles. The stock showcase opening would have a different count.
  const horizontal = 2 * 12 * 12,
    baseSides = 4 * 12 * 3,
    riseSides = 4 * 7 * 6;
  const cutSides = 2 * (2 + 2) * 6;
  expect(Number(triangles)).toBe(2 * (horizontal + baseSides + riseSides + cutSides));
  await checkPlayerFrame(page, viewport, info, "player-passage-fresh.png");
  await page.getByRole("button", { name: "Walk on ground" }).click();
  await expect(status).toHaveAttribute("data-walk-mode", "walking");
  /** Read the camera host's accepted centre only. The expected centreline, roof and rear wall
   * below come from the submitted dimensions and the independent integer-grid fixture. */
  const centre = async (element: Locator) =>
    (await element.getAttribute("data-walk-centre"))?.split(",").map(Number) ?? [];
  // Observation runs against the displayed World's independently installed optical index.
  // Neither the contact owner nor hidden recipe/part properties enter the player-facing readout.
  await page.getByRole("button", { name: "Look around" }).click();
  const sight = page.getByRole("status", { name: "Visual observation" });
  await expect(sight).toContainText("stone-colored surface", { timeout: 15000 });
  await expect(sight).not.toContainText(/rock:|object:|player:world-/u);
  const observedControls = await page
    .getByRole("group", { name: "Walking controls" })
    .screenshot({ path: info.outputPath("player-sight-controls.png") });
  await info.attach("player-sight-controls.png", {
    body: observedControls,
    contentType: "image/png",
  });
  const start = await centre(status);
  expect(start[0]).toBeCloseTo(9);
  expect(start[2]).toBeCloseTo(2.5);
  await page.keyboard.down("w");
  try {
    // A one-second assertion backoff can walk three extra metres on a fast
    // renderer, leaving the saved eye almost touching the wall. Observe each
    // paint while the key is held, then release it through real browser input.
    await page.waitForFunction(
      () =>
        Number(document.querySelector<HTMLElement>("#status")?.dataset.walkCentre?.split(",")[2]) >
        6,
      undefined,
      { polling: "raf", timeout: 18000 },
    );
  } finally {
    await page.keyboard.up("w");
  }
  // A new accepted eye cannot keep presenting a previous viewpoint's recognition.
  await expect(sight).toBeHidden();
  await checkPlayerFrame(page, viewport, info, "player-passage-interior.png");
  // Look back through the mouth with a real drag. The host maps 0.004 radians per
  // horizontal CSS pixel. Reversing the same drag later restores the forward heading.
  const bounds = await viewport.boundingBox();
  if (!bounds) throw Error("Missing inspection viewport");
  const begin = bounds.x + 100,
    end = begin + Math.PI / 0.004,
    row = bounds.y + bounds.height / 2;
  const turn = async (from: number, to: number): Promise<void> => {
    await page.mouse.move(from, row);
    await page.mouse.down();
    await page.mouse.move(to, row, { steps: 8 });
    await page.mouse.up();
  };
  await turn(begin, end);
  await expect
    .poll(async () => Math.sin(Number(await status.getAttribute("data-walk-yaw"))))
    .toBeLessThan(-0.999);
  await checkPlayerFrame(page, viewport, info, "player-passage-return-view.png");
  await turn(end, begin);
  await expect
    .poll(async () => Math.sin(Number(await status.getAttribute("data-walk-yaw"))))
    .toBeGreaterThan(0.999);
  // Save under the roof. A fresh page must recover this pose and obtain native support again.
  const saved = await centre(status);
  // A late key release should fail as a movement issue, never pass as a
  // photograph of the unlit rear wall. Allow two bounded catch-up frames.
  expect(saved[2]).toBeGreaterThan(6);
  expect(saved[2]).toBeLessThan(7);
  const yaw = Number(await status.getAttribute("data-walk-yaw"));
  const pitch = Number(await status.getAttribute("data-walk-pitch"));
  await page.getByRole("button", { name: "Save checkpoint" }).click();
  await expect(page.getByRole("status", { name: "Checkpoint status" })).toHaveText(
    "Checkpoint saved.",
  );
  await page.getByRole("button", { name: "Close world" }).click();
  await expect(viewport).toBeHidden();

  // On this surveyed substrate each rock column at (5..6, 5..6) is protected. This path is
  // syntactically in bounds and crosses one of them; failure must neither fall back to the
  // stock mouth nor replace the saved, differently oriented cut with a rejected result.
  await kind.selectOption("terrain-portal");
  await page.locator("#portal-from-x").fill("2");
  await page.locator("#portal-from-z").fill("6");
  await page.locator("#portal-to-x").fill("10");
  await page.locator("#portal-to-z").fill("6");
  await page.locator("#portal-width").fill("2");
  await page.locator("#portal-headroom").fill("3");
  await page.getByRole("button", { name: "Generate world" }).click();
  await expect(status).toHaveText(
    "Could not generate world with those requirements. The saved checkpoint was not changed.",
  );
  await expect(viewport).toBeHidden();
  await page.close();

  // The first document and its heap are gone. Only the same-origin browser storage remains:
  // a cached scene or a regenerated default cannot masquerade as a valid continuation.
  const cold = await context.newPage();
  // A phone-sized layout still needs operable controls without obscuring the canvas.
  await cold.setViewportSize({ width: 390, height: 844 });
  await cold.goto("/");
  await cold.getByRole("link", { name: "Continue" }).click();
  const restored = cold.getByRole("status", { name: "World status" });
  await expect(restored).toHaveAttribute("data-view", "static-surfaces", { timeout: 45000 });
  await expect(restored).toHaveAttribute("data-world-source", "restored");
  await expect(restored).toHaveAttribute("data-world-id", world);
  await expect(restored).toHaveAttribute("data-timeline", /^player:resume-/u);
  await expect(restored).not.toHaveAttribute("data-timeline", timeline);
  await expect(restored).toHaveAttribute("data-world-seed", "41027");
  await expect(restored).toHaveAttribute("data-world-revision", "1");
  await expect(restored).toHaveAttribute("data-recipe", recipe);
  await expect(restored).toHaveAttribute("data-witness", witness);
  await expect(restored).toHaveAttribute("data-triangles", triangles);
  await expect(restored).toHaveAttribute("data-visual-ready", "true");
  await expect(restored).toHaveAttribute("data-collision-ready", "true");
  await expect(restored).toHaveAttribute("data-walk-mode", "walking");
  const recovered = await centre(restored);
  expect(recovered[0]).toBeCloseTo(Number(saved[0]), 4);
  expect(recovered[1]).toBeCloseTo(Number(saved[1]), 4);
  expect(recovered[2]).toBeCloseTo(Number(saved[2]), 4);
  expect(Number(await restored.getAttribute("data-walk-yaw"))).toBeCloseTo(yaw, 4);
  expect(Number(await restored.getAttribute("data-walk-pitch"))).toBeCloseTo(pitch, 4);
  await checkPlayerFrame(
    cold,
    cold.getByLabel("Generated terrain passage"),
    info,
    "player-passage-restored.png",
  );
  // Real Chromium touch events hold the mobile pad with no keyboard, page script or test-only
  // teleport. The blind end is at z=11, so a 0.35m capsule must stop before z=10.65.
  const forward = cold.getByRole("button", { name: "Walk forward" });
  await forward.scrollIntoViewIfNeeded();
  const rect = await forward.boundingBox();
  if (!rect) throw Error("Missing walking pad");
  const input = await context.newCDPSession(cold);
  try {
    await input.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }],
    });
    await expect(restored).toHaveAttribute("data-walk-result", "Blocked", { timeout: 18000 });
    const end = await centre(restored);
    expect(end[0]).toBeCloseTo(9);
    expect(end[2]).toBeGreaterThan(10.5);
    expect(end[2]).toBeLessThanOrEqual(10.65);
    await input.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  } finally {
    await input.detach();
  }
  await cold.getByRole("button", { name: "Inspect from outside" }).click();
  await expect(restored).toHaveAttribute("data-walk-mode", "orbit");
  await cold.getByRole("button", { name: "Close world" }).click();
  await expect(forward).toHaveCount(0);
  await expect(restored).toHaveAttribute("data-collision-ready", "false");
  // A valid archive can sit beside an unusable camera preference (an older observer size,
  // a moved/obstructed centre, or corrupt local UI metadata). Inject only a centre deep
  // inside the solid substrate. Continue must still rebuild the original World and offer
  // fresh entry instead of teleporting the observer out through the roof.
  await cold.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open("scenurgy.root-checkpoints", 1);
        open.onerror = () => {
          reject(open.error ?? Error("Cannot open checkpoint database"));
        };
        open.onsuccess = () => {
          const db = open.result,
            tx = db.transaction("checkpoints", "readwrite");
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => {
            db.close();
            reject(tx.error ?? Error("Checkpoint transaction failed"));
          };
          const row = tx
            .objectStore("checkpoints")
            .openCursor(["scenurgy.root-checkpoint-slot.v1", "player.terrain"]);
          row.onsuccess = () => {
            const cursor = row.result;
            if (!cursor) {
              tx.abort();
              return;
            }
            const value = cursor.value as { viewpoint: { centre: number[] } };
            cursor.update({ ...value, viewpoint: { ...value.viewpoint, centre: [6, -1.5, 6] } });
          };
          tx.onabort = () => {
            db.close();
            reject(tx.error ?? Error("Missing camera bookmark"));
          };
        };
      }),
  );
  await cold.reload();
  await expect(restored).toHaveAttribute("data-world-id", world, { timeout: 45000 });
  await expect(restored).toHaveAttribute("data-walk-mode", "orbit");
  await expect(restored).toHaveAttribute("data-collision-ready", "true");
  await cold.getByRole("button", { name: "Walk on ground" }).click();
  expect((await centre(restored))[2]).toBeCloseTo(Number(start[2]), 4);
  await cold.close();
});

/** Refuse movement when the physical backend cannot start. The committed surface and
 * its independent inspection camera remain usable, including on a browser without WASM. */
test("a visible passage with unavailable native physics offers inspection only", async ({
  page,
}) => {
  await page.route(/\.wasm(?:\?|$)/u, (route) => route.abort("failed"));
  await page.goto("/world.html");
  await page.getByRole("combobox", { name: "World type" }).selectOption("terrain-portal");
  await page.getByRole("button", { name: "Generate world" }).click();
  const status = page.getByRole("status", { name: "World status" });
  await expect(status).toHaveAttribute("data-visual-ready", "true", { timeout: 45000 });
  await expect(status).toHaveAttribute("data-collision-ready", "false");
  await expect(status).toHaveAttribute("data-walk-mode", "unavailable");
  await expect(page.getByRole("button", { name: "Walk on ground" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Save checkpoint" })).toBeEnabled();
});
