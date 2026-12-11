import { expect, test } from "@playwright/test";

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
