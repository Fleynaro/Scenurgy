import { expect, test } from "@playwright/test";

test("an independently fitted crest helmet equips and removes on the Basalt drake", async ({
  page,
}, info) => {
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const viewer = page.locator(".model-viewer");
  const canvas = page.getByLabel("3D model", { exact: true });
  const helmet = "star-wars.patrol.crest";
  await page.goto("/models.html?model=characters-deprecated%2Fspecies");
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30_000 });
  await page.getByLabel("Preset", { exact: true }).selectOption({ label: "Basalt drake" });
  await button("Outfit").click();
  await page
    .getByLabel("Wearable or outfit")
    .selectOption({ label: "Patrol • crest carrier · 9 items" });
  await button("Equip").click();
  await expect(viewer).toHaveAttribute("data-equipped", /star-wars\.patrol\.crest/u, {
    timeout: 30_000,
  });
  await expect(page.getByRole("alert")).toHaveCount(0);
  const equipped = ((await viewer.getAttribute("data-equipped")) ?? "").split(" ").filter(Boolean);
  expect(equipped.filter((id) => id.startsWith("star-wars.patrol."))).toHaveLength(9);
  const angle = page.getByLabel("Camera angle", { exact: true });
  await angle.selectOption("perspective");
  await canvas.screenshot({ path: info.outputPath("drake-crest-carrier.png") });
  await viewer
    .locator('[data-wearable="' + helmet + '"]')
    .getByRole("button", { name: /^Remove /u })
    .click();
  await expect(viewer).toHaveAttribute(
    "data-equipped",
    equipped.filter((id) => id !== helmet).join(" "),
    { timeout: 30_000 },
  );
  await expect(page.getByRole("alert")).toHaveCount(0);
  await angle.selectOption("portrait");
  await canvas.screenshot({ path: info.outputPath("drake-helmet-off.png") });
});
