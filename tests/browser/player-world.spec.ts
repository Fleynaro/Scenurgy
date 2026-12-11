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
  // This viewer uploads static surfaces; claiming collision readiness here would equate
  // a picture with a native runtime lease that the player has not installed.
  await expect(status).toHaveAttribute("data-collision-ready", "false");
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
  await expect(restored).toHaveAttribute("data-collision-ready", "false");
  await checkPlayerFrame(
    cold,
    cold.getByLabel("Generated terrain passage"),
    info,
    "player-passage-restored.png",
  );
  await cold.close();
});
