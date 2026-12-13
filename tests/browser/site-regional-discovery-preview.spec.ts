import { expect, test, type Page } from "@playwright/test";
import type { SiteSample, SiteSketch } from "@scenurgy/settlement-pack";
import { siteDraft } from "@scenurgy/settlement-pack/specialists/input";
import type { WorldGenesis } from "@scenurgy/world";

const size = 25;
const samples: SiteSample[] = [];
for (let i = 1; i < size - 1; i++)
  for (const [x, z] of [
    [0, i],
    [size - 1, i],
    [i, 0],
    [i, size - 1],
  ] as const)
    if (x !== 16) samples.push({ at: [x, z], layer: "water", value: 0 });

const survey: SiteSketch = {
  cellSize: 4.125,
  size,
  relief: 0.75,
  vegetation: 0.17,
  style: { hue: 65, period: 0.43, richness: 0.6 },
  samples,
  items: [],
  links: [],
  courses: [],
  lakes: 0,
  rivers: 0,
  features: [{ id: "meltwater", kind: "river" }],
};

async function save(page: Page, name: "Save checkpoint" | "Replace checkpoint") {
  await page.getByRole("button", { name, exact: true }).click();
  await expect(page.getByRole("status", { name: "Checkpoint status" })).toHaveText(
    "Checkpoint saved.",
  );
  return page.evaluate(
    () =>
      new Promise<{ readonly digest: string; readonly generation: number }>((resolve, reject) => {
        const open = indexedDB.open("scenurgy.root-checkpoints", 1);
        open.onerror = () => {
          reject(open.error ?? Error("Checkpoint database unavailable"));
        };
        open.onsuccess = () => {
          const db = open.result;
          const request = db
            .transaction("checkpoints", "readonly")
            .objectStore("checkpoints")
            .get(["scenurgy.root-checkpoint-slot.v1", "player.terrain"]);
          request.onerror = () => {
            db.close();
            reject(request.error ?? Error("Checkpoint result unavailable"));
          };
          request.onsuccess = () => {
            const slot = request.result as { readonly digest: string; readonly generation: number };
            db.close();
            resolve({ digest: slot.digest, generation: slot.generation });
          };
        };
      }),
  );
}

async function openReview(page: Page) {
  await page.getByText("Preview a regional crossing", { exact: true }).click({ timeout: 60000 });
  await page.getByLabel("Entrance X station").fill("12");
  await page.getByLabel("Entrance Z station").fill("1000003");
  await page.getByLabel("Boundary station").fill("16");
}

async function review(page: Page) {
  await page.getByRole("button", { name: "Review regional request" }).click();
  const status = page.getByRole("status", { name: "Regional preview result" });
  await expect(status).toHaveText("Scope reviewed. Nothing has been built or saved.");
  await expect(page.getByRole("dialog", { name: "Regional crossing preview" })).toBeHidden();
  await expect(page.getByText(/Application\.PreviewRegionalCrossing/u)).toBeVisible();
}

async function preview(page: Page) {
  await review(page);
  await page.getByRole("button", { name: "Open reviewed preview" }).click();
  return page.getByRole("dialog", { name: "Regional crossing preview" });
}

test("an explicit regional review renders checked crossing stock without publishing it", async ({
  page,
  context,
}, info) => {
  test.setTimeout(150000);
  page.on("pageerror", (error) => {
    console.error(error);
  });
  page.on("console", (message) => {
    if (message.type() === "error") console.error(message.text());
  });
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await context.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  await page.goto("/world.html?type=site");
  await page.getByLabel("World seed").fill("809253");
  await page.getByRole("button", { name: "Start empty" }).click();
  await page.getByText("Director JSON", { exact: true }).click();
  await page.getByRole("button", { name: "Build JSON draft" }).click();
  const json = page.getByLabel("World.Generate JSON");
  await expect(json).toBeEnabled();
  const initial = JSON.parse(await json.inputValue()) as WorldGenesis & { commandId: string };
  await json.fill(JSON.stringify({ ...siteDraft(initial, survey), commandId: initial.commandId }));
  await page.getByRole("button", { name: "Generate from JSON" }).click();
  const status = page.getByRole("status", { name: "World status" });
  await expect(status).toHaveAttribute("data-world-revision", "1", { timeout: 60000 });
  await expect.poll(() => page.workers().length).toBe(0);
  const before = await save(page, "Save checkpoint");
  expect(before.digest).toMatch(/^[a-f0-9]{64}$/);
  const baseDraws = await status.getAttribute("data-draws");

  await openReview(page);
  await review(page);
  const launch = page.getByRole("button", { name: "Open reviewed preview" });
  const detached = page.locator("dialog.regional-preview");
  // Close in the same browser task, before the real dynamic import and hash
  // can settle. No physics, provider, response or clock is replaced by a stub.
  expect(
    await launch.evaluate((button: HTMLButtonElement) => {
      button.click();
      const dialog = document.querySelector<HTMLDialogElement>("dialog.regional-preview");
      if (!dialog) return false;
      const openedPending = dialog.open && dialog.querySelector("canvas")?.hidden;
      dialog.querySelector("button")?.click();
      return openedPending && !dialog.open;
    }),
  ).toBe(true);
  await expect(detached).toBeHidden();
  await expect(detached).not.toHaveAttribute("data-mesh", /./u);
  await expect(launch).toBeFocused();
  await launch.click();
  const modal = page.getByRole("dialog", { name: "Regional crossing preview" });
  await expect(modal.getByRole("status")).toContainText("Native walk verified both ways", {
    timeout: 60000,
  });
  await expect(modal).toHaveAttribute("data-pages", "2");
  await expect(modal).toHaveAttribute("data-native-ticks", "472");
  await expect(modal.getByLabel("Read-only regional crossing")).toBeVisible();
  const mesh = await modal.getAttribute("data-mesh");
  expect(mesh).toMatch(/^[a-f0-9]{64}$/);
  expect(page.workers()).toHaveLength(0);
  await modal.screenshot({ path: info.outputPath("reviewed-far-crossing.jpg") });
  await page.keyboard.press("Escape");
  await expect(modal).toBeHidden();
  await expect(launch).toBeFocused();
  await expect(detached).not.toHaveAttribute("data-mesh", /./u);
  await expect(status).toHaveAttribute("data-draws", baseDraws ?? "");
  await expect(status).toHaveAttribute("data-world-revision", "1");

  await page.getByLabel("Maximum grade (‰, optional)").fill("0");
  await expect(page.getByRole("button", { name: "Open reviewed preview" })).toBeHidden();
  await preview(page);
  await expect(modal.getByRole("status")).toContainText(
    "cannot meet this grade without changing the terrain",
  );
  await expect(modal.getByLabel("Read-only regional crossing")).toBeHidden();
  await modal.getByRole("button", { name: "Close crossing preview" }).click();
  const after = await save(page, "Replace checkpoint");
  expect(after.generation).toBeGreaterThan(before.generation);
  expect(after.digest).toBe(before.digest);

  // The actual Standard window still starts, contacts and owns its ordinary
  // pages; the modal left no worker memo or preview-native stock behind.
  await page.getByRole("button", { name: "Free flight" }).click();
  const extend = page.getByRole("button", { name: "Extend terrain" });
  await extend.click();
  await expect(extend).toHaveAttribute("data-expansion", "streaming", { timeout: 65000 });
  await expect(status).toHaveAttribute("data-frontier-blocks", "25");
  await expect(status).toHaveAttribute("data-collision-ready", "true");
  await expect(status).toHaveAttribute("data-world-revision", "1");
  await page.getByRole("button", { name: "Exit flight" }).click();
  await page.close();

  const cold = await context.newPage();
  await cold.goto("/");
  await cold.getByRole("link", { name: "Continue", exact: true }).click();
  await expect(cold.getByRole("status", { name: "World status" })).toHaveAttribute(
    "data-world-source",
    "restored",
    { timeout: 60000 },
  );
  await openReview(cold);
  const reopened = await preview(cold);
  await expect(reopened.getByRole("status")).toContainText("Native walk verified both ways", {
    timeout: 60000,
  });
  await expect(reopened).toHaveAttribute("data-mesh", mesh ?? "");
});
