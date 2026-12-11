import { canonicalHash, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import type { InstalledLayoutCapability } from "@scenurgy/generation";
import type { OperationObservation } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { expect, it, vi } from "vitest";
import {
  hallDraft,
  hallGeneration,
  hallIds,
  installedHall,
} from "../../../apps/client/hall/generation";
import { installedTerrain, terrainOwner } from "../../../apps/client/terrain/generation/terrain-design";
import { terrainGeneration, terrainGenerationDraft } from "../../../apps/client/terrain/generation/terrain-generation";

const signal = new AbortController().signal;
const id = (value: string) => parseDurableId("registry:" + value, "/id");

/** @param catalog - Distinct active lock under test. @returns A fresh actual writer; all examples use
 * identical addresses, seed, and command ID so only the receiving World's lock can distinguish them. */
function world(catalog: string): WorldJournal {
  return new WorldJournal({
    world: id("world"),
    timeline: id("main"),
    seed: parseWorldSeed(41017),
    catalog,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  });
}

/** @returns A promise barrier with no wall-clock sleeps to decide a particular opening race. */
function gate() {
  let release: () => void = () => {
    throw Error("Uninitialized opening gate");
  };
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { wait, release };
}

it("dispatches two real installed editions through distinct ordinary F11 verifiers and reuses their own receipts", async () => {
  const [terrain, hall] = await Promise.all([installedTerrain(), installedHall()]);
  const left = world(terrain.catalog),
    right = world(hall.catalog);
  // Reverse installation order and mutate the source table. Neither can change the selected
  // factory after installation; there is no edition priority or caller-readable scene selector.
  const openTerrain = vi.fn(terrainGeneration),
    openHall = vi.fn(hallGeneration);
  const row: { catalog: string; open: InstalledLayoutCapability["open"] } = {
    catalog: terrain.catalog,
    open: openTerrain,
  };
  const entries = [{ catalog: hall.catalog, open: openHall }, row];
  const started: string[] = [];
  const observe = (phase: string): OperationObservation => {
    started.push(phase);
    return { child: observe, finish: () => {} };
  };
  const registry = new InstalledLayoutRegistry(entries, { observe });
  entries.length = 0;
  row.open = () => {
    throw Error("Mutable host table leaked");
  };
  row.catalog = hall.catalog;
  const commandId = "registry:same-command";
  const land = { ...terrainGenerationDraft(left.head()), commandId };
  const building = { ...hallDraft(right.head()), commandId };
  const [landResult, hallResult] = await Promise.all([
    registry.handle(left, land, signal),
    registry.handle(right, canonicalJson(building), signal),
  ]);
  expect(landResult).toMatchObject({
    kind: "Committed",
    outcome: { revision: 1, bindings: { region: terrainOwner } },
  });
  expect(hallResult).toMatchObject({
    kind: "Committed",
    outcome: {
      revision: 1,
      bindings: { hall: hallIds.hall, stair: hallIds.stair, apron: hallIds.apron },
    },
  });
  expect(openTerrain).toHaveBeenCalledOnce();
  expect(openHall).toHaveBeenCalledOnce();
  expect(left.read().entity(hallIds.hall)).toBeUndefined();
  expect(right.read().entity(terrainOwner)).toBeUndefined();
  expect(started.filter((phase) => phase === "generation.layout.dispatch")).toHaveLength(2);
  expect(started.filter((phase) => phase === "generation.execute")).toHaveLength(2);
  for (const [journal, draft] of [
    [left, land],
    [right, building],
  ] as const) {
    const receipts = journal.commandReceipts(undefined, 2);
    expect(receipts).toHaveLength(1);
    expect(await registry.handle(journal, draft, signal)).toEqual({
      kind: "GenerationFinalized",
      receipt: receipts[0],
    });
    expect(journal.head().commandCursor).toBe(1);
  }
});

it("selects only the receiving lock and preserves raw decimals that a JSON.parse round trip would corrupt", async () => {
  const [terrain, hall] = await Promise.all([installedTerrain(), installedHall()]);
  const openTerrain = vi.fn(terrainGeneration),
    openHall = vi.fn(hallGeneration);
  const registry = new InstalledLayoutRegistry([
    { catalog: hall.catalog, open: openHall },
    { catalog: terrain.catalog, open: openTerrain },
  ]);
  const journal = world(terrain.catalog),
    draft = terrainGenerationDraft(journal.head());
  // A director can copy another real lock, but must not get that other edition's authority.
  await expect(
    registry.handle(journal, { ...draft, catalog: hall.catalog }, signal),
  ).rejects.toMatchObject({ code: "InvalidRequirement", path: "/catalog" });
  const good = canonicalJson(draft),
    outsideAuthority = good.replace('"max":[128,', '"max":[128.00000000000000000000001,');
  // A native JSON.parse would round the overreach to precisely 128 metres, inside the grant.
  expect(outsideAuthority).not.toBe(good);
  await expect(registry.handle(journal, outsideAuthority, signal)).rejects.toMatchObject({
    code: "InvalidRequirement",
    path: "/scope",
  });
  expect(openHall).not.toHaveBeenCalled();
  expect(openTerrain).toHaveBeenCalledTimes(2);
  expect(journal.head()).toMatchObject({ revision: 0, commandCursor: 0 });
});

it("captures authoring data before an asynchronous open; caller edits cannot replace an already submitted command", async () => {
  const { catalog } = await installedTerrain(),
    journal = world(catalog),
    latch = gate();
  const registry = new InstalledLayoutRegistry([
    {
      catalog,
      open: async (recipient) => {
        await latch.wait;
        return terrainGeneration(recipient);
      },
    },
  ]);
  const draft = { ...terrainGenerationDraft(journal.head()), commandId: "registry:original" };
  const result = registry.handle(journal, draft, signal);
  draft.commandId = "registry:edited";
  latch.release();
  expect(await result).toMatchObject({
    kind: "Committed",
    outcome: { commandId: "registry:original" },
  });
  expect(journal.receipt(id("edited"))).toBeUndefined();
});

/** Change only the catalog using an actual authorized maintenance publication. No mock head
 * or out-of-band writer mutation can accidentally make an old coordinator appear stale.
 * @param journal - Writer whose original edition is opening.
 * @param next - New separately installed lock.
 */
async function migrate(journal: WorldJournal, next: string): Promise<void> {
  const head = journal.head(),
    transition = { previous: head.catalog, next };
  const work = journal.begin(
    { ...head, commandId: id("migrate"), hash: await canonicalHash(transition) },
    {
      world: head.world,
      timeline: head.timeline,
      continuity: id("installation"),
      genesisTypes: [],
      subjectGenesis: [],
      destroyIds: [],
      roles: [],
      catalogTransition: transition,
    },
  );
  if (work.kind !== "Attempt") throw Error("Expected a fresh maintenance lease");
  journal.commit(
    await journal.prepare(
      work.attempt,
      {
        events: [{ kind: "Catalog.Update", transition }],
        bindings: {},
      },
      (candidate) => candidate.resultingCatalog === next && candidate.after === candidate.before,
    ),
  );
}

it.each([false, true])(
  "rejects a lock move during async open, even if the old factory itself notices the switch (%s)",
  async (factoryChecks) => {
    const [terrain, hall] = await Promise.all([installedTerrain(), installedHall()]);
    const journal = world(terrain.catalog),
      prior = await terrainGeneration(journal),
      latch = gate();
    const priorHandle = vi.spyOn(prior, "handle"),
      replacement = vi.fn(hallGeneration);
    const registry = new InstalledLayoutRegistry([
      {
        catalog: terrain.catalog,
        open: async (recipient) => {
          await latch.wait;
          // Some openers already check journal.head when their lazy metadata load resumes; others
          // prepared the coordinator earlier. Neither is allowed to execute this delivery now.
          return factoryChecks ? terrainGeneration(recipient) : prior;
        },
      },
      { catalog: hall.catalog, open: replacement },
    ]);
    const pending = registry.handle(journal, terrainGenerationDraft(journal.head()), signal);
    await migrate(journal, hall.catalog);
    latch.release();
    expect(await pending).toEqual({ kind: "Unresolved", reason: "Stale" });
    expect(priorHandle).not.toHaveBeenCalled();
    expect(replacement).not.toHaveBeenCalled();
    expect(journal.head()).toMatchObject({ revision: 1, commandCursor: 1, catalog: hall.catalog });
    expect(journal.read().entity(terrainOwner)).toBeUndefined();
  },
);

it("never opens an unlinked edition or starts an attempt when cancelled before or during opening", async () => {
  const { catalog } = await installedTerrain(),
    journal = world(catalog),
    latch = gate();
  const coordinator = await terrainGeneration(journal),
    delegated = vi.spyOn(coordinator, "handle");
  const open = vi.fn(async () => {
    await latch.wait;
    return coordinator;
  });
  const rootFinish = vi.fn(() => {
    throw Error("Diagnostic tail unavailable");
  });
  const registry = new InstalledLayoutRegistry([{ catalog, open }], {
    observe: () => ({
      child: () => {
        throw Error("No child tracer");
      },
      finish: rootFinish,
    }),
  });
  const unknown = world("f".repeat(64));
  expect(
    await registry.handle(
      unknown,
      {
        get op() {
          throw Error("Must not inspect an unlinked edition");
        },
      },
      signal,
    ),
  ).toEqual({ kind: "Unresolved", reason: "Unsupported" });
  const draft = terrainGenerationDraft(journal.head());
  await expect(registry.handle(journal, draft, AbortSignal.abort())).rejects.toMatchObject({
    name: "AbortError",
  });
  expect(open).not.toHaveBeenCalled();
  const controller = new AbortController(),
    pending = registry.handle(journal, draft, controller.signal);
  controller.abort();
  latch.release();
  await expect(pending).rejects.toMatchObject({ name: "AbortError" });
  expect(delegated).not.toHaveBeenCalled();
  expect(journal.head()).toMatchObject({ revision: 0, commandCursor: 0 });
  expect(rootFinish).toHaveBeenCalledWith("cancelled", "Cancelled", {
    "scenurgy.world.revision": 0,
  });
});

it("reports installation or factory errors without executing another edition or depending on telemetry", async () => {
  const catalog = "a".repeat(64),
    other = "b".repeat(64),
    factoryError = Error("Host implementation offline");
  const open = vi.fn(() => {
      throw factoryError;
    }),
    otherOpen = vi.fn(() => {
      throw Error("Wrong edition");
    });
  const link = { catalog, open };
  expect(() => new InstalledLayoutRegistry([link, link])).toThrowError(
    /Invalid or duplicate layout lock/u,
  );
  expect(
    () => new InstalledLayoutRegistry([{ ...link, catalog: "human-readable-alias" }]),
  ).toThrowError(/Invalid or duplicate layout lock/u);
  expect(() => new InstalledLayoutRegistry(Array.from({ length: 4097 }, () => link))).toThrowError(
    /registry capacity exceeded/u,
  );
  const registry = new InstalledLayoutRegistry([link, { catalog: other, open: otherOpen }], {
    observe: () => {
      throw Error("No exporter");
    },
  });
  await expect(registry.handle(world(catalog), "{}", signal)).rejects.toBe(factoryError);
  expect(otherOpen).not.toHaveBeenCalled();
});
