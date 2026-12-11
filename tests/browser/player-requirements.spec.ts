import { expect, test } from "@playwright/test";

test("catalog-driven player inputs validate and generate without entering Director JSON", async ({
  page,
}, info) => {
  const external: string[] = [];
  page.on("request", (q) => {
    if (q.url().includes("/api/director/translate")) external.push(q.url());
  });
  await page.goto("/world.html");
  const open = page.getByRole("button", { name: "Edit structured requirements" });
  await open.click();
  const dialog = page.getByRole("dialog", { name: "Structured requirements" });
  const amount = dialog.getByLabel("Argument 2 · length", { exact: true });
  await expect(amount).toHaveValue("0.001");
  await expect(dialog.getByLabel("Argument 1 · entity")).toHaveValue('{"ref":"region"}');
  const apply = dialog.getByRole("button", { name: "Apply requirement" });
  await amount.fill("not a number");
  await apply.click();
  await expect(dialog.getByRole("status")).toContainText("/args/1");
  await expect(amount).toBeFocused();
  await amount.fill("210.0000");
  await dialog.getByLabel("Argument 2 unit").selectOption("cm");
  await dialog.screenshot({ path: info.outputPath("catalog-requirement-desktop.png") });
  await apply.click();
  await expect(dialog).toBeHidden();
  await expect(page.getByLabel("World.Generate JSON")).toBeHidden();
  expect(page.workers()).toHaveLength(0);
  expect(external).toEqual([]);
  // Dismissed edits do not weaken the retained constraint, even when changing its strength.
  await open.click();
  await expect(amount).toHaveValue("210.0000");
  await dialog.getByLabel("Strength", { exact: true }).selectOption("soft");
  await expect(dialog.getByLabel("Priority tier")).toBeVisible();
  await amount.fill("1");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await open.click();
  await expect(amount).toHaveValue("210.0000");
  await expect(dialog.getByLabel("Strength", { exact: true })).toHaveValue("hard");
  await dialog.getByRole("button", { name: "Cancel editing" }).click();
  await page.getByRole("button", { name: "Generate world", exact: true }).click();
  await expect(page.getByRole("status", { name: "World status" })).toHaveText("Terrain ready", {
    timeout: 45000,
  });
});

test("the same requirement editor binds renamed geometry and rejects stale Apply", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/world.html");
  await page.getByLabel("World type").selectOption("terrain-portal");
  await page.getByText("Director JSON", { exact: true }).click();
  await page.getByRole("button", { name: "Build JSON draft" }).click();
  const json = page.getByLabel("World.Generate JSON");
  await expect(json).toBeEnabled();
  await json.fill((await json.inputValue()).replaceAll('"route"', '"curve"'));
  await page.getByRole("button", { name: "Edit structured requirements" }).click();
  const dialog = page.getByRole("dialog", { name: "Structured requirements" });
  await expect(dialog.getByLabel("Argument 2 · geometry")).toHaveValue('{"shape":"curve"}');
  await expect(dialog.getByLabel("Argument 3 · length", { exact: true })).toHaveValue("3");
  await dialog.getByText("Operation JSON schema", { exact: true }).click();
  await expect(dialog.locator("pre")).toContainText("rock:supportsExteriorPassage");
  await expect(dialog.locator("pre")).toContainText("prefixItems");
  await dialog.getByText("Operation JSON schema", { exact: true }).click();
  await dialog.screenshot({ path: info.outputPath("catalog-requirement-narrow.png") });
  expect(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth)).toBe(true);
  const apply = dialog.getByRole("button", { name: "Apply requirement" });
  await apply.evaluate((button) => {
    const input = document.querySelector("#requirement-id");
    if (!(input instanceof HTMLInputElement) || !(button instanceof HTMLButtonElement))
      throw Error("No dialog controls");
    button.click();
    // Web Crypto admission yields. This edit occurs before its promise can return.
    input.value = "updated-after-click";
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await expect(dialog).toBeVisible();
  await apply.click();
  await expect(dialog).toBeHidden();
  expect(await json.inputValue()).toContain('"id":"updated-after-click"');
  expect(await json.inputValue()).toContain('"shape":"curve"');
  await expect(page.getByLabel("Clear width (m)")).toBeHidden();
  await page.getByRole("button", { name: "Use basic form values" }).click();
  await expect(page.getByLabel("Clear width (m)")).toBeVisible();
  await expect(json).toBeDisabled();
  expect(page.workers()).toHaveLength(0);
});
