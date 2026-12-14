import { expect, test } from "@playwright/test";

test("World gate swings through the closed centre in either direction without rebuilding", async ({
  page,
}, info) => {
  test.setTimeout(130000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const errors: string[] = [];
  page.on("pageerror", (error) => {
    errors.push(error.message);
  });
  await page.goto("/world.html");
  await page
    .getByRole("combobox", { name: "World type" })
    .selectOption({ label: "Fence with swinging gate" });
  const opening = page.getByLabel(/^Gate swing/u);
  await expect(opening).toHaveAttribute("inputmode", "text");
  await opening.fill("-38");
  await page.getByLabel(/^Corner turn/u).fill("-21");
  await page.getByRole("button", { name: "Generate world", exact: true }).click();
  const status = page.getByRole("status", { name: "World status" });
  await expect(status).toHaveAttribute("data-view", "fence", { timeout: 45000 });
  const digest = await status.getAttribute("data-recipe");
  if (!digest) throw Error("No retained gate recipe");
  const panel = page.getByRole("group", { name: "Gate interactions" });
  const reading = panel.getByLabel("gate.1 current opening");
  await expect(reading).toHaveText("-38°");
  await expect(panel.getByRole("button", { name: "Close gate.1", exact: true })).toHaveCount(0);
  const viewport = page.getByLabel("Interactive fence", { exact: true });
  await panel.getByRole("button", { name: "Closed gate.1", exact: true }).click();
  await expect(reading).toHaveText("0°", { timeout: 35000 });
  await expect(status).toHaveAttribute("data-world-revision", "2");
  const closed = await viewport.screenshot({ path: info.outputPath("gate-closed.png") });
  await panel.getByRole("button", { name: "Swing +95° gate.1", exact: true }).click();
  await expect(reading).toHaveText("95°", { timeout: 35000 });
  await expect(status).toHaveAttribute("data-world-revision", "3");
  const open = await viewport.screenshot({ path: info.outputPath("gate-open.png") });
  expect(open.equals(closed)).toBe(false);
  // One degree between the shortcuts is a legitimate command too.
  const slider = panel.getByRole("slider", { name: "gate.1 target opening" });
  await slider.press("ArrowLeft");
  await expect(reading).toHaveText("94°", { timeout: 20000 });
  await expect(status).toHaveAttribute("data-world-revision", "4");
  await expect(status).toHaveAttribute("data-recipe", digest);
  await page.getByRole("button", { name: "Close world", exact: true }).click();
  await expect(panel).toHaveCount(0);
  expect(errors).toEqual([]);
});
