import { expect, test, type Locator } from "@playwright/test";
import { archive } from "./player-checkpoint";

const click = (locator: Locator) =>
  locator.evaluate((node) => {
    if (!(node instanceof HTMLElement)) throw Error("Expected a Player control");
    node.click();
  });
const requirement = {
  id: "join",
  op: "routebridge:cross",
  args: [5, 7, 12, 7, 2000, 2750, 150, 1000, 500, 250, 0],
};

test("a portable Composer example reviews, publishes, and reopens a native bridge", async ({
  page,
}) => {
  test.setTimeout(200_000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.context().addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  await page.goto("/world.html?type=site");
  await expect(
    page.getByLabel("World composer tool").getByRole("option", { name: "Standard", exact: true }),
  ).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Review requirement", exact: true })).toHaveCount(
    0,
  );
  await page.locator("#ready-examples").evaluate((node) => {
    if (!(node instanceof HTMLDetailsElement))
      throw Error("Expected the normal Composer example chooser");
    node.open = true;
  });
  await click(page.getByRole("button", { name: "Survey a river crossing", exact: true }));
  await expect(page.getByRole("status", { name: "World status" })).toContainText(
    "Survey a river crossing ready",
  );
  await click(page.getByRole("button", { name: "Generate world", exact: true }));
  const status = page.getByRole("status", { name: "World status" });
  await expect(status).toHaveAttribute("data-world-revision", "1", { timeout: 65_000 });
  await click(page.getByRole("button", { name: "Save checkpoint", exact: true }));
  await expect(page.getByText("Checkpoint saved.", { exact: true })).toBeVisible();
  const baseline = await archive(page);
  const original = new Map(baseline.entries).get(baseline.slot.digest)?.checkpoint;
  expect(original?.head.revision).toBe(1);

  const panel = page.locator(".world-amendment");
  await expect(panel.locator("summary")).toHaveText("Apply a portable requirement");
  await click(panel.locator("summary"));
  const row = page.getByLabel("Portable requirement JSON");
  const review = page.getByRole("button", { name: "Review requirement", exact: true });
  const apply = page.getByRole("button", { name: "Apply reviewed requirement", exact: true });
  const info = page.getByRole("status", { name: "Requirement status" });

  await row.fill(JSON.stringify({ ...requirement, args: [...requirement.args.slice(0, -1), 1] }));
  await click(review);
  await expect(info).toHaveText(
    "The requirement did not verify at this revision. No changes made.",
    { timeout: 30_000 },
  );
  await expect(apply).toBeHidden();
  await expect(status).toHaveAttribute("data-world-revision", "1");
  await expect(page.getByRole("button", { name: "Replace checkpoint", exact: true })).toBeEnabled();
  expect(await archive(page)).toEqual(baseline);

  const rowText = JSON.stringify(requirement);
  await row.fill(rowText);
  await click(review);
  await expect(info).toContainText("The actual surfaces verified", { timeout: 30_000 });
  await expect(panel.locator("pre")).toContainText(rowText);
  await expect(status).toHaveAttribute("data-world-revision", "1");
  await row.fill(rowText + " ");
  await expect(apply).toBeHidden(); // Editing invalidates the review, not the World.
  await click(review);
  await expect(apply).toBeVisible({ timeout: 30_000 });
  await click(apply);
  await expect(status).toHaveText(
    "Verified native bridge · Select a piece to inspect its solid surface.",
    { timeout: 65_000 },
  );
  await expect(status).toHaveAttribute("data-world-revision", "2");
  await expect(status).toHaveAttribute("data-world-source", "amended");
  await expect(panel).toHaveCount(0);
  expect(await archive(page)).toEqual(baseline);
  await click(page.getByRole("button", { name: "Replace checkpoint", exact: true }));
  await expect(page.getByText("Checkpoint saved.", { exact: true })).toBeVisible();
  const stored = await archive(page);
  const retained = new Map(stored.entries).get(stored.slot.digest)?.checkpoint;
  expect(retained?.head.revision).toBe(2);
  expect(retained?.batches[0]).toEqual(original?.batches[0]);
  expect(retained?.batches[1]?.events.map(({ kind }) => kind)).toEqual([
    "Entity.Genesis",
    "Asset.Bind",
  ]);

  await page.goto("/");
  await click(page.getByRole("link", { name: "Continue", exact: true }));
  await expect(status).toHaveText(
    "Verified native bridge · Select a piece to inspect its solid surface.",
    { timeout: 65_000 },
  );
  await expect(status).toHaveAttribute("data-world-source", "restored");
  await expect(status).toHaveAttribute("data-world-revision", "2");
  await expect(page.locator(".world-amendment")).toHaveCount(0);
  expect((await archive(page)).slot.digest).toBe(stored.slot.digest);
  await click(page.getByRole("button", { name: "Close world", exact: true }));
  await expect.poll(() => page.workers().length).toBe(0);
});
