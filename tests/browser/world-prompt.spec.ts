import { expect, test } from "@playwright/test";

const endpoint = "**/api/world-prompt";
const proposed = {
  version: 1,
  seed: 478,
  mode: "interior",
  features: [
    { id: "Entry", kind: "point", role: "entry", at: { x: 24, z: 22 }, yaw: 0 },
    { id: "Quiet-hall", kind: "point", role: "room", at: { x: 64, z: 72 }, width: 14, depth: 12 },
    {
      id: "Path",
      kind: "line",
      role: "corridor",
      width: 3,
      points: [
        { x: 24, z: 22 },
        { x: 64, z: 22 },
        { x: 64, z: 72 },
      ],
    },
  ],
};

test("reviews an admitted prompt map before applying it and can undo replacement", async ({
  page,
}) => {
  const requests: unknown[] = [];
  await page.route(endpoint, async (route) => {
    if (route.request().method() === "HEAD") {
      await route.fulfill({ status: 204, headers: { "x-scenurgy-translation": "1" } });
      return;
    }
    requests.push(route.request().postDataJSON());
    await route.fulfill({ json: { kind: "map", map: proposed } });
  });
  await page.goto("/generation.html");
  await page.getByRole("button", { name: "Prompt to map", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Prompt to map" });
  const prompt =
    "Build an entrance that connects to a quiet hall through a bent corridor, seed 478.";
  await dialog.getByLabel("World description").fill(prompt);
  await dialog.getByRole("button", { name: "Draft map" }).click();
  await expect(dialog.getByLabel("Proposed vector JSON")).toHaveValue(/Quiet-hall/u);
  expect(requests).toEqual([{ prompt, seed: 321 }]);
  // The inaccessible background still has the previous drawing until the
  // user uses the proposal; a response never starts a geometry job itself.
  await expect(page.locator(".layers").getByText("Core", { exact: true })).toBeVisible();
  await expect(page.locator(".layers").getByText("Quiet-hall", { exact: true })).toHaveCount(0);
  await dialog.getByRole("button", { name: "Use draft" }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole("button", { name: "Interior", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator(".layers").getByText("Quiet-hall", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Validate", exact: true }).click();
  await expect(page.getByText(/^Map valid/u)).toBeVisible();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.locator(".layers").getByText("Core", { exact: true })).toBeVisible();
});

test("unconfigured and structurally invalid replies never replace the local drawing", async ({
  page,
}) => {
  let enabled = false;
  let posts = 0;
  await page.route(endpoint, async (route) => {
    if (route.request().method() === "HEAD") {
      await route.fulfill(
        enabled ? { status: 204, headers: { "x-scenurgy-translation": "1" } } : { status: 404 },
      );
      return;
    }
    posts++;
    await route.fulfill({
      json: { kind: "map", map: { ...proposed, features: [{ id: "bad", role: "magic" }] } },
    });
  });
  await page.goto("/generation.html");
  await page.getByRole("button", { name: "Prompt to map", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Prompt to map" });
  await dialog.getByLabel("World description").fill("Build a compact remote station.");
  await dialog.getByRole("button", { name: "Draft map" }).click();
  await expect(dialog.getByRole("alert")).toContainText("not enabled");
  expect(posts).toBe(0);
  enabled = true;
  await dialog.getByRole("button", { name: "Draft map" }).click();
  await expect(dialog.getByRole("alert")).toContainText("did not pass validation");
  expect(posts).toBe(1);
  await expect(dialog.getByRole("button", { name: "Use draft" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(page.locator(".layers").getByText("Core", { exact: true })).toBeVisible();
});
