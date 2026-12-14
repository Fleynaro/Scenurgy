import { expect, test, type Page } from "@playwright/test";

async function card(page: Page, name: string) {
  await page.getByRole("searchbox", { name: "Search models" }).fill(name);
  const entry = page
    .locator(".model-card")
    .filter({ has: page.getByRole("heading", { name, exact: true }) });
  const cover = entry.locator(".model-cover");
  await expect(cover).toHaveAttribute("data-loaded", "true");
  await cover.scrollIntoViewIfNeeded();
  return { entry, cover };
}

test("generated covers turn left to right in the grid, without opening a model", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/models.html");
  const { entry, cover } = await card(page, "Soap dish");
  await expect(cover).toHaveAttribute("data-preview-source", "generated");
  await expect(cover).toHaveAttribute("data-orbit", "false");
  const box = await cover.boundingBox();
  if (!box) throw Error("Missing preview bounds");
  const y = box.y + box.height / 2;
  const frame = cover.locator(".preview-frames");

  await page.mouse.move(box.x + 1, y);
  await expect(frame).toHaveAttribute("data-frame", "0");
  const atlas = await frame.evaluate(async (element) => {
    const url = getComputedStyle(element).backgroundImage.slice(5, -2);
    const decoder = new Image();
    decoder.src = url;
    await decoder.decode();
    return url;
  });
  const left = await cover.screenshot();
  await page.mouse.move(box.x + box.width * 0.55, y);
  await expect(frame).toHaveAttribute("data-frame", "13");
  await page.mouse.move(box.x + box.width - 2, y);
  await expect(frame).toHaveAttribute("data-frame", "23");
  expect(await frame.evaluate((element) => getComputedStyle(element).backgroundImage)).toContain(
    atlas,
  );
  expect(await cover.screenshot()).not.toEqual(left);
  await expect(page).toHaveURL(/\/models\.html$/);
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await entry.getByRole("heading", { name: "Soap dish" }).hover();
  await expect(cover).toHaveAttribute("data-orbit", "false");
  await expect(cover.locator("img")).toBeVisible();
  await entry.getByRole("button", { name: "Enlarge preview for Soap dish" }).click();
  await expect(page.getByRole("dialog", { name: "Soap dish preview" })).toBeVisible();
  await expect(page.getByRole("dialog").locator(".preview-frames")).toHaveCount(0);
});

test("reduced motion and on-demand previews stay still on pointer movement", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/models.html");
  const { cover } = await card(page, "Soap dispenser");
  await cover.hover();
  await expect(cover).toHaveAttribute("data-orbit", "false");
  await expect(cover.locator("img")).toBeVisible();

  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.getByRole("searchbox", { name: "Search models" }).fill("");
  await page.getByRole("combobox", { name: "Preview loading" }).selectOption("manual");
  const lazy = page.locator(".model-card").first();
  const lazyCover = lazy.locator(".model-cover");
  await lazyCover.hover();
  await expect(lazyCover).not.toHaveAttribute("data-preview-source", "generated");
  await expect(lazyCover).toHaveAttribute("data-orbit", "false");
  await expect(lazy.getByRole("button", { name: /^Generate preview for / })).toBeVisible();
});
