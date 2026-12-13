import { expect, test } from "@playwright/test";
import { decodeSpaceLayout } from "@scenurgy/cosmos-pack/world/input";

// Go through the real player, not the inspect-only Gallery links. Adding a
// parented Moon proves the saved view did not merely reload the Solar preset.
test("a custom Solar System generates without terrain and survives cold Continue", async ({
  page,
  context,
}, info) => {
  test.setTimeout(120000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await context.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  await page.goto("/world.html");
  const kind = page.getByRole("combobox", { name: "World type" });
  await expect(kind).toHaveValue("terrain");
  await kind.selectOption({ label: "Cosmos" });
  await page.getByLabel("World seed").fill("70104");
  const example = page.getByRole("combobox", { name: "Cosmos example" });
  const input = page.getByLabel("Space layout · JSON");
  await expect(example.locator("option:enabled")).toHaveCount(6);
  await expect(example).toHaveValue("Solar System");
  await example.selectOption("Binary dawn");
  expect(decodeSpaceLayout(await input.inputValue()).bodies).toHaveLength(3);
  await example.selectOption("Solar System");
  const solar = decodeSpaceLayout(await input.inputValue());
  expect(solar.bodies).toHaveLength(9);
  const moon = {
    id: "Moon",
    builder: "planet",
    parent: "Earth",
    preset: 10,
    radiusM: 1737400,
    orbit: { semiMajorAxisM: 384400000, meanAnomalyDeg: 42, inclinationDeg: 5.15 },
  };
  await input.fill(JSON.stringify({ ...solar, bodies: [...solar.bodies, moon] }));
  await expect(example).toHaveValue("");
  await page.getByRole("button", { name: "Generate world" }).click();
  const status = page.getByRole("status", { name: "World status" });
  const canvas = page.getByLabel("Generated space system");
  await expect(status).toHaveAttribute("data-visual-ready", "true", { timeout: 45000 });
  await expect(canvas).toHaveAttribute("data-ready", "true");
  await expect(canvas).toHaveAttribute("data-stage", "neutral");
  await expect(status).toHaveAttribute("data-view", "cosmos");
  await expect(status).toHaveAttribute("data-world-source", "fresh");
  await expect(status).toHaveAttribute("data-space-projection", "atlas");
  await expect(status).toHaveAttribute("data-bodies", "10");
  await expect(status).toHaveAttribute("data-collision-ready", "false");
  await expect(status).toHaveAttribute("data-witness", /^[0-9a-f]{64}$/u);
  await expect(status).toHaveAttribute("data-recipe", /^[0-9a-f]{64}$/u);
  const origin = await status.getAttribute("data-timeline");
  if (!origin) throw Error("Missing Cosmos timeline");
  const identity = new Map<string, string>();
  for (const key of [
    "world-id",
    "world-seed",
    "witness",
    "recipe",
    "triangles",
    "bodies",
    "source-timeline",
  ]) {
    const value = await status.getAttribute("data-" + key);
    if (!value) throw Error("Missing Cosmos " + key);
    identity.set("data-" + key, value);
  }
  await canvas.screenshot({ path: info.outputPath("solar-with-moon.png") });
  await page.getByRole("button", { name: "View from top" }).click();
  await expect(status).toHaveAttribute("data-angle", "top");
  await page.getByRole("button", { name: "Save checkpoint" }).click();
  await expect(page.getByRole("status", { name: "Checkpoint status" })).toHaveText(
    "Checkpoint saved.",
  );
  await page.getByRole("button", { name: "Close world" }).click();
  await expect(canvas).toBeHidden();
  await expect(status).not.toHaveAttribute("data-recipe", /.+/u);
  await page.close();
  const cold = await context.newPage();
  try {
    await cold.goto("/");
    await cold.getByRole("link", { name: "Continue" }).click();
    const restored = cold.getByRole("status", { name: "World status" });
    await expect(restored).toHaveAttribute("data-visual-ready", "true", { timeout: 45000 });
    await expect(restored).toHaveAttribute("data-world-source", "restored");
    await expect(restored).toHaveAttribute("data-world-revision", "1");
    await expect(restored).toHaveAttribute("data-source-timeline", origin);
    await expect(restored).not.toHaveAttribute("data-timeline", origin);
    for (const [key, value] of identity) await expect(restored).toHaveAttribute(key, value);
    await expect(cold.getByLabel("Generated space system")).toHaveAttribute("data-ready", "true");
    await expect(cold.getByLabel("Generated space system")).toHaveAttribute(
      "data-stage",
      "neutral",
    );
    await cold.getByRole("button", { name: "Close world" }).click();
  } finally {
    await cold.close();
  }
});
