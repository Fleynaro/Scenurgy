import { expect, it, vi } from "vitest";
import { parseDurableId, parseSymbol, parseWorldSeed, canonicalJson } from "@scenurgy/contracts";
import { validatePreparedAsset } from "@scenurgy/asset-sdk";
import { ReliefSampler } from "@scenurgy/nature-pack";
import { terrainRecipe } from "@scenurgy/nature-pack/elevation/terrain-design";
import { surveyReferenceRelief } from "@scenurgy/nature-pack/elevation/terrain-relief-specialist";
import {
  installedTerrainPortals,
  restoreTerrainPortal,
  terrainPortalDraft,
  terrainPortalGeneration,
} from "@scenurgy/nature-pack/portals";
import { WorldJournal } from "@scenurgy/world";
import { Telemetry } from "@scenurgy/telemetry";
import { acquireBrowserCompute } from "../../../apps/client/compute/compute-browser";
import type { ComputeCommand } from "../../../apps/client/compute/compute-protocol";
import { executeOpticalWork } from "../../../apps/client/perception/worker/kernel";
import { isOpticalWork } from "../../../apps/client/perception/worker/wire";
import { createPlayerSensor } from "../../../apps/client/player/perception/sensor";
import {
  isTerrainWork,
  runTerrainWork,
} from "../../../apps/client/terrain/generation/terrain-work";
import { terrainWorkerSurvey } from "../../../apps/client/terrain/generation/terrain-worker-survey";

/** @param signal - Exact owning World lifetime. @returns The real portal mesh, capture stamp
 * and eye used by player sight. No test-only collider, stock or optical worker job. */
async function passage(signal: AbortSignal) {
  const { catalog } = await installedTerrainPortals();
  const genesis = {
    world: parseDurableId("test:sight-compute", ""),
    timeline: parseDurableId("test:main", ""),
    seed: parseWorldSeed(68745109),
    catalog,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const world = new WorldJournal(genesis);
  const generation = await terrainPortalGeneration(world);
  const door = terrainPortalDraft(world.head(), {
    from: [1, 8.5],
    to: [11, 8.5],
    widthM: 3,
    headroomM: 4,
  });
  expect(await generation.handle(canonicalJson(door), signal)).toMatchObject({ kind: "Committed" });
  const reader = WorldJournal.recover(genesis, structuredClone(world.captureRootCheckpoint()));
  const portal = await restoreTerrainPortal(reader, signal);
  const asset = portal && reader.read().asset(portal.owner);
  if (!portal || !asset) throw Error("Missing actual portal");
  const head = reader.head();
  const snapshot = {
    stamp: {
      world: head.world,
      timeline: head.timeline,
      frame: portal.frame,
      worldRevision: head.revision,
      tick: 0,
      snapshotEpoch: head.writerEpoch,
    },
    covered: [{ min: [0, -2, 0], max: [12, 7, 12] }],
    instances: [
      {
        id: portal.owner,
        pose: asset.pose,
        prepared: validatePreparedAsset(asset.recipe),
        built: {
          schemaVersion: 1,
          recipe: asset.recipe.digest,
          level: 0,
          geometry: [portal.mesh.geometry],
        },
        thinSheets: [],
      },
    ],
  } as const;
  return {
    snapshot,
    eye: { eye: [6.25, portal.metrics.floorMm / 1000 + 1.431, 8.671], yaw: 0, pitch: 0 } as const,
    current: () => reader.head() === head,
  };
}

it("keeps resident player sight and terrain on one credit through a stale eye, retry and release", async () => {
  const launches: Transport[] = [],
    sent: { realm: Transport; command: ComputeCommand }[] = [];
  let closed = 0;
  /** Browser-shaped transport with a controllable settlement point. Actual work still crosses
   * the production clone, worker kernel and host decoder. */
  class Transport extends EventTarget {
    constructor() {
      super();
      launches.push(this);
    }
    /** @param command - Normal worker message. @param transfer - Buffers actually detached here. */
    postMessage(command: ComputeCommand, transfer: ArrayBuffer[]) {
      sent.push({ realm: this, command: structuredClone(command, { transfer }) });
      expect(transfer.every((a) => a.byteLength === 0)).toBe(true);
    }
    terminate() {
      closed++;
    }
  }
  const terrainLife = new AbortController(),
    sightLife = new AbortController(),
    request = new AbortController();
  const telemetry = new Telemetry("test.shared-sight", false),
    span = telemetry.start("test.actual-world"),
    trace = telemetry.inject(span);

  /** @param index - Actual dispatch order. @param kind - Expected worker operation.
   * @returns A real kernel result delivered to precisely its issuing realm. */
  async function deliver(index: number, kind: "terrain" | "install" | "batch" | "release") {
    await expect.poll(() => sent.length).toBeGreaterThan(index);
    const item = sent[index];
    if (!item || item.command.kind !== "compute.run") throw Error("Missing live worker dispatch");
    const { realm, command } = item;
    const stop = request.signal;
    let output: unknown,
      transfer: ArrayBuffer[] = [];
    if (kind === "terrain" && isTerrainWork(command.input))
      ({ output, transfer } = await runTerrainWork(command.input, telemetry, stop));
    else if (isOpticalWork(command.input) && command.input.action === kind)
      output = await executeOpticalWork(command.input, telemetry, stop);
    else throw Error("Unexpected worker operation " + kind);
    realm.dispatchEvent(
      new MessageEvent("message", {
        data: {
          kind: "compute.completed",
          version: 1,
          id: command.id,
          output: structuredClone(output, { transfer }),
        },
      }),
    );
    expect(transfer.every((a) => a.byteLength === 0)).toBe(true);
    return realm;
  }

  vi.stubGlobal("Worker", Transport);
  try {
    const a = await passage(sightLife.signal);
    const sensor = createPlayerSensor(
      a.snapshot,
      new Map([[parseSymbol("rock:neutralStone", ""), "stone-colored surface"]]),
      a.current,
      telemetry,
      trace,
      sightLife.signal,
    );
    const ground = acquireBrowserCompute(terrainLife.signal);
    /** @returns A cancellable external reservation which fills the remainder
     * of the transport with one already-owned 128 KiB terrain result. */
    const fillHeadroom = () => {
      const owner = new AbortController();
      const receipt = ground.port.submit({
        key: "external-headroom",
        priority: -1,
        input: null,
        reserveBytes: (8192 - 128) * 1024,
        signal: owner.signal,
        decode: () => null,
      });
      return { owner, receipt };
    };
    /** @param at - Actual worker command ordinal. @returns Its opaque optics token, never a mesh ID. */
    const token = (at: number) => {
      const command = sent[at]?.command;
      if (command?.kind !== "compute.run" || !isOpticalWork(command.input))
        throw Error("Missing optical token");
      return command.input.lease;
    };
    expect(launches).toHaveLength(0);
    const seed = parseWorldSeed(8173057),
      sampler = await ReliefSampler.prepare(terrainRecipe(seed)),
      survey = terrainWorkerSurvey(ground.port, seed, telemetry, trace);
    const cell = { x: 0, z: 0 };
    const measurement = survey(sampler, cell, request.signal);
    await expect.poll(() => sent.length).toBe(1);
    let looking = true;
    const obsolete = sensor.observe(a.eye, () => looking, request.signal);
    const before = { realms: launches.length, dispatched: sent.length };
    // Exactly fits beside the held 128 KiB terrain result alone. The pending
    // resident optics install must share that budget even before it dispatches.
    const oversized = fillHeadroom();
    oversized.owner.abort();
    const refusal = await oversized.receipt.catch((reason: unknown) =>
      reason instanceof Error ? reason.message : String(reason),
    );
    looking = false;
    const only = await deliver(0, "terrain");
    const optical = await deliver(1, "install");
    expect(await obsolete).toEqual({ kind: "Stale" });
    expect(await measurement).toEqual(await surveyReferenceRelief(sampler, cell, request.signal));
    const next = sensor.observe(a.eye, () => true, request.signal);
    const visible = await deliver(2, "batch");
    const sight = await next;
    if (sight.kind !== "Sampled" && sight.kind !== "Partial") throw Error("Missing actual sight");
    expect(sight.surfaces.some((surface) => surface.description === "stone-colored surface")).toBe(
      true,
    );

    expect({ ...before, refusal }).toEqual({
      realms: 1,
      dispatched: 1,
      refusal: "Compute pool budget exceeded",
    });
    expect(optical).toBe(only);
    expect(visible).toBe(only);
    const second = { x: 1, z: 0 };
    const follow = survey(sampler, second, request.signal);
    await expect.poll(() => sent.length).toBe(4);
    const full = fillHeadroom();
    try {
      expect(await sensor.observe(a.eye, () => true, request.signal)).toEqual({
        kind: "Unavailable",
      });
      expect(sent).toHaveLength(4);
    } finally {
      full.owner.abort();
      await expect(full.receipt).rejects.toMatchObject({ name: "AbortError" });
    }
    expect(await deliver(3, "terrain")).toBe(only);
    expect(await follow).toEqual(await surveyReferenceRelief(sampler, second, request.signal));
    const recovered = sensor.observe(a.eye, () => true, request.signal);
    expect(await deliver(4, "install")).toBe(only);
    expect(await deliver(5, "batch")).toBe(only);
    expect(await recovered).toEqual(sight);
    expect(token(4)).not.toBe(token(1));

    // Close sight while a sibling still owns the worker. Cancellation is
    // immediate for the actor, but its exact release stays queued/charged.
    const third = { x: -1, z: 0 };
    const final = survey(sampler, third, request.signal);
    await expect.poll(() => sent.length).toBe(7);
    sightLife.abort();
    expect(closed).toBe(0);
    expect(sent).toHaveLength(7);
    expect(await sensor.observe(a.eye, () => true, request.signal)).toEqual({ kind: "Cancelled" });
    expect(await deliver(6, "terrain")).toBe(only);
    expect(await final).toEqual(await surveyReferenceRelief(sampler, third, request.signal));
    expect(token(7)).toBe(token(4));
    expect(launches).toHaveLength(1);
    terrainLife.abort();
    // The sensor loan is now the last borrower. It pins the native realm
    // through the release decoder, not just until the release was posted.
    expect(closed).toBe(0);
    expect(await deliver(7, "release")).toBe(only);
    await expect.poll(() => closed).toBe(1);
  } finally {
    request.abort();
    sightLife.abort();
    terrainLife.abort();
    vi.unstubAllGlobals();
    telemetry.finish(span, "ok");
    await telemetry.shutdown();
  }
}, 12000);
