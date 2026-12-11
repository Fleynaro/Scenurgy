import { expect, test } from "@playwright/test";

/** Exercise the same designer-visible input and physical graph as the headless tests.
 * Each capture waits for a rendered frame instead of sleeping for a nominal load time. */
test("places a scoped furniture exception, inspects the group and resumes its exact poses", async ({
  page,
  context,
}, info) => {
  await page.goto("/");
  await page.getByRole("link", { name: "New world" }).click();
  await page.getByLabel("World type").selectOption("furnishing");
  await page.getByLabel("World seed").fill("41001");
  await page.getByLabel("First chair direction").selectOption("Face away");
  await page.getByLabel("Chair construction").selectOption("upholstered");
  const status = page.getByRole("status", { name: "World status" });
  await page.getByRole("button", { name: "Generate world" }).click();
  await expect(status).toHaveText("5 pieces ready", { timeout: 45000 });
  await expect(status).toHaveAttribute("data-world-revision", "1");
  await expect(status).toHaveAttribute("data-collision-ready", "false");
  const canvas = page.getByLabel("Generated furniture layout");
  const recipe = await status.getAttribute("data-recipe"),
    root = await status.getAttribute("data-world-id");
  if (!recipe || !root) throw Error("Missing retained group identity");
  expect(page.workers()).toHaveLength(1);
  // Upholstery and timber need distinct native draws. The seat frame itself
  // has many named parts, none of which should force its own draw submission.
  await expect(status).toHaveAttribute("data-draws", "9");
  expect(Number(await status.getAttribute("data-visible-parts"))).toBeGreaterThan(40);
  for (const name of ["Perspective", "Front", "Back", "Left", "Right"]) {
    if (name !== "Perspective") await page.getByRole("button", { name: "View " + name }).click();
    await expect(status).toHaveAttribute("data-view", name);
    const photo = await canvas.screenshot({ path: info.outputPath(name + ".png") });
    // Empty or entirely flat canvases must never count as visual feedback.
    expect(photo.byteLength).toBeGreaterThan(6000);
  }
  await page.getByRole("button", { name: "View Perspective" }).click();
  await expect(status).toHaveAttribute("data-view", "Perspective");
  // Identically named parts exist under four owners. A rendered hit still has
  // to resolve the actual owner and the visible finish, never a scene-wide slot.
  await canvas.click();
  await expect(status).toHaveText(/^layout:.+ · .+ · interior:.+/u);
  await page.getByRole("button", { name: "Save checkpoint" }).click();
  await expect(page.getByRole("status", { name: "Checkpoint status" })).toHaveText(
    "Checkpoint saved.",
  );
  await page.getByRole("button", { name: "Close world" }).click();
  await expect.poll(() => page.workers().length).toBe(0);
  const cold = await context.newPage();
  await cold.setViewportSize({ width: 390, height: 844 });
  await cold.goto("/");
  await cold.getByRole("link", { name: "Continue" }).click();
  const saved = cold.getByRole("status", { name: "World status" });
  await expect(saved).toHaveText("5 pieces ready", { timeout: 45000 });
  await expect(saved).toHaveAttribute("data-world-id", root);
  await expect(saved).toHaveAttribute("data-recipe", recipe);
  await expect(saved).toHaveAttribute("data-world-source", "restored");
  await cold
    .getByLabel("Generated furniture layout")
    .screenshot({ path: info.outputPath("mobile.png") });
  await cold.close();
});
