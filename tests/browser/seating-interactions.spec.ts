import { expect, test, type Page } from "@playwright/test";

const status = (page: Page) => page.getByRole("status", { name: "World status" });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const seat = (page: Page) => page.getByLabel("Chair occupancy");
const canvas = (page: Page) => page.getByLabel("Seat contact inspection", { exact: true });

async function observe(page: Page, errors: string[]) {
  page.setDefaultTimeout(15000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  page.on("pageerror", (error) => {
    errors.push(error.message);
  });
  page.on("console", (message) => {
    if (message.type() === "error" && /shader|compile|material/iu.test(message.text()))
      errors.push(message.text());
  });
}

test("Player restores a seated actor and gives the other the chair only after egress", async ({
  page,
  context,
}, info) => {
  test.setTimeout(150000);
  const errors: string[] = [];
  await observe(page, errors);
  await page.goto("/world.html");
  await page.getByRole("combobox", { name: "World type" }).selectOption({ value: "seating" });
  await expect(page.getByRole("combobox", { name: "Seat construction" })).toHaveValue(
    "upholstered",
  );
  await button(page, "Generate world").click();
  await expect(status(page)).toHaveAttribute("data-view", "seating", { timeout: 45000 });
  await expect(status(page)).toHaveAttribute("data-world-revision", "1");
  await expect(seat(page)).toHaveText("Available");
  const recipe = await status(page).getAttribute("data-recipe"),
    origin = await status(page).getAttribute("data-timeline");
  if (!recipe || !origin) throw Error("Missing recipe or history");
  const before = await canvas(page).screenshot({ path: info.outputPath("seat-vacant.png") });
  await button(page, "Sit A · Blue").click();
  await expect(button(page, "Sit B · Amber")).toBeDisabled();
  await expect(seat(page)).toHaveText("Seated · A · Blue", { timeout: 30000 });
  await expect(status(page)).toHaveAttribute("data-world-revision", "3");
  const blue = await canvas(page).screenshot({ path: info.outputPath("seat-blue.png") });
  expect(blue.equals(before)).toBe(false);
  const tick = await status(page).getAttribute("data-simulation-tick");
  await button(page, "Save checkpoint").click();
  await expect(page.getByRole("status", { name: "Checkpoint status" })).toHaveText(
    "Checkpoint saved.",
    { timeout: 10000 },
  );
  await page.close();
  const cold = await context.newPage();
  await observe(cold, errors);
  await cold.goto("/");
  await cold.getByRole("link", { name: "Continue" }).click();
  await expect(status(cold)).toHaveAttribute("data-resumed-simulation-tick", String(tick), {
    timeout: 45000,
  });
  await expect(status(cold)).not.toHaveAttribute("data-timeline", origin);
  await expect(status(cold)).toHaveAttribute("data-world-revision", "3");
  await expect(status(cold)).toHaveAttribute("data-recipe", recipe);
  await expect(seat(cold)).toHaveText("Seated · A · Blue");
  await button(cold, "Stand A · Blue").click();
  await expect(button(cold, "Sit B · Amber")).toBeDisabled();
  await expect(seat(cold)).toHaveText("Available", { timeout: 30000 });
  await expect(status(cold)).toHaveAttribute("data-world-revision", "5");
  await button(cold, "Sit B · Amber").click();
  await expect(seat(cold)).toHaveText("Seated · B · Amber", { timeout: 30000 });
  await expect(status(cold)).toHaveAttribute("data-world-revision", "7");
  await expect(status(cold)).toHaveAttribute("data-recipe", recipe);
  const amber = await canvas(cold).screenshot({ path: info.outputPath("seat-amber.png") });
  expect(amber.equals(blue)).toBe(false);
  await button(cold, "Close world").click();
  await expect(cold.getByRole("group", { name: "Seat interactions" })).toHaveCount(0);
  expect(errors).toEqual([]);
});
