import { expect, test, type Page } from "@playwright/test";
import { v3Checkpoint } from "./terrain-v3-source";

// A cold spectator bookmark concerns camera state only. Keep the historical
// receipt and every World event unchanged while selecting a signed distant cell.
const focus = { x: 2041, z: -1137 };
const centre = [focus.x * 64 + 33, 165, focus.z * 64 + 42];
const original = v3Checkpoint[1];
const records = [
  v3Checkpoint[0],
  {
    ...original,
    value: {
      ...original.value,
      viewpoint: { ...original.value.viewpoint, focus, centre },
    },
  },
];

/** @param page - Cold browser client, already at the main menu origin. */
async function install(page: Page) {
  await page.evaluate(
    async (checkpoint) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open("scenurgy.root-checkpoints", 1);
        open.onupgradeneeded = () => open.result.createObjectStore("checkpoints");
        open.onerror = () => {
          reject(open.error ?? Error("Fixture storage failed"));
        };
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction("checkpoints", "readwrite");
          for (const { key, value } of checkpoint)
            tx.objectStore("checkpoints").add(value, typeof key === "string" ? key : [...key]);
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onabort = () => {
            db.close();
            reject(tx.error ?? Error("Fixture transaction aborted"));
          };
        };
      }),
    records,
  );
}

test("G generates a distant signed window on two real workers and restores it with one", async ({
  page,
  context,
}) => {
  /** @param viewport - One fresh browser document. @param cores - Simulated platform CPU hint. */
  async function platform(viewport: Page, cores: number) {
    await viewport.addInitScript((value) => {
      Object.defineProperty(navigator, "hardwareConcurrency", { value });
      Object.defineProperty(navigator, "deviceMemory", { value: 8 });
    }, cores);
  }
  await platform(page, 4);
  await page.goto("/");
  await install(page);
  await page.reload();
  /** @param viewport - Active player. @param workers - Expected compute ceiling.
   * @returns The cold-signed display and physical-work counters, not an editor preset. */
  async function explore(viewport: Page, workers: number) {
    await viewport.getByRole("link", { name: "Continue" }).click();
    const status = viewport.locator("#status");
    await expect(status).toHaveText("Terrain ready", { timeout: 45000 });
    expect(viewport.workers()).toHaveLength(1);
    await viewport.getByRole("button", { name: "Free flight" }).click();
    const extension = viewport.getByRole("button", { name: "Extend terrain" });
    await extension.click();
    await expect(extension).toHaveAttribute("data-expansion", "streaming", { timeout: 40000 });
    await expect(status).toHaveAttribute("data-flight-peak-preparing", String(workers));
    expect(viewport.workers()).toHaveLength(workers);
    await expect(status).toHaveAttribute("data-flight-x", String(focus.x));
    await expect(status).toHaveAttribute("data-flight-z", String(focus.z));
    await expect(status).toHaveAttribute("data-resident-tiles", "25");
    await expect(status).toHaveAttribute("data-flight-loads", "25");
    await expect(status).toHaveAttribute("data-world-revision", "1");
    await expect(status).toHaveAttribute("data-collision-ready", "false");
    await expect(viewport.locator("[data-position]")).toHaveAttribute(
      "data-position",
      centre.join(","),
    );
    return status.evaluate((node) =>
      [
        "flight-recipe",
        "flight-bytes",
        "triangles",
        "tree-instances",
        "water-triangles",
        "flight-cave-triangles",
      ].map((key) => node.getAttribute("data-" + key)),
    );
  }
  const expected = await explore(page, 2);
  expect(expected[0]).toBe(original.value.viewpoint.witness);
  expect(Number(expected[2])).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Exit flight" }).click();
  await expect(page.locator("#status")).toHaveAttribute("data-collision-ready", "true");
  await page.getByRole("button", { name: "Close world" }).click();
  await expect.poll(() => page.workers().length).toBe(0);
  await page.close();
  const cold = await context.newPage();
  await platform(cold, 1);
  await cold.goto("/");
  expect(await explore(cold, 1)).toEqual(expected);
});
