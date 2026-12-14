import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

const status = (page: Page) => page.getByRole("status", { name: "World status" });
const drawer = (page: Page, index: number) =>
  page.getByLabel("drawer / tier / 0 / " + String(index) + " current opening");
const viewport = (page: Page) => page.getByLabel("Interactive furniture", { exact: true });

test("independent World drawers visibly move and continue under a new writable timeline", async ({
  page,
  context,
}, info) => {
  test.setTimeout(180000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  const rendererErrors: string[] = [];
  const observe = (tab: Page) => {
    tab.on("pageerror", (error) => {
      rendererErrors.push(error.message);
    });
    tab.on("console", (message) => {
      if (message.type() === "error" && /shader|compile|material/iu.test(message.text()))
        rendererErrors.push(message.text());
    });
  };
  observe(page);
  await page.goto("/world.html");
  await page
    .getByRole("combobox", { name: "World type" })
    .selectOption({ value: "furniture-dresser" });
  await page.getByLabel("Drawer tiers").selectOption("4");
  await page.getByLabel("Small top drawers").selectOption("4");
  await page.getByLabel("Lower columns").selectOption("2");
  await page.getByRole("button", { name: "Generate world", exact: true }).click();
  await expect(status(page)).toHaveAttribute("data-view", "furniture", { timeout: 45000 });
  await expect(status(page)).toHaveAttribute("data-world-revision", "1");
  await expect(status(page)).toHaveAttribute("data-collision-ready", "false");
  await expect(page.getByText("1–8 of 10 interactions")).toBeVisible();
  await expect(drawer(page, 1)).toHaveText("0%");
  const origin = await status(page).getAttribute("data-timeline");
  const recipe = await status(page).getAttribute("data-recipe");
  const sibling = await drawer(page, 0).textContent();
  if (!origin || !recipe || !sibling) throw Error("Missing drawer binding");
  const rest = await viewport(page).screenshot({ path: info.outputPath("dresser-rest.png") });
  await page.getByRole("button", { name: "Open drawer / tier / 0 / 1", exact: true }).click();
  await expect(status(page)).toHaveAttribute("data-world-revision", "2", { timeout: 15000 });
  await expect(drawer(page, 1)).toHaveText("100%", { timeout: 30000 });
  await expect(drawer(page, 0)).toHaveText(sibling);
  await expect(drawer(page, 2)).toHaveText("0%");
  await expect(status(page)).toHaveAttribute("data-recipe", recipe);
  const opened = await viewport(page).screenshot({ path: info.outputPath("dresser-open.png") });
  expect(opened.equals(rest)).toBe(false);
  await page.getByRole("button", { name: "Next interactions" }).click();
  await expect(page.getByText("9–10 of 10 interactions")).toBeVisible();
  await page.getByRole("button", { name: "Open drawer / tier / 3 / 1", exact: true }).click();
  await expect(status(page)).toHaveAttribute("data-world-revision", "3", { timeout: 15000 });
  const saved = await page.evaluate(() => {
    const node = document.querySelector<HTMLElement>('[aria-label="World status"]');
    const save = document.querySelector<HTMLButtonElement>("#world-save");
    if (!node || !save || save.disabled) throw Error("Save control unavailable");
    const tick = node.dataset.simulationTick;
    save.click();
    return tick;
  });
  expect(saved).toMatch(/^\d+$/u);
  await expect(page.getByRole("status", { name: "Checkpoint status" })).toHaveText(
    "Checkpoint saved.",
    { timeout: 10000 },
  );
  await page.close();
  const cold = await context.newPage();
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await cold.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  observe(cold);
  await cold.goto("/");
  await cold.getByRole("link", { name: "Continue" }).click();
  await expect(status(cold)).toHaveAttribute("data-resumed-simulation-tick", String(saved), {
    timeout: 45000,
  });
  await expect(status(cold)).toHaveAttribute("data-world-revision", "3");
  await expect(status(cold)).toHaveAttribute("data-recipe", recipe);
  await expect(status(cold)).not.toHaveAttribute("data-timeline", origin);
  await expect(drawer(cold, 1)).toHaveText("100%");
  await expect(drawer(cold, 0)).toHaveText(sibling);
  const search = cold.getByRole("searchbox", { name: "Find furniture interactions" });
  await search.fill("3 / 1");
  await expect(cold.getByLabel("drawer / tier / 3 / 1 current opening")).toHaveText("100%", {
    timeout: 30000,
  });
  await viewport(cold).screenshot({ path: info.outputPath("dresser-resumed.png") });
  await search.fill("");
  await cold.getByRole("button", { name: "Close drawer / tier / 0 / 1", exact: true }).click();
  await expect(status(cold)).toHaveAttribute("data-world-revision", "4", { timeout: 15000 });
  await expect(drawer(cold, 1)).toHaveText("0%", { timeout: 30000 });
  await expect(drawer(cold, 0)).toHaveText(sibling);
  await cold.getByRole("button", { name: "Close world", exact: true }).click();
  await expect(cold.getByRole("group", { name: "Furniture interactions" })).toHaveCount(0);
  expect(rendererErrors).toEqual([]);
});
