import { expect } from "vitest";
import { canonicalHash } from "@scenurgy/contracts";
import { floorPolicy as p } from "@scenurgy/interior-pack";
import {
  floorContext,
  furnishingGeneration,
  publishedFloorOwners,
  restoreFurnishing,
} from "@scenurgy/interior-pack/specialists";
import type { FloorOperations } from "@scenurgy/interior-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { Telemetry } from "@scenurgy/telemetry";
import { playerFloorForLock } from "../../../apps/client/player/capabilities/floor-installation";
import { planFloor } from "../../../apps/client/assets/committed/floor-work";
import { runStaticAsset } from "../../../apps/client/assets/committed/static-asset-client";
import { referenceBuilder, worker } from "./floor-worker";
import { desks, deskRay, twoDesks } from "./two-desks";

/** @returns The actual sole-batch room, with roster from its World, not the four ray targets.
 * Only the physical generation kernels use the local pool. The downstream
 * broad phase is an offline test proof, not a worker lease or renderer probe. */
export async function loadTwoDesks() {
  const { request, genesis } = await twoDesks();
  const { ir } = request;
  if (!ir) throw Error("Unreviewed room");
  expect(await canonicalHash(ir)).toBe(request.hash);
  const edition = await playerFloorForLock(genesis.catalog);
  expect(edition.metadata.lock).toBe(ir.catalog);
  const journal = new WorldJournal(genesis);
  const signal = new AbortController().signal;
  const telemetry = new Telemetry("test.optical-batch-room", false);
  const parent = telemetry.start("test.optical-batch-room"),
    trace = telemetry.inject(parent);
  const pool = worker(telemetry, signal);
  const operations: FloorOperations = {
    propose: (plan, stop) => planFloor(pool, plan, telemetry, trace, stop),
    measure: (job, stop) =>
      runStaticAsset(
        pool,
        { ...job, manifests: edition.manifests, setting: floorContext.setting },
        telemetry,
        stop,
        trace,
      ),
  };
  let ready = false;
  try {
    const host = await furnishingGeneration(journal, operations, { edition });
    const result = await host.handle(request.command, signal);
    expect(result).toMatchObject({
      kind: "Committed",
      outcome: { revision: 1, hash: request.hash },
    });
    if (result.kind !== "Committed") throw Error("Unresolved room");
    const published = publishedFloorOwners(journal, result.outcome);
    const cold = WorldJournal.recover(genesis, structuredClone(journal.captureRootCheckpoint()));
    const roles = await restoreFurnishing(
      cold,
      {
        ...operations,
        propose() {
          throw Error("Readback attempted to move a desk");
        },
      },
      signal,
      edition,
    );
    const { world, timeline, revision } = cold.head();
    const batch = cold.batchAtRevision(revision);
    if (!batch) throw Error("Missing committed room");
    const roster = batch.events.flatMap((event) =>
      event.kind === "Asset.Bind"
        ? [
            {
              id: event.binding.owner,
              pose: event.binding.pose,
              digest: event.binding.recipe.digest,
            },
          ]
        : [],
    );
    const owners = roster.map((entry) => entry.id).sort();
    expect(new Set(owners).size).toBe(6);
    expect(published.map((r) => r.owner).sort()).toEqual(owners);
    expect(roles.map((r) => r.owner).sort()).toEqual(owners);
    const build = await referenceBuilder(journal, cold, roles, edition, ir, signal);
    const instances: Awaited<ReturnType<typeof build>>[] = [];
    for (const owner of owners) instances.push(await build(owner, 0));
    const retained = (role: string) => {
      const item = instances.find((i) => i.id === result.outcome.bindings[role]);
      if (!item) throw Error("Missing assigned owner");
      return item;
    };
    const paths = desks.flatMap((desk) => {
      const table = retained(desk.station);
      const seats = [retained(desk.padded), retained(desk.ladder)];
      expect(
        cold
          .read()
          .relations(table.id, p.assigned, "out", undefined, 8)
          .map((edge) => edge.to)
          .sort(),
      ).toEqual(seats.map((s) => s.id).sort());
      return seats.map((seat) => ({ ...deskRay(seat, table), seat, table }));
    });
    const stamp = {
      world,
      timeline,
      worldRevision: revision,
      frame: ir.scope.frame,
      tick: 0,
      snapshotEpoch: 1,
    };
    const covered = [{ min: ir.scope.min, max: ir.scope.max }];
    ready = true;
    return { roster, paths, snapshot: { stamp, covered, instances } };
  } finally {
    pool.dispose();
    telemetry.finish(parent, ready ? "ok" : "error");
    await telemetry.shutdown();
  }
}
