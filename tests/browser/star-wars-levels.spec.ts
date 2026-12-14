import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import type { Page, TestInfo } from "@playwright/test";

/** Wait for the worker result and its actual GPU-backed first frame, not just the form. */
async function resident(page: Page): Promise<number> {
  const status = page.getByRole("region", { name: "Model preview" }).getByRole("status");
  const canvas = page.getByLabel("3D model");
  await expect(status).toContainText("triangles", { timeout: 30_000 });
  await expect(canvas).toHaveAttribute("data-ready", "true", { timeout: 30_000 });
  const count = Number(await status.getAttribute("data-triangles"));
  expect(count).toBeGreaterThan(0);
  return count;
}

/** Capture the Models native export so the output has no inspector or on-screen controls. */
async function capture(
  page: Page,
  info: TestInfo,
  file: string,
  view: "perspective" | "front" | "back" | "top" | "left" | "right",
): Promise<string> {
  await page.getByLabel("Camera angle").selectOption(view);
  await resident(page);
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save PNG" }).click();
  const path = info.outputPath(file);
  await (await pending).saveAs(path);
  const data = await readFile(path);
  // PNG signature plus enough bytes to rule out an accidentally empty capture.
  expect(data.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  expect(data.byteLength).toBeGreaterThan(10_000);
  await info.attach(file, { path, contentType: "image/png" });
  return createHash("sha256").update(data).digest("hex");
}

const models = [
  { id: "theed-power-core", category: "Levels", alternate: "back" },
  { id: "walkway", category: "Levels", alternate: "top" },
  { id: "console", category: "Props", alternate: "front" },
] as const;

for (const { id, category, alternate } of models)
  test(`Star Wars ${id}: opens separately and exports two native views`, async ({ page }, info) => {
    // Mask the optional input on Linux builders without a device daemon; the
    // exact same browser guard is used for storyboards and provider fixtures.
    await page.addInitScript({
      path: fileURLToPath(new URL("../../tools/provider-fixtures/no-gamepads.js", import.meta.url)),
    });
    await page.goto("/models.html");
    await page.getByLabel("Asset pack").selectOption("star-wars");
    await page
      .getByRole("group", { name: "Categories" })
      .getByRole("button", { name: category, exact: true })
      .click();
    const href = "/models.html?model=star-wars%2F" + id;
    const card = page.locator(`a[href="${href}"]`);
    await expect(card).toHaveCount(1);
    await card.click();
    await expect(page).toHaveURL((url) => url.pathname + url.search === href);
    await resident(page);
    const scene = await capture(page, info, id + "-perspective.png", "perspective");
    expect(await capture(page, info, id + "-" + alternate + ".png", alternate)).not.toBe(scene);
    if (id === "theed-power-core") {
      // Show both attached Levels passages and expose their shared floor in
      // the overhead view, without editing either original recipe or mesh.
      const live = page.getByLabel("Live update");
      if (await live.isChecked()) await live.uncheck();
      await page.getByLabel("Preset", { exact: true }).selectOption({ label: "Through the gates" });
      await page.getByLabel("Open roof and viewing side").check();
      await expect(
        page.getByRole("region", { name: "Model preview" }).getByRole("status"),
      ).toHaveText("Draft not applied");
      await page.getByRole("button", { name: "Regenerate", exact: true }).click();
      await resident(page);
      expect(await capture(page, info, "theed-power-core-levels-join.png", "top")).not.toBe(scene);
    }
  });

const nabooModels = [
  { id: "theed-palace-hangar", category: "Levels" },
  { id: "naboo-royal-starship", category: "Vehicles" },
  { id: "naboo-n1-starfighter", category: "Vehicles" },
] as const;

for (const { id, category } of nabooModels)
  test(`Naboo ${id}: opens from its own card and saves a real preview`, async ({ page }, info) => {
    await page.addInitScript({
      path: fileURLToPath(new URL("../../tools/provider-fixtures/no-gamepads.js", import.meta.url)),
    });
    await page.goto("/models.html");
    await page.getByLabel("Asset pack").selectOption("star-wars");
    await page
      .getByRole("group", { name: "Categories" })
      .getByRole("button", { name: category, exact: true })
      .click();
    if (category === "Levels")
      for (const component of ["vault-bay", "docking-alcove", "service-deck", "boarding-stair"])
        await expect(
          page.locator(`a[href="/models.html?model=star-wars%2Ftheed-${component}"]`),
        ).toHaveCount(1);
    const href = "/models.html?model=star-wars%2F" + id;
    const card = page.locator(`a[href="${href}"]`);
    await expect(card).toHaveCount(1);
    await card.click();
    await expect(page).toHaveURL((url) => url.pathname + url.search === href);
    await resident(page);
    const open = await capture(page, info, id + "-perspective.png", "perspective");
    if (id === "theed-palace-hangar") {
      const live = page.getByLabel("Live update");
      if (await live.isChecked()) await live.uncheck();
      await page.getByLabel("Close aircraft opening").check();
      await expect(
        page.getByRole("region", { name: "Model preview" }).getByRole("status"),
      ).toHaveText("Draft not applied");
      await page.getByRole("button", { name: "Regenerate", exact: true }).click();
      await resident(page);
      await page.getByRole("button", { name: "Inspect", exact: true }).click();
      await expect(
        page.locator(".model-details dl > div").filter({ hasText: "Flight opening" }).locator("dd"),
      ).toHaveText("Sealed");
      expect(await capture(page, info, id + "-sealed.png", "back")).not.toBe(open);
    }
  });

test("Theed Royal Palace: joined rooms, real closed exterior and separately editable modules", async ({
  page,
}, info) => {
  await page.addInitScript({
    path: fileURLToPath(new URL("../../tools/provider-fixtures/no-gamepads.js", import.meta.url)),
  });
  await page.goto("/models.html");
  await page.getByLabel("Asset pack").selectOption("star-wars");
  const categories = page.getByRole("group", { name: "Categories" });
  await categories.getByRole("button", { name: "Props", exact: true }).click();
  for (const id of ["throne", "high-back-chair", "council-desk", "urn", "statue", "sconce"])
    await expect(page.locator(`a[href="/models.html?model=star-wars%2Ftheed-${id}"]`)).toHaveCount(
      1,
    );
  await categories.getByRole("button", { name: "Levels", exact: true }).click();
  for (const id of [
    "theed-palace-interiors",
    "theed-palace-bay",
    "theed-palace-column",
    "theed-palace-stairs",
  ])
    await expect(page.locator(`a[href="/models.html?model=star-wars%2F${id}"]`)).toHaveCount(1);
  await page.locator('a[href="/models.html?model=star-wars%2Ftheed-palace"]').click();
  await expect(
    page.getByRole("heading", { name: "Theed Royal Palace", exact: true }),
  ).toBeVisible();
  await resident(page);
  await page.getByRole("button", { name: "Inspect", exact: true }).click();
  const value = (fact: string) =>
    page.locator(".model-details dl > div").filter({ hasText: fact }).locator("dd");
  await expect(value("Connected rooms")).toHaveText("6");
  await expect(value("Passages")).toHaveText("5");
  await expect(value("Open outside exits")).toHaveText("0");
  const closed = await value("Closed outside exits").innerText();
  expect(Number(closed)).toBeGreaterThan(0);
  const cutaway = await capture(page, info, "theed-royal-palace.png", "perspective");

  // Cutaway must affect only the inspection projection. A full rebuild with
  // the roof present should not change the native exterior-door witness.
  await page.getByRole("button", { name: "Parameters", exact: true }).click();
  const live = page.getByLabel("Live update");
  if (await live.isChecked()) await live.uncheck();
  await page.getByLabel("Survey cutaway").uncheck();
  await page.getByRole("button", { name: "Regenerate", exact: true }).click();
  await resident(page);
  await page.getByRole("button", { name: "Inspect", exact: true }).click();
  await expect(value("Open outside exits")).toHaveText("0");
  await expect(value("Closed outside exits")).toHaveText(closed);
  await expect(value("Inspection")).toHaveText("Intact");
  expect(await capture(page, info, "theed-royal-palace-intact.png", "perspective")).not.toBe(
    cutaway,
  );
});

test("Invisible Hand General’s Quarters: live Models card and reusable furnishings", async ({
  page,
}, info) => {
  await page.addInitScript({
    path: fileURLToPath(new URL("../../tools/provider-fixtures/no-gamepads.js", import.meta.url)),
  });
  await page.goto("/models.html");
  await page.getByLabel("Asset pack").selectOption("star-wars");
  const categories = page.getByRole("group", { name: "Categories" });
  await categories.getByRole("button", { name: "Props", exact: true }).click();
  for (const id of [
    "hand-tactical-table",
    "hand-observation-seat",
    "hand-beacon-stand",
    "hand-wing-console",
    "hand-walk-in-console",
  ])
    await expect(page.locator(`a[href="/models.html?model=star-wars%2F${id}"]`)).toHaveCount(1);

  await categories.getByRole("button", { name: "Levels", exact: true }).click();
  for (const id of [
    "observation-deck",
    "observation-dais",
    "observation-station",
    "observation-transfer",
    "observation-runway",
    "invisible-hand-observation-bay",
    "invisible-hand-support-strut",
    "invisible-hand-aft-bulkhead",
    "invisible-hand-transfer-corridor",
    "invisible-hand-transfer-junction",
    "invisible-hand-service-panel",
    "invisible-hand-portal-rib",
    "invisible-hand-shoulder-grille",
    "invisible-hand-inlay-deck",
    "invisible-hand-turbolift-lobby",
    "invisible-hand-turbolift-cabin",
    "invisible-hand-turbolift-shaft",
    "invisible-hand-generals-quarters",
  ])
    await expect(page.locator(`a[href="/models.html?model=star-wars%2F${id}"]`)).toHaveCount(1);
  await page
    .locator('a[href="/models.html?model=star-wars%2Finvisible-hand-generals-quarters"]')
    .click();
  await expect(
    page.getByRole("heading", { name: "Invisible Hand · General’s Quarters", exact: true }),
  ).toBeVisible();
  const perspective = await capture(
    page,
    info,
    "invisible-hand-quarters-perspective.png",
    "perspective",
  );
  expect(await capture(page, info, "invisible-hand-quarters-aft.png", "back")).not.toBe(
    perspective,
  );

  // A materially different arrangement must be rebuildable through normal UI
  // admission, not embedded as a second fixed room mesh.
  const live = page.getByLabel("Live update");
  if (await live.isChecked()) await live.uncheck();
  await page.getByLabel("Preset", { exact: true }).selectOption({ label: "Long gallery" });
  await page.getByRole("button", { name: "Regenerate", exact: true }).click();
  await resident(page);
  expect(await capture(page, info, "invisible-hand-quarters-long.png", "perspective")).not.toBe(
    perspective,
  );
});

test("Invisible Hand Observation Route: stitched corridors and visible lift levels", async ({
  page,
}, info) => {
  await page.addInitScript({
    path: fileURLToPath(new URL("../../tools/provider-fixtures/no-gamepads.js", import.meta.url)),
  });
  await page.goto("/models.html?model=star-wars%2Finvisible-hand-observation-route");
  await expect(
    page.getByRole("heading", { name: "Invisible Hand · Observation Route", exact: true }),
  ).toBeVisible();
  await resident(page);
  await page.getByRole("button", { name: "Inspect", exact: true }).click();
  const fact = (name: string) =>
    page.locator(".model-details dl > div").filter({ hasText: name }).locator("dd");
  await expect(fact("Verified Levels seams")).toHaveText("3");
  await expect(fact("Connected modules")).toHaveText("4");
  await expect(fact("Turbolift landings")).toHaveText("2");
  await expect(fact("Connected landing")).toHaveText("2");
  const original = await capture(page, info, "invisible-hand-observation-route.png", "perspective");
  expect(await capture(page, info, "invisible-hand-observation-route-side.png", "left")).not.toBe(
    original,
  );
  await page.getByRole("button", { name: "Parameters", exact: true }).click();
  const live = page.getByLabel("Live update");
  if (await live.isChecked()) await live.uncheck();
  await page.getByLabel("Preset", { exact: true }).selectOption({ label: "Alternate transfer" });
  await page.getByRole("button", { name: "Regenerate", exact: true }).click();
  await resident(page);
  await page.getByRole("button", { name: "Inspect", exact: true }).click();
  await expect(fact("Verified Levels seams")).toHaveText("3");
  await expect(fact("Turbolift landings")).toHaveText("3");
  expect(await capture(page, info, "invisible-hand-observation-route-bend.png", "top")).not.toBe(
    original,
  );
});

test("Invisible Hand Walk-in Console: standalone Models card", async ({ page }, info) => {
  await page.addInitScript({
    path: fileURLToPath(new URL("../../tools/provider-fixtures/no-gamepads.js", import.meta.url)),
  });
  await page.goto("/models.html?model=star-wars%2Fhand-walk-in-console");
  await expect(page.locator('[data-model="star-wars/hand-walk-in-console"]')).toHaveCount(1);
  await resident(page);
  const open = await capture(page, info, "invisible-hand-walk-in-console.png", "perspective");
  expect(await capture(page, info, "invisible-hand-walk-in-console-top.png", "top")).not.toBe(open);
});

test("Invisible Hand Main Hangar: assembled bay, independent parked craft and real shutter", async ({
  page,
}, info) => {
  await page.addInitScript({
    path: fileURLToPath(new URL("../../tools/provider-fixtures/no-gamepads.js", import.meta.url)),
  });
  await page.goto("/models.html?model=star-wars%2Finvisible-hand-main-hangar-scene");
  await expect(
    page.getByRole("heading", { name: "Invisible Hand · Main Hangar", exact: true }),
  ).toBeVisible();
  await resident(page);
  await page.getByRole("button", { name: "Inspect", exact: true }).click();
  const fact = (name: string) =>
    page.locator(".model-details dl > div").filter({ hasText: name }).locator("dd");
  await expect(fact("Parked vehicles")).toHaveText("3");
  await expect(fact("Crew passages")).toHaveText("2");
  const opened = await capture(page, info, "invisible-hand-main-hangar.png", "perspective");
  await page.getByRole("button", { name: "Parameters", exact: true }).click();
  const live = page.getByLabel("Live update");
  if (await live.isChecked()) await live.uncheck();
  await page.getByLabel("Preset", { exact: true }).selectOption({ label: "Shut-down survey" });
  await page.getByRole("button", { name: "Regenerate", exact: true }).click();
  await resident(page);
  await page.getByRole("button", { name: "Inspect", exact: true }).click();
  await expect(fact("Flight gate")).toHaveText("Shut");
  await expect(fact("Parked vehicles")).toHaveText("0");
  expect(await capture(page, info, "invisible-hand-main-hangar-sealed.png", "top")).not.toBe(
    opened,
  );
});

test("Invisible Hand Forward Bridge: native corridor, physical seal, and inspector export", async ({
  page,
}, info) => {
  await page.addInitScript({
    path: fileURLToPath(new URL("../../tools/provider-fixtures/no-gamepads.js", import.meta.url)),
  });
  await page.goto("/models.html?model=star-wars%2Finvisible-hand-command-bridge");
  await expect(
    page.getByRole("heading", { name: "Invisible Hand · Forward Command Bridge", exact: true }),
  ).toBeVisible();
  await resident(page);
  const fact = (name: string) =>
    page.locator(".model-details dl > div").filter({ hasText: name }).locator("dd");
  await page.getByRole("button", { name: "Inspect", exact: true }).click();
  await expect(fact("Operator banks")).toHaveText("4");
  await expect(fact("Verified fitting mounts")).toHaveText("25");
  await expect(fact("Deck rise (m)")).toHaveText("0.86");
  const open = await capture(page, info, "invisible-hand-command-bridge.png", "perspective");
  await page.getByRole("button", { name: "Parameters", exact: true }).click();
  const live = page.getByLabel("Live update");
  if (await live.isChecked()) await live.uncheck();
  await page
    .getByLabel("Preset", { exact: true })
    .selectOption({ label: "Cold bridge · Sealed aft door" });
  await page.getByRole("button", { name: "Regenerate", exact: true }).click();
  await resident(page);
  await page.getByRole("button", { name: "Inspect", exact: true }).click();
  await expect(fact("Aft entry")).toHaveText("Sealed");
  await expect(fact("Operator banks")).toHaveText("2");
  expect(await capture(page, info, "invisible-hand-command-bridge-sealed.png", "top")).not.toBe(
    open,
  );
});

test("Invisible Hand Escape Pod Access: independently opening hatches and a real bridge joint", async ({
  page,
}, info) => {
  await page.addInitScript({
    path: fileURLToPath(new URL("../../tools/provider-fixtures/no-gamepads.js", import.meta.url)),
  });
  await page.goto("/models.html?model=star-wars%2Finvisible-hand-escape-pod-access");
  await expect(
    page.getByRole("heading", { name: "Invisible Hand · Escape Pod Access", exact: true }),
  ).toBeVisible();
  await resident(page);
  const fact = (name: string) =>
    page.locator(".model-details dl > div").filter({ hasText: name }).locator("dd");
  await page.getByRole("button", { name: "Inspect", exact: true }).click();
  await expect(fact("Capsule hatches")).toHaveText("8");
  await expect(fact("Fully open hatches")).toHaveText("0");
  const before = await capture(page, info, "invisible-hand-escape-pod-standby.png", "perspective");
  await page.getByRole("button", { name: "Parameters", exact: true }).click();
  const live = page.getByLabel("Live update");
  if (await live.isChecked()) await live.uncheck();
  await page
    .getByLabel("Preset", { exact: true })
    .selectOption({ label: "Route from the Forward Bridge" });
  await page.getByRole("button", { name: "Regenerate", exact: true }).click();
  await resident(page);
  await page.getByRole("button", { name: "Inspect", exact: true }).click();
  await expect(fact("Forward bridge seam")).toHaveText("Fitted");
  await expect(fact("Fully open hatches")).toHaveText("1");
  expect(await capture(page, info, "invisible-hand-escape-pod-joined.png", "top")).not.toBe(before);
});

const nextShipModels = [
  {
    id: "invisible-hand-ship-layout",
    label: "Invisible Hand · Ship Layout",
    fact: "Verified Levels seams",
    value: "23",
  },
  {
    id: "invisible-hand-express-turbolift",
    label: "Invisible Hand · Express Turbolift",
    fact: "Levels entries",
    value: "2",
  },
  {
    id: "invisible-hand-broadside-gun-deck",
    label: "Invisible Hand · Broadside Gun Deck",
    fact: "Glazed bays",
    value: "4",
  },
] as const;
for (const { id, label, fact, value } of nextShipModels) {
  test(`Invisible Hand Interior Additions: ${id} opens and renders in Models`, async ({
    page,
  }, info) => {
    await page.addInitScript({
      path: fileURLToPath(new URL("../../tools/provider-fixtures/no-gamepads.js", import.meta.url)),
    });
    await page.goto("/models.html?model=star-wars%2F" + id);
    await expect(page.getByRole("heading", { name: label, exact: true })).toBeVisible();
    await resident(page);
    await page.getByRole("button", { name: "Inspect", exact: true }).click();
    const entry = page.locator(".model-details dl > div").filter({ hasText: fact }).locator("dd");
    await expect(entry).toHaveText(value);
    await capture(page, info, id + ".png", "perspective");
  });
}
