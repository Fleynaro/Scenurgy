import { expect, test } from "@playwright/test";

test("edit stock, assign a new role, and retain a referenced entity on removal", async ({
  page,
}, info) => {
  await page.goto("/world.html");
  await page.getByLabel("World type").selectOption("furnishing");
  const open = page.getByRole("button", { name: "Edit structured requirements" }),
    dialog = page.getByRole("dialog", { name: "Structured requirements" });
  const roleMode = async () => {
    await open.click();
    await dialog.getByLabel("Edit", { exact: true }).selectOption("roles");
  };
  await roleMode();
  await dialog.getByLabel("New role ID").fill("spare");
  await dialog.getByLabel("Entity type", { exact: true }).selectOption("interior:Chair");
  await dialog.screenshot({ path: info.outputPath("stock-editor.png") });
  await dialog.getByRole("button", { name: "Apply role change" }).click();
  await expect(dialog).toBeHidden();
  // The next scoped predicate session discovers the newly admitted role without a JSON round trip.
  await open.click();
  await dialog.locator("#requirement-row").selectOption("");
  await dialog.locator("#requirement-op").selectOption("layout:assigned");
  await dialog.locator("#requirement-operands select").nth(0).selectOption('{"ref":"worktop"}');
  await dialog.locator("#requirement-operands select").nth(1).selectOption('{"ref":"spare"}');
  await dialog.getByRole("button", { name: "Apply requirement" }).click();
  await expect(dialog).toBeHidden();
  await roleMode();
  await dialog.getByLabel("Role action").selectOption("remove");
  await dialog.getByLabel("Current role").selectOption("spare");
  await dialog.getByRole("button", { name: "Apply role change" }).click();
  await expect(dialog.getByRole("status")).toContainText("/constraints/");
  await dialog.getByRole("button", { name: "Cancel editing" }).click();
  await roleMode();
  await dialog.getByLabel("Role action").selectOption("rename");
  await expect(dialog.getByLabel("Current role").locator('option[value="spare"]')).toHaveCount(1);
  await dialog.getByRole("button", { name: "Cancel editing" }).click();
  expect(page.workers()).toHaveLength(0);
  // The admitted stock and its assignment reach the normal publication and rendering path.
  await page.getByRole("button", { name: "Generate world", exact: true }).click();
  await expect(page.getByRole("status", { name: "World status" })).toHaveText("6 pieces ready", {
    timeout: 45000,
  });
  await page
    .getByLabel("Generated furniture layout")
    .screenshot({ path: info.outputPath("generated-stock.png") });
});
