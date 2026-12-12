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
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { planFloor } from "../../../apps/client/assets/committed/floor-work";
import { runStaticAsset } from "../../../apps/client/assets/committed/static-asset-client";
import { furnishing } from "../../../apps/client/player/capabilities/furnishing.player";
import { playerFloorForLock } from "../../../apps/client/player/capabilities/floor-installation";
import { worker, referenceBuilder } from "./floor-worker";
import { readingRoom } from "./reading-room";

const signal = new AbortController().signal;

/**
 * @param variant - Independently authored public floor with no prescribed coordinates.
 * @returns All six rebuilt owners on cold success. An unresolved pair must publish nothing.
 */
export async function readingFloor(variant: Parameters<typeof readingRoom>[0]) {
  const request = await readingRoom(variant);
  const { ir } = request;
  if (!ir) throw Error("Missing normalized floor requirements");
  const genesis = await furnishing.genesis(request);
  const edition = await playerFloorForLock(genesis.catalog);
  const { manifests } = edition;
  expect(ir.catalog).toBe(edition.metadata.lock);
  expect(await canonicalHash(ir)).toBe(request.hash);
  const journal = new WorldJournal(genesis);
  const before = journal.captureRootCheckpoint();
  const view = journal.read();
  const telemetry = new Telemetry("test.reading-floor", false);
  const parent = telemetry.start("test.reading-floor");
  const trace = telemetry.inject(parent);
  const pool = worker(telemetry, signal);
  let calls = 0;
  const operations: FloorOperations = {
    propose(plan, stop) {
      calls++;
      return planFloor(pool, plan, telemetry, trace, stop);
    },
    measure(job, stop) {
      calls++;
      return runStaticAsset(
        pool,
        { ...job, manifests, setting: floorContext.setting },
        telemetry,
        stop,
        trace,
      );
    },
  };
  try {
    const host = await furnishingGeneration(journal, operations, { edition });
    const result = await host.handle(request.command, signal);
    if (variant === "conflict") {
      expect(result).toEqual({ kind: "Unresolved", reason: "Unsupported" });
      // The unsupported request reserves its command ID for retry. It is not
      // a durable cancellation, a checkpoint, or permission for another hash.
      const changed = await readingRoom("Face table");
      expect(changed.hash).not.toBe(request.hash);
      expect(changed.ir?.commandId).toBe(ir.commandId);
      await expect(host.handle(changed.command, signal)).rejects.toMatchObject({
        code: "CommandConflict",
      });
      expect(calls).toBe(0);
      expect(journal.read()).toBe(view);
      expect(journal.head()).toEqual(before.head);
      expect(journal.batches(undefined, 8)).toEqual(before.batches);
      expect(journal.commandReceipts(undefined, 8)).toEqual(before.receipts);
      let checkpointFailure: unknown;
      try {
        journal.captureRootCheckpoint();
      } catch (error) {
        checkpointFailure = error;
      }
      expect(checkpointFailure).toMatchObject({
        code: "CommandConflict",
        message: "Cannot checkpoint unresolved command claims",
      });

      // The test host now deliberately resolves that exact pending claim.
      // This *separate* action changes only the terminal receipt cursor.
      const scope = { world: genesis.world, timeline: genesis.timeline, commandId: ir.commandId };
      const cancelled = journal.cancelCommand(
        { ...scope, hash: request.hash },
        {
          ...scope,
          writerEpoch: genesis.writerEpoch,
        },
      );
      expect(cancelled).toMatchObject({
        kind: "Cancelled",
        outcome: { hash: request.hash, commandId: ir.commandId, revision: 0 },
      });
      expect(journal.read()).toBe(view);
      const replay = WorldJournal.recover(
        genesis,
        structuredClone(journal.captureRootCheckpoint()),
      );
      expect(replay.head()).toEqual({ ...before.head, commandCursor: 1 });
      expect(replay.commandReceipts(undefined, 8)).toEqual([cancelled]);
      expect(replay.batches(undefined, 8)).toEqual([]);
      for (const type of [p.station, p.member])
        expect(replay.read().byType(type, undefined, 8)).toEqual([]);
      return;
    }
    expect(result).toMatchObject({
      kind: "Committed",
      outcome: { revision: 1, hash: request.hash },
    });
    if (result.kind !== "Committed") throw Error("Missing assigned furniture");
    const { bindings } = result.outcome;
    const station = bindings.worktop;
    const seats = Array.from({ length: 5 }, (_, index) => {
      const seat = bindings["seat" + String(index + 1)];
      if (!seat) throw Error("Missing committed seat");
      return seat;
    });
    if (!station) throw Error("Missing committed station");
    const owners = publishedFloorOwners(journal, result.outcome)
      .map((r) => r.owner)
      .sort();
    expect(owners).toEqual([...seats, station].sort());
    expect(new Set(owners).size).toBe(6);
    const cold = WorldJournal.recover(genesis, structuredClone(journal.captureRootCheckpoint()));
    const probes: string[] = [];
    const roles = await restoreFurnishing(
      cold,
      {
        propose() {
          throw Error("Cold readback must never place furniture");
        },
        measure(job, stop) {
          if (!job.retained) throw Error("Missing captured preparation");
          probes.push(job.retained.digest);
          return operations.measure(job, stop);
        },
      },
      signal,
      edition,
    );
    expect(roles.map((r) => r.owner).sort()).toEqual(owners);
    const inventory = cold.read();
    expect(
      inventory
        .relations(station, p.assigned, "out", undefined, 8)
        .map((edge) => edge.to)
        .sort(),
    ).toEqual([...seats].sort());
    const recipes = owners.map((owner) => journal.read().asset(owner)?.recipe.digest);
    expect(probes.sort()).toEqual(recipes.sort());

    // Occupancy bounds locate the ray endpoints only. Materialize reference
    // triangles through the same worker-local pins and retained recipe as a view;
    // no regeneration, no triangle labels rebuilt from a contact proxy.
    const head = cold.head();
    const build = await referenceBuilder(journal, cold, roles, edition, ir, signal);
    const table = await build(station, 0);
    const chairs = [];
    for (const seat of seats) chairs.push(await build(seat, 0));
    const first = seats[0];
    if (!first) throw Error("Missing first chair");
    const far = await build(first, 1);
    const stamp = {
      world: head.world,
      timeline: head.timeline,
      frame: ir.scope.frame,
      worldRevision: head.revision,
      tick: 0,
      snapshotEpoch: 1,
    };
    return { table, chairs, far, stamp, scope: ir.scope };
  } finally {
    pool.dispose();
    telemetry.finish(parent, "ok");
    await telemetry.shutdown();
  }
}
