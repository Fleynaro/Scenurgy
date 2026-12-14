import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import type { BrowserContext, Page } from "@playwright/test";
import { build } from "vite";
import type { ArchiveStep } from "./checkpoint-slot.worker";
import type { CheckpointSlotStamp } from "../../apps/client/world/root-checkpoint-store";

/** @param context - Shared origin exercised by independently opened pages. @param production -
 * Build the same test-only ES module for the static server, never ship a diagnostic endpoint.
 * @returns URL of the true IndexedDB and World API harness, not an emulated store. */
async function entry(context: BrowserContext, production: boolean): Promise<string> {
  const source = fileURLToPath(new URL("./checkpoint-slot.worker.ts", import.meta.url));
  await context.route("**/__checkpoint_host", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>Checkpoint API</title>",
    }),
  );
  if (!production) return "/@fs/" + source;
  const result = await build({
    configFile: false,
    logLevel: "error",
    build: {
      write: false,
      rollupOptions: { output: { inlineDynamicImports: true } },
      lib: { entry: source, formats: ["es"], fileName: "checkpoint-fixture" },
    },
  });
  for (const output of Array.isArray(result) ? result : [result]) {
    if ("output" in output)
      for (const chunk of output.output)
        if (chunk.type === "chunk" && chunk.isEntry) {
          await context.route("**/__checkpoint_worker.js", (route) =>
            route.fulfill({ contentType: "text/javascript", body: chunk.code }),
          );
          return "/__checkpoint_worker.js";
        }
  }
  throw new Error("No checkpoint fixture entry");
}

interface StepResult {
  readonly kind: string;
  readonly slot?: CheckpointSlotStamp | null;
  readonly missing?: boolean;
  readonly receipt?: string | null;
}

/** @param page - Actual browsing context. @param url - Public browser test-only worker entry.
 * @param step - One bounded archive action. @returns Its structured-cloned public result. */
function run(page: Page, url: string, step: ArchiveStep): Promise<StepResult> {
  return page.evaluate(
    ({ url, step }) =>
      new Promise<StepResult>((resolve, reject) => {
        const worker = new Worker(url, { type: "module" });
        worker.onmessage = (
          event: MessageEvent<{ ok: true; value: StepResult } | { ok: false; message: string }>,
        ) => {
          worker.terminate();
          if (event.data.ok) resolve(event.data.value);
          else reject(new Error(event.data.message));
        };
        worker.onerror = (error) => {
          worker.terminate();
          reject(new Error(error.message));
        };
        worker.postMessage(step);
      }),
    { url, step },
  );
}

test("checkpoint slots fence competing tabs by receipt prefix and roll back an interrupted publication", async ({
  page,
  context,
}, info) => {
  const url = await entry(context, info.project.name === "chromium-production"),
    other = await context.newPage();
  await Promise.all([page.goto("/__checkpoint_host"), other.goto("/__checkpoint_host")]);
  expect(await run(page, url, { kind: "Read" })).toEqual({ kind: "Read", slot: null });
  const initial = (await run(page, url, { kind: "Write", expected: null })).slot;
  if (!initial) throw new Error("Missing initial slot");
  expect(initial).toMatchObject({
    generation: 1,
    head: { revision: 0, commandCursor: 0, seed: "18446744073709551617" },
  });
  // Both tabs opened the exact same stamp and make incompatible receipt-only progress at
  // revision zero. Checking revision alone would permit both to overwrite each other's slot.
  const commands = ["fixture:left", "fixture:right"] as const;
  const rows = await Promise.all([
    run(page, url, { kind: "Write", expected: initial, command: commands[0] }),
    run(other, url, { kind: "Write", expected: initial, command: commands[1] }),
  ]);
  expect(rows.map((row) => row.kind).sort()).toEqual(["Conflict", "Saved"]);
  const won = rows.findIndex((row) => row.kind === "Saved"),
    accepted = rows[won]?.slot;
  if (!accepted) throw new Error("Winner did not return the durable stamp");
  expect(accepted.digest).not.toBe(initial.digest);
  expect(accepted).toMatchObject({
    generation: 2,
    head: { revision: 0, commandCursor: 1, nextSequence: 1 },
  });
  await other.close();
  const reopened = await context.newPage();
  await reopened.goto("/__checkpoint_host");
  expect(await run(reopened, url, { kind: "Read" })).toEqual({ kind: "Read", slot: accepted });
  for (const [index, command] of commands.entries()) {
    const after = await run(reopened, url, { kind: "Restore", digest: accepted.digest, command });
    expect(after).toMatchObject({
      kind: "Restored",
      receipt: index === won ? "Cancelled" : null,
      head: { parent: { revision: 0, commandCursor: 1 } },
    });
  }
  // Both native put requests succeed, then the transaction aborts before completion. Old
  // slot and archive survive, the new snapshot does not, and no successful save is acknowledged.
  expect(
    await run(reopened, url, {
      kind: "Write",
      expected: accepted,
      command: "fixture:aborted",
      abortAfterWrites: true,
    }),
  ).toEqual({
    kind: "Aborted",
    missing: true,
    slot: accepted,
  });
  const back = (await run(page, url, { kind: "Write", expected: accepted })).slot;
  expect(back).toMatchObject({ generation: 3, digest: initial.digest });
  // A second visit to A has the same exact digest as A1, but does not revive its stale writer.
  expect(
    await run(reopened, url, { kind: "Write", expected: initial, command: "fixture:stale" }),
  ).toEqual({ kind: "Conflict" });
});

test("a worker can archive more than one page of terminal receipts with no event revisions", async ({
  page,
  context,
}, info) => {
  const url = await entry(context, info.project.name === "chromium-production");
  await page.goto("/__checkpoint_host");
  expect(await run(page, url, { kind: "LongPrefix" })).toMatchObject({
    kind: "Restored",
    receipt: "Cancelled",
    slot: { head: { revision: 0, commandCursor: 113, nextSequence: 1 } },
  });
});

test("reopens five retained restrictions on a full survey through the actual browser archive", async ({
  page,
  context,
}, info) => {
  const url = await entry(context, info.project.name === "chromium-production");
  await page.goto("/__checkpoint_host");
  const saved = await run(page, url, { kind: "WriteSurvey" });
  expect(saved.kind).toBe("Saved");
  // run() terminates the first worker before the second opens the slot.
  const restored = await run(page, url, { kind: "ReadSurvey" });
  expect(restored.slot).toEqual(saved.slot);
  expect(restored).toMatchObject({
    kind: "Restored",
    tiles: 2304,
    owners: ["fixture:beacon"],
    limits: [5, 4, 3, 2, 1],
    latest: 1,
    inherited: "Committed",
    slot: {
      head: { revision: 6, commandCursor: 6 },
      simulation: { schemaVersion: 1, revision: 6, tick: 72 },
    },
  });
});
