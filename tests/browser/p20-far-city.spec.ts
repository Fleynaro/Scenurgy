import { expect, test, type Page } from "@playwright/test";
import type { WorldGenesis } from "@scenurgy/world";
import type { GroundViewpoint } from "@scenurgy/player-sdk";
import type { SiteSketch } from "@scenurgy/settlement-pack";
import { siteDraft } from "@scenurgy/settlement-pack/specialists/input";

const pitch = 6.25;
const size = 19;
const demand: SiteSketch = {
  size,
  cellSize: pitch,
  relief: 1.9,
  vegetation: 0.4,
  lakes: 0,
  rivers: 0,
  style: { hue: 192, period: 0.8, richness: 0.4 },
  items: [{ id: "beacon", form: "lamp", pin: [2, 6] }],
  links: [],
  samples: [],
  courses: [
    {
      id: "spine",
      layer: "road",
      vertices: [
        [8, 0],
        [8, 18],
      ],
    },
  ],
  frontages: [
    {
      id: "housing",
      type: "built:Dwelling",
      min: [-10, 1_000_000],
      end: [36, 1_000_040],
      count: [15, 17],
      floors: [1, 2],
      style: { period: 0.16, richness: 0.35, hue: 40 },
    },
  ],
};

/** @param viewport - Public Standard player. @returns The actual installed window. */
async function extend(viewport: Page) {
  await viewport.getByRole("button", { name: "Free flight" }).click({ timeout: 60000 });
  const button = viewport.getByRole("button", { name: "Extend terrain" });
  await button.click();
  await expect(button).toHaveAttribute("data-expansion", "streaming", { timeout: 45000 });
  const status = viewport.locator("#status");
  await expect(status).toHaveAttribute("data-frontier-signature", /^[a-f0-9]{64}$/);
  await expect(status).toHaveAttribute("data-frontier-blocks", "25");
  await expect(status).toHaveAttribute("data-collision-ready", "true");
  await expect(status).toHaveAttribute("data-frontier-peak-running", "3");
  return status.evaluate((node) => Object.fromEntries(Object.entries(node.dataset)));
}

test("Standard cold-continues the actual signed district a million terrain stations from the survey", async ({
  page,
  context,
}, info) => {
  test.setTimeout(150000);
  if (process.env.SCENURGY_NO_GAMEPADS === "1")
    await context.addInitScript({ path: "tools/provider-fixtures/no-gamepads.js" });
  // The browser profile has extra cores, but the signed carrier must still be unique.
  await context.addInitScript(() => {
    Object.defineProperty(navigator, "hardwareConcurrency", { value: 4 });
    Object.defineProperty(navigator, "deviceMemory", { value: 8 });
  });
  const errors: Error[] = [];
  page.on("pageerror", (error) => errors.push(error));
  await page.goto("/world.html?type=site");
  await page.getByLabel("World seed").fill("296361");
  await page.getByRole("button", { name: "Start empty" }).click();
  await page.getByText("Director JSON", { exact: true }).click();
  await page.getByRole("button", { name: "Build JSON draft" }).click();
  const input = page.getByLabel("World.Generate JSON");
  await expect(input).toBeEnabled({ timeout: 30000 });
  const root = JSON.parse(await input.inputValue()) as WorldGenesis & { commandId: string };
  await input.fill(JSON.stringify({ ...siteDraft(root, demand), commandId: root.commandId }));
  await page.getByRole("button", { name: "Generate from JSON" }).click();
  const status = page.locator("#status");
  await expect(status).toHaveAttribute("data-world-revision", "1", { timeout: 45000 });
  await expect(status).toContainText("plots planned beyond the map");
  const near = await extend(page);
  expect(near.frontierPremises).toBe("0");
  expect(Number(near.frontierResidents)).toBeGreaterThanOrEqual(15);
  expect(page.workers()).toHaveLength(1);
  const witness = near.frontierRecipe;
  if (!witness) throw Error("No signed recipe for the camera");
  await page.getByRole("button", { name: "Exit flight" }).click();
  await page.getByRole("button", { name: "Save checkpoint" }).click();
  await expect(page.getByRole("status", { name: "Checkpoint status" })).toHaveText(
    "Checkpoint saved.",
  );
  await page.getByRole("button", { name: "Close world" }).click();
  await expect.poll(() => page.workers().length).toBe(0);

  // Test-only camera relocation. Do not change the World archive, command,
  // source authorization or publisher. Continue must run its normal reader
  // at the new signed coordinates rather than treating this as a new plan.
  const focus = { x: 1, z: 125002 };
  const metres = (pageIndex: number) => (pageIndex + 0.5) * (8 * pitch) - (size * pitch) / 2;
  const centre = [metres(focus.x), 36, metres(focus.z)] as const;
  await page.evaluate(
    async ({ focus, centre, witness }) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open("scenurgy.root-checkpoints", 1);
        open.onerror = () => {
          reject(open.error ?? Error("No checkpoint database"));
        };
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction("checkpoints", "readwrite");
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onabort = () => {
            db.close();
            reject(tx.error ?? Error("Bookmark transaction aborted"));
          };
          const store = tx.objectStore("checkpoints");
          const key = ["scenurgy.root-checkpoint-slot.v1", "player.terrain"];
          const slot = store.get(key);
          slot.onsuccess = () => {
            const saved = slot.result as { digest?: string; generation?: number } | undefined;
            if (!saved?.digest || !saved.generation) {
              tx.abort();
              return;
            }
            const viewpoint = {
              frame: "site:frontier",
              witness,
              focus,
              centre,
              yaw: 0,
              pitch: -0.55,
            } as GroundViewpoint;
            store.put({ ...saved, viewpoint }, key);
          };
        };
      }),
    { focus, centre, witness },
  );

  const cold = await context.newPage();
  cold.on("pageerror", (error) => errors.push(error));
  await cold.goto("/");
  await cold.getByRole("link", { name: "Continue" }).click();
  const far = await extend(cold);
  expect(far.frontierX).toBe(String(focus.x));
  expect(far.frontierZ).toBe(String(focus.z));
  expect(far.worldId).toBe(near.worldId);
  expect(far.worldRevision).toBe("1");
  expect(far.frontierSource).toBe(near.frontierSource);
  expect(far.frontierResidents).toBe(near.frontierResidents);
  expect(Number(far.frontierPremises)).toBeGreaterThanOrEqual(4);
  expect(Number(far.frontierLoads)).toBe(25);
  expect(Number(far.frontierTrips)).toBeLessThan(25);
  // `joined` counts only visible seams on the initial survey's actual ports.
  // None is in this distant window; its own streets still need native support.
  expect(far.frontierJoined).toBe("0");
  expect(Number(far.frontierRoads)).toBeGreaterThan(30);
  const owners = JSON.parse(far.frontierDistricts ?? "[]") as {
    id: string;
    measured: boolean;
  }[];
  expect(owners.filter((owner) => owner.measured).length).toBeGreaterThanOrEqual(4);
  expect(owners.every((owner) => owner.id.startsWith("frontage:housing:"))).toBe(true);
  expect(cold.workers()).toHaveLength(1);
  expect(errors).toEqual([]);
  await info.attach("signed-window", {
    body: JSON.stringify({ near, far }, null, 2),
    contentType: "application/json",
  });
  await cold.screenshot({ path: info.outputPath("signed-far-city.png") });
});
