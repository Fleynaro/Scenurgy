import { expect, test } from "@playwright/test";

const layout = {
  count: 3,
  decks: 1,
  seed: 77191,
  rooms: [
    { id: "hub", shape: "box", width: 9, depth: 8 },
    { id: "roomEast", shape: "box", width: 10, depth: 8 },
    { id: "roomNorth", shape: "box", width: 10, depth: 8 },
  ],
  links: [
    {
      id: "alpha",
      from: "hub",
      to: "roomEast",
      bearing: 0,
      run: 7,
      width: 3.5,
      profile: "square",
      door: "split",
      open: false,
    },
    {
      id: "beta",
      from: "hub",
      to: "roomNorth",
      bearing: 90,
      run: 7,
      width: 3.5,
      profile: "square",
      door: "split",
      open: false,
    },
  ],
};

test("the actual Levels eye loses occlusion only through the aperture opened in the journal", async ({
  page,
}) => {
  test.setTimeout(120000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await page.context().addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  await page.goto("/world.html");
  await page
    .getByRole("combobox", { name: "World type" })
    .selectOption({ label: "Levels with interactions" });
  await page.getByLabel("Level layout · JSON").fill(JSON.stringify(layout));
  await page.getByRole("button", { name: "Generate world", exact: true }).click();
  const select = page.getByRole("combobox", { name: "Aperture", exact: true });
  const probe = page.getByRole("button", { name: "Probe visibility" });
  const aim = page.getByRole("button", { name: "Look at aperture" });
  const vision = page.getByLabel("Aperture visibility result");
  await expect(select).toBeVisible({ timeout: 45_000 });
  await select.selectOption("beta");
  await aim.click();
  await probe.click();
  await expect(vision).toHaveText("Blocked", { timeout: 35_000 });
  await expect(vision).toHaveAttribute("data-world-revision", "1");
  await page.getByRole("button", { name: "Open link / beta / gate", exact: true }).click();
  await expect(page.getByLabel("link / beta / gate current opening")).toHaveText("100%");
  await probe.click();
  await expect(vision).toHaveText("Clear");
  await expect(vision).toHaveAttribute("data-world-revision", "2");
  await expect(page.getByText(/Snapshot: revision 2, tick [0-9]+/u)).toBeVisible();
  await select.selectOption("alpha");
  await aim.click();
  await probe.click();
  await expect(vision).toHaveText("Blocked");
});
