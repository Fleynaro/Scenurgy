import { expect, it } from "vitest";
import { parseWorldSeed } from "@scenurgy/contracts";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { siteForLock } from "../../../apps/client/composition/site-installation";
import { allocatePlayerDraft } from "../../../apps/client/player/capabilities/contract";
import {
  playerCapabilities,
  resolvePlayerCatalog,
} from "../../../apps/client/player/capabilities/registry";

// Actual site 1.4 pin issued before the first independently installed stock.
// Deliberately not read from the active kit or a preset which will be re-authored.
const historical = "ec8e4e5ecc1826b42cb877d268f0cb365a2378331ca9448b97ef4054ca4957af";

it("reopens and replays a stock-only World without consulting newly installed suppliers", async () => {
  const id = "01234567-0000-4000-8000-000000000347";
  const context = allocatePlayerDraft(parseWorldSeed(223), id);
  const { capability, genesis } = await resolvePlayerCatalog(historical, context);
  expect(genesis.catalog).toBe(historical);
  expect(playerCapabilities.filter((v) => v.id === "site")).toHaveLength(1);
  const fields = new Map([
    [
      "sketch",
      JSON.stringify({
        size: 12,
        cellSize: 3,
        style: { period: 0.4, richness: 0.6, hue: 80 },
        relief: 0,
        vegetation: 0,
        lakes: 0,
        rivers: 0,
        samples: [],
        links: [],
        items: [{ id: "residence", form: "shelter", floors: 2 }],
      }),
    ],
  ]);
  const reviewed = await capability.author(context.seed, id, fields);
  expect((await capability.admission(context)).metadata.lock).toBe(historical);
  expect((await capability.review(context, reviewed.command)).hash).toBe(reviewed.hash);
  const recovered = await capability.editFields?.recover(reviewed);
  if (!recovered) throw Error("Missing historical form");
  expect((await capability.author(context.seed, id, recovered)).hash).toBe(reviewed.hash);
  const world = new WorldJournal(genesis);
  const host = await installedWorldGeneration();
  const stop = new AbortController().signal;
  expect(await host.handle(world, reviewed.command, stop)).toMatchObject({ kind: "Committed" });
  const cold = WorldJournal.recover(genesis, structuredClone(world.captureRootCheckpoint()));
  const kit = await siteForLock(cold.head().catalog);
  expect((await restoreSite(cold, undefined, kit)).plan.placed).toMatchObject([
    { id: "residence", form: "house", floors: 2 },
  ]);
  expect(await host.handle(cold, reviewed.command, stop)).toMatchObject({
    kind: "GenerationFinalized",
  });
});

it("treats omitted worker pins as stock only, never as latest or arbitrary editions", async () => {
  expect((await siteForLock(undefined)).metadata.lock).toBe(historical);
  for (const invalid of [null, "", [], "0".repeat(64)]) {
    await expect(siteForLock(invalid)).rejects.toThrow(/edition/);
  }
});
