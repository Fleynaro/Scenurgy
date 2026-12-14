import { expect, test } from "@playwright/test";
test("Home opens independent vector authoring with reversible, editable primitives", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(page.getByRole("link", { name: "New world" })).toHaveAttribute(
    "href",
    "/world.html",
  );
  await page.getByRole("link", { name: "Vector world generator" }).click();
  await expect(page).toHaveURL(/generation\.html$/);
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const board = page.getByRole("application", { name: "Vector drawing board" });
  await expect(board).toBeVisible();
  await page.screenshot({ path: info.outputPath("authoring.png") });
  await button("Clear").click();
  await button("Area").click();
  await page.getByLabel("Draw as").selectOption("forest");
  for (const [x, y] of [
    [57, 52],
    [180, 65],
    [145, 170],
    [68, 182],
  ] as const)
    await board.click({ position: { x, y } });
  await button("Finish (4)").click();
  await expect(page.getByRole("combobox", { name: "Vertex", exact: true })).toContainText("4 / 4");
  await button("Insert vertex").click();
  await expect(page.getByRole("combobox", { name: "Vertex", exact: true })).toContainText("5 / 5");
  await button("Undo").click();
  await expect(page.getByRole("combobox", { name: "Vertex", exact: true })).not.toContainText(
    "5 / 5",
  );
  await button("Line").click();
  await page.getByLabel("Draw as").selectOption("river");
  const box = await board.boundingBox();
  if (!box) throw Error("Missing board");
  await page.mouse.move(box.x + 42, box.y + 230);
  await page.mouse.down();
  await page.mouse.move(box.x + 133, box.y + 257, { steps: 9 });
  await page.mouse.move(box.x + 176, box.y + 222, { steps: 6 });
  await page.mouse.up();
  await expect(page.getByRole("combobox", { name: "Vertex", exact: true })).toContainText("3 / 3");
  await button("Point").click();
  await board.click({ position: { x: 210, y: 146 } });
  await page.getByLabel("Object class").fill("house");
  await button("Validate").click();
  await expect(page.getByRole("status")).toContainText("Map valid");
  const file = page.waitForEvent("download");
  await button("Export").click();
  const path = await (await file).path();
  await button("Clear").click();
  const input = page.locator("input[type=file]");
  await input.setInputFiles(path);
  await expect(page.getByRole("status")).toContainText("Imported 3 features");
  await input.setInputFiles({
    name: "broken.json",
    mimeType: "application/json",
    buffer: Buffer.from("{}"),
  });
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Features · 3" })).toBeVisible();
  await page.setViewportSize({ width: 360, height: 800 });
  await expect(board).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  expect(errors).toEqual([]);
});
