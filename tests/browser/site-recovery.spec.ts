import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import type { WorldReplayCheckpoint } from "@scenurgy/world";

interface Address {
  world: string;
  timeline: string;
  commandId: string;
}
interface Slot {
  generation: number;
  digest: string;
}
interface Archive {
  checkpoint: WorldReplayCheckpoint;
}

/** Read production checkpoints without installing a host, substituting a worker or
 * making any IndexedDB writes. The pointer is a replaceable local publication;
 * it is not a World revision or even proof that a creation receipt exists.
 * @param page - Player origin after saving. @returns Pointer and immutable archives. */
async function archive(page: Page) {
  return page.evaluate(
    () =>
      new Promise<{ slot: Slot; entries: [string, Archive][] }>((resolve, reject) => {
        const open = indexedDB.open("scenurgy.root-checkpoints", 1);
        open.onerror = () => {
          reject(open.error ?? Error("Cannot read checkpoint database"));
        };
        open.onsuccess = () => {
          const db = open.result,
            tx = db.transaction("checkpoints", "readonly"),
            store = tx.objectStore("checkpoints");
          const current = store.get(["scenurgy.root-checkpoint-slot.v1", "player.terrain"]);
          const cursor = store.openCursor();
          const entries: [string, Archive][] = [];
          cursor.onsuccess = () => {
            const row = cursor.result;
            if (!row) return;
            if (typeof row.key === "string") entries.push([row.key, row.value as Archive]);
            row.continue();
          };
          tx.oncomplete = () => {
            db.close();
            resolve({ slot: current.result as Slot, entries });
          };
          tx.onabort = () => {
            db.close();
            reject(tx.error ?? Error("Checkpoint read aborted"));
          };
        };
      }),
  );
}

test("a stopped composition keeps the old save and accepts one corrected field on a fresh grant exactly once", async ({
  page,
  context,
}, info) => {
  // Three real rendering launches share this case, not the default budget for one.
  test.setTimeout(180000);
  await page.goto("/world.html?type=site");
  const status = page.getByRole("status", { name: "World status" });
  const saved = page.getByRole("status", { name: "Checkpoint status" });
  const action = (name: string) => page.getByRole("button", { name, exact: true });
  const generate = action("Generate world");
  await action("Start empty").click();
  await page.getByLabel("World seed").fill("69107");
  await generate.click();
  await expect(status).toHaveText("0 objects ready", { timeout: 45000 });
  const previous = await status.getAttribute("data-world-id");
  await action("Save checkpoint").click();
  await expect(saved).toHaveText("Checkpoint saved.");
  const before = await archive(page);
  expect(before.entries).toHaveLength(1);
  expect(new Map(before.entries).get(before.slot.digest)?.checkpoint.head.world).toBe(previous);
  await action("Close world").click();
  await expect.poll(() => page.workers().length).toBe(0);

  // Prefer a fully admitted, syntactically valid *planning* failure. A
  // field-parse error would not exercise the attempt retirement fence.
  await page.getByLabel("World seed").fill("69108");
  await action("Stone").click();
  await page.getByLabel("Brush value").fill("0.73");
  await page.getByRole("gridcell", { name: /^Cell 3, 6 ·/ }).click();
  await page.getByLabel("Goal or object").selectOption("light");
  await page.getByLabel("New object name").fill("opal");
  await action("Add to sketch").click();
  await action("Place pin").click();
  await page.getByRole("gridcell", { name: /^Cell 9, 13 ·/ }).click();
  await page.getByText("Terrain features & groups", { exact: true }).click();
  await page.getByLabel("Limit across site").selectOption("light");
  await page.getByLabel("Maximum total").fill("0");
  await action("Add limit").click();
  await page.getByText("Director JSON", { exact: true }).click();
  await action("Build JSON draft").click();
  const input = page.getByLabel("World.Generate JSON");
  await expect(input).toBeEnabled();
  const broken = (await input.inputValue()).replace("0.73", "0.730000000000000001");
  expect(broken).toContain("0.730000000000000001");
  expect(broken).toContain('"site:at"');
  expect(broken).toContain('["light",0]');
  await input.fill(broken);

  // The admitted hash is transient on failure. Observe the visible status
  // during the launch instead of inferring an attempted request from the
  // final alert or slowing down the worker with an artificial delay.
  const watcher = await status.evaluateHandle((element) => {
    const admitted: string[] = [];
    const observer = new MutationObserver(() => {
      const hash = element.getAttribute("data-request-hash");
      if (hash) admitted.push(hash);
    });
    observer.observe(element, { attributes: true, attributeFilter: ["data-request-hash"] });
    return { admitted, observer };
  });
  await generate.click();
  await expect(status).toContainText("Your requirements are open in Director JSON.", {
    timeout: 45000,
  });
  await expect(status).toContainText("World generation stopped");
  await expect(status).not.toHaveAttribute("data-request-hash", /./);
  const failed = await watcher.evaluate((w) => w.admitted.slice());
  expect(failed).toHaveLength(1);
  expect(failed[0]).toMatch(/^[0-9a-f]{64}$/);
  await expect.poll(() => page.workers().length).toBe(0);
  expect(await archive(page)).toEqual(before);
  const reopened = await input.inputValue();
  const stale = JSON.parse(broken) as Address;
  const now = JSON.parse(reopened) as Address;
  let expected = broken;
  for (const k of ["world", "timeline", "commandId"] as const) {
    expect(now[k]).not.toBe(stale[k]);
    expected = expected.replace(JSON.stringify(stale[k]), JSON.stringify(now[k]));
  }
  expect(reopened).toBe(expected);
  const correct = (source: string) => source.replace('["light",0]', '["light",1]');
  // An intent with the correct count but the retired address is not an
  // authorization to re-open a consumed root or write over the old save.
  await input.fill(correct(broken));
  await generate.click();
  await expect(status).toContainText("Request rejected at");
  expect(await watcher.evaluate((w) => w.admitted)).toEqual(failed);
  expect(page.workers()).toHaveLength(0);
  expect(await archive(page)).toEqual(before);
  await input.fill(correct(reopened));
  await generate.click();
  await expect(status).toHaveText("1 object ready", { timeout: 45000 });
  await expect(status).toHaveAttribute("data-world-id", now.world);
  await expect(status).toHaveAttribute("data-timeline", now.timeline);
  await expect(status).toHaveAttribute("data-world-revision", "1");
  await expect(status).toHaveAttribute("data-world-seed", "69108");
  const accepted = await status.getAttribute("data-request-hash");
  expect(accepted).toMatch(/^[a-f0-9]{64}$/);
  expect(accepted).not.toBe(failed[0]);
  expect(
    await watcher.evaluate((w) => {
      w.observer.disconnect();
      return w.admitted;
    }),
  ).toEqual([...failed, accepted]);
  await watcher.dispose();
  expect(await archive(page)).toEqual(before);
  await action("Replace checkpoint").click();
  await expect(saved).toHaveText("Checkpoint saved.");
  const after = await archive(page);
  expect(after.slot.generation).toBe(before.slot.generation + 1);
  expect(after.slot.digest).not.toBe(before.slot.digest);
  expect(after.entries).toHaveLength(2);
  const records = new Map(after.entries);
  expect(records.get(before.slot.digest)).toEqual(new Map(before.entries).get(before.slot.digest));
  const checkpoint = records.get(after.slot.digest)?.checkpoint;
  if (!checkpoint) throw Error("New slot must have a matching immutable checkpoint");
  const address = { world: now.world, timeline: now.timeline };
  expect(checkpoint.head).toMatchObject({ ...address, revision: 1, commandCursor: 1 });
  expect(checkpoint.batches).toHaveLength(1);
  expect(checkpoint.receipts).toHaveLength(1);
  const outcome = { commandId: now.commandId, hash: accepted, revision: 1 };
  expect(checkpoint.receipts[0]).toMatchObject({
    ...address,
    kind: "Committed",
    cursor: 1,
    outcome,
  });
  expect(checkpoint.batches[0]).toMatchObject({
    ...address,
    priorRevision: 0,
    revision: 1,
    outcome,
  });
  expect(checkpoint.batches[0]?.outcome.bindings.opal).toBe("site:opal");
  expect(
    checkpoint.batches[0]?.events.filter(
      (e) => e.kind === "Entity.Genesis" && e.entity.id === "site:opal",
    ),
  ).toHaveLength(1);
  await action("Close world").click();
  await page.close();
  const cold = await context.newPage();
  await cold.goto("/");
  await cold.getByRole("link", { name: "Continue" }).click();
  const resumed = cold.getByRole("status", { name: "World status" });
  await expect(resumed).toHaveText("1 object ready", { timeout: 45000 });
  await expect(resumed).toHaveAttribute("data-world-source", "restored");
  await expect(resumed).toHaveAttribute("data-world-id", now.world);
  await expect(resumed).not.toHaveAttribute("data-timeline", now.timeline);
  await expect(resumed).toHaveAttribute("data-world-revision", "1");
  await expect(resumed).toHaveAttribute("data-world-seed", "69108");
  await expect(resumed).toHaveAttribute("data-visual-ready", "true");
  const photo = await cold
    .locator("canvas:visible")
    .screenshot({ path: info.outputPath("retried-world.png") });
  expect(photo.byteLength).toBeGreaterThan(4000);
  expect(await archive(cold)).toEqual(after);
  await cold.close();
});
