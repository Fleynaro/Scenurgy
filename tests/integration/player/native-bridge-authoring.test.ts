import { expect, it } from "vitest";
import { parseDurableId } from "@scenurgy/contracts";
import { InstalledLayoutRegistry, type InstalledLayoutRegistryOptions } from "@scenurgy/generation";
import { allocatePlayerDraft, PlayerRefusal } from "@scenurgy/player-sdk";
import { WorldJournal } from "@scenurgy/world";
import { readGenerationPreset } from "@scenurgy/world-host/generation-presets";
import { nativeRouteDraft } from "../../../apps/client/composition/transport/native-connect-contract";
import { routeBridge } from "../../../apps/client/composition/transport/native-bridge-contract";
import {
  nativeBridgeLayout,
  nativeBridgeOwner,
  nativeBridgeSite,
  restoreNativeBridge,
  reviewNativeBridge,
} from "../../../apps/client/composition/transport/native-bridge";
import { resolvePlayerCatalog } from "../../../apps/client/player/capabilities/registry";
import presetSource from "../../../apps/client/player/examples/wet-bridge-survey.json?raw";
import bridgeRow from "../../../apps/client/player/examples/wet-bridge-requirement.json?raw";
import { portableSiteAmendment } from "../../../apps/client/player/portable-amendment";

const id = (suffix: string) => parseDurableId("portable-test:" + suffix, "");
const fields = (raw: string) => new Map([["requirement", raw]]);
const session = new AbortController().signal;

async function opened(options: InstalledLayoutRegistryOptions = {}) {
  const preset = readGenerationPreset(presetSource);
  const context = allocatePlayerDraft(preset.seed, "12345678-0000-4000-8000-123456789abc");
  const [kit, { genesis, capability }] = await Promise.all([
    nativeBridgeSite(),
    resolvePlayerCatalog(preset.lock, context),
  ]);
  const { metadata, authority } = await capability.admission(context);
  const row = await preset.rebind(metadata, authority, id("genesis"));
  const journal = new WorldJournal(genesis);
  const native = new InstalledLayoutRegistry([nativeBridgeLayout(kit)], options);
  const initial = await native.handle(journal, row.command, session);
  expect(initial.kind).toBe("Committed");
  const port = portableSiteAmendment(journal, native, session, session, {
    draft: (head, command) => ({
      ...nativeRouteDraft(head, command, routeBridge, []),
      constraints: [],
    }),
    review: reviewNativeBridge,
    help: "Exact test surface",
  });
  if (!port) throw Error("Missing live port");
  return { journal, genesis, port };
}

it("rebinds both portable files, rejects bad rows and applies only the current approved physical requirement", async () => {
  const { journal, genesis, port } = await opened();
  const original = journal.captureRootCheckpoint();
  const source = bridgeRow.trim();
  for (const bad of [
    source.replace("250, 0", "250, 1"),
    '{ "op": "duplicate", ' + source.slice(1),
    source + ', {"id":"not-part-of-this-row"}',
  ]) {
    await expect(port.review(fields(bad))).rejects.toBeInstanceOf(PlayerRefusal);
    expect(journal.captureRootCheckpoint()).toEqual(original);
  }
  const dropped = await port.review(fields(source));
  const approved = await port.review(fields(source + "\n"));
  expect(approved.command).toContain(source + "\n");
  expect(approved.identity).toEqual({ world: genesis.world, timeline: genesis.timeline });
  expect(approved.ir?.expectedRevision).toBe(1);
  expect(journal.captureRootCheckpoint()).toEqual(original);
  await expect(port.submit(dropped, session)).resolves.toMatchObject({ kind: "Stale" });
  await expect(port.submit({ ...approved }, session)).resolves.toMatchObject({ kind: "Stale" });
  const result = await port.submit(approved, session);
  if (result.kind !== "Committed") throw Error("The exact bridge review did not publish");
  expect(journal.captureRootCheckpoint().batches[0]).toEqual(original.batches[0]);
  expect(journal.captureRootCheckpoint().batches[1]?.events.map(({ kind }) => kind)).toEqual([
    "Entity.Genesis",
    "Asset.Bind",
  ]);
  const hydrated = await result.display(async () => ({
    journal,
    dispose() {},
  }));
  expect(hydrated.journal.head().revision).toBe(2);
  await expect(result.display(async () => hydrated)).rejects.toThrow(/Retired/iu);
  const fork = WorldJournal.recover(genesis, journal.captureRootCheckpoint()).fork(id("continue"));
  expect(await restoreNativeBridge(fork, nativeBridgeOwner(approved.hash), session)).toBeDefined();
}, 20_000);

it("Stop at the ordinary physical publication barrier leaves the original survey saveable", async () => {
  const stop = new AbortController();
  let armed = false,
    reached = false;
  const { journal, port } = await opened({
    trace(decision) {
      if (armed && decision.phase === "verification" && decision.outcome === "verified") {
        reached = true;
        stop.abort();
      }
    },
  });
  const original = journal.captureRootCheckpoint();
  const approved = await port.review(fields(bridgeRow));
  armed = true;
  const result = await port.submit(approved, stop.signal);
  expect(reached).toBe(true);
  expect(result).toMatchObject({ kind: "Refused", reason: "The requirement was stopped." });
  expect(journal.captureRootCheckpoint().batches).toEqual(original.batches);
  expect(journal.head().revision).toBe(1);
  const command = approved.ir?.commandId;
  if (!command) throw Error("Missing bound exact command ID");
  expect(journal.receipt(command)?.kind).toBe("Cancelled");
}, 20_000);
