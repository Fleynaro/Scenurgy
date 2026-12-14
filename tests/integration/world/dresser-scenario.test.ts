import { expect, it } from "vitest";
import {
  canonicalJson,
  GenerationGateway,
  parseDurableId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import {
  dresserScenario,
  dresserWorldAuthority,
  dresserWorldCapability,
  dresserWorldDraft,
  dresserWorldInstallation,
  restoreDresserWorld,
} from "@scenurgy/furniture-pack/world/scenario";
import { installFurnitureInteractions } from "@scenurgy/furniture-pack/world/interactions";
import {
  InstalledWorldMechanisms,
  openInstalledWorldAccess,
} from "@scenurgy/world-host/world-access";
import type { WorldInteractionDraft } from "@scenurgy/world-host/world-access";
import { sampleWorldMechanism, WorldJournal } from "@scenurgy/world";
import type { WorldGenesis } from "@scenurgy/world";

const id = (name: string) => parseDurableId("dresser-scenario-test:" + name, "");
const signal = new AbortController().signal;

async function open() {
  const kit = await dresserWorldInstallation();
  const genesis: WorldGenesis = {
    world: id("house"),
    timeline: id("root"),
    seed: parseWorldSeed(122),
    catalog: kit.metadata.lock,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const journal = new WorldJournal(genesis);
  const layouts = [await dresserWorldCapability()];
  const installed = new InstalledWorldMechanisms([kit.interaction]);
  return { kit, genesis, journal, layouts, installed };
}

it("opens the opt-in scenario through ordinary host delivery, interacts, then verifies a cold continuation", async () => {
  const { kit, genesis, journal, layouts, installed } = await open();
  expect(kit.metadata.lock).not.toBe((await installFurnitureInteractions()).metadata.lock);
  const session = {
    installed,
    authorize: () => true,
    tick: () => 30,
  };
  const source = await dresserWorldDraft(
    journal.head(),
    { rows: 5, split: 3, columns: 2, open: 0.2 },
    signal,
  );
  const approval = await new GenerationGateway(
    kit.metadata,
    dresserWorldAuthority(journal.head()),
  ).admit(canonicalJson(source));
  if (approval.kind !== "Admitted") throw Error("Missing standalone reviewed source");
  const access = openInstalledWorldAccess(journal, layouts, session, {
    ...journal.snapshot(),
    hash: approval.hash,
  });
  await expect(access.handle(canonicalJson(source), signal)).resolves.toMatchObject({
    kind: "Committed",
    outcome: { revision: 1 },
  });
  const first = await restoreDresserWorld(journal, signal);
  if (!first) throw Error("Missing live scenario proof");
  expect(first.prepared.mechanisms.controls).toHaveLength(11);
  const control = {
    owner: dresserScenario.owner,
    occurrencePath: ["drawer", "tier", "0", "1"],
    controlId: "open",
  };
  const input: WorldInteractionDraft = {
    op: "World.Interact",
    schemaVersion: 1,
    world: genesis.world,
    timeline: genesis.timeline,
    catalog: genesis.catalog,
    commandId: id("middleDrawer"),
    expectedRevision: 1,
    address: control,
    action: { kind: "target", target: 1 },
  };
  await expect(access.handle(input, signal)).resolves.toMatchObject({
    kind: "Committed",
    outcome: { revision: 2 },
  });
  const checkpoint = journal.captureRootCheckpoint();
  const continued = WorldJournal.recover(genesis, structuredClone(checkpoint)).fork(id("next"));
  const cold = await restoreDresserWorld(continued, signal);
  expect(cold?.built.recipe).toBe(first.built.recipe);
  expect(cold?.revision).toBe(2);
  const track = continued.read().mechanism(control);
  if (!track) throw Error("Missing drawer state");
  expect(sampleWorldMechanism(track, 60)).toBe(1);
  expect(
    continued.read().mechanism({ ...control, occurrencePath: ["drawer", "tier", "0", "0"] }),
  ).toBeUndefined();
  const viewOnly = openInstalledWorldAccess(continued, layouts);
  await expect(
    viewOnly.handle({ ...input, timeline: continued.head().timeline }, signal),
  ).rejects.toMatchObject({ code: "Unauthorized" });
});

it("cannot use the standalone edition to ignore added requirements or forge later command attribution", async () => {
  const { genesis, journal, layouts, installed } = await open();
  const access = openInstalledWorldAccess(journal, layouts, {
    installed,
    authorize: () => true,
    tick: () => 5,
  });
  const source = await dresserWorldDraft(journal.head(), { rows: 3 }, signal);
  const constraint = source.constraints[0];
  if (!constraint) throw Error("Missing expected joinery constraint");
  const modified = { ...source, constraints: [constraint, { ...constraint, id: "alsoRequired" }] };
  await expect(access.handle(modified, signal)).rejects.toMatchObject({
    code: "InvalidRequirement",
  });
  expect(journal.captureRootCheckpoint().head.revision).toBe(0);
  // Distinct command identity avoids any reuse after the declined request.
  const revised = { ...source, commandId: id("approved") };
  await expect(access.handle(revised, signal)).resolves.toMatchObject({ kind: "Committed" });
  const request: WorldInteractionDraft = {
    op: "World.Interact",
    schemaVersion: 1,
    world: genesis.world,
    timeline: genesis.timeline,
    catalog: genesis.catalog,
    commandId: id("oneDrawer"),
    expectedRevision: 1,
    address: {
      owner: dresserScenario.owner,
      occurrencePath: ["drawer", "tier", "0", "1"],
      controlId: "open",
    },
    action: { kind: "target", target: 1 },
  };
  await expect(access.handle(request, signal)).resolves.toMatchObject({ kind: "Committed" });
  const archive = journal.captureRootCheckpoint();
  const corrupted = {
    ...archive,
    batches: archive.batches.map((batch) => ({
      ...batch,
      events: batch.events.map((event) =>
        event.kind === "Mechanism.Command"
          ? {
              ...event,
              mechanism: { ...event.mechanism, action: { kind: "target" as const, target: 0.4 } },
            }
          : event,
      ),
    })),
  };
  const imported = WorldJournal.recover(genesis, corrupted);
  expect(imported.head().revision).toBe(2);
  expect(await restoreDresserWorld(imported, signal)).toBeUndefined();
});

it("keeps one monotone interaction clock across siblings, retries and writable continuations", async () => {
  const { genesis, journal, layouts, installed } = await open();
  let tick = 31;
  const session = { installed, authorize: () => true, tick: () => tick };
  const access = openInstalledWorldAccess(journal, layouts, session);
  const draft = await dresserWorldDraft(journal.head(), { rows: 4, split: 2, columns: 2 }, signal);
  await expect(access.handle(draft, signal)).resolves.toMatchObject({ kind: "Committed" });
  const first: WorldInteractionDraft = {
    op: "World.Interact",
    schemaVersion: 1,
    world: genesis.world,
    timeline: genesis.timeline,
    catalog: genesis.catalog,
    commandId: id("first"),
    expectedRevision: 1,
    address: {
      owner: dresserScenario.owner,
      occurrencePath: ["drawer", "tier", "0", "0"],
      controlId: "open",
    },
    action: { kind: "target", target: 1 },
  };
  await expect(access.handle(first, signal)).resolves.toMatchObject({ kind: "Committed" });
  tick = 30;
  await expect(access.handle(first, signal)).resolves.toMatchObject({ kind: "Duplicate" });
  const root = WorldJournal.recover(genesis, structuredClone(journal.captureRootCheckpoint()));
  const child = root.fork(id("clockFork"));
  const next = openInstalledWorldAccess(child, layouts, session);
  const sibling = {
    ...first,
    timeline: child.head().timeline,
    commandId: id("sibling"),
    expectedRevision: 2,
    address: { ...first.address, occurrencePath: ["drawer", "tier", "0", "1"] },
  };
  await expect(next.handle(sibling, signal)).rejects.toMatchObject({ code: "InvalidProposal" });
  expect(child.captureForkCheckpoint().receipts).toHaveLength(0);
  tick = 31;
  await expect(next.handle(sibling, signal)).resolves.toMatchObject({ kind: "Committed" });
  const cold = WorldJournal.recoverFork(root, structuredClone(child.captureForkCheckpoint()));
  expect((await restoreDresserWorld(cold, signal))?.revision).toBe(3);
  expect(cold.read().mechanism(first.address)?.startTick).toBe(31);
  expect(cold.read().mechanism(sibling.address)?.startTick).toBe(31);
});
