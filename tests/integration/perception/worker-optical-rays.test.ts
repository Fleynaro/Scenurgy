import { expect, it } from "vitest";
import { Telemetry } from "@scenurgy/telemetry";
import { applyPose, validatePreparedAsset } from "@scenurgy/asset-sdk";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import {
  installedTerrainPortals,
  restoreTerrainPortal,
  terrainPortalDraft,
  terrainPortalGeneration,
} from "@scenurgy/nature-pack/portals";
import { WorldJournal } from "@scenurgy/world";
import { ComputePool } from "../../../apps/client/compute/compute-pool";
import { installWorkerOptics } from "../../../apps/client/perception/worker/client";
import { executeOpticalWork } from "../../../apps/client/perception/worker/kernel";
import { isOpticalWork } from "../../../apps/client/perception/worker/wire";
import { full, glass, segment, sheet, stamp, wood } from "./optical-fixture";

/** Same kernel/transfer/decoder as Chromium, with a controlled point to substitute a malformed
 * terminal reply or retire a World. Browser coverage separately exercises Worker and module loading.
 * @param telemetry - Trace facade shared only in this headless harness. @param change - Inject faults after isolated execution. */
function harness(
  telemetry: Telemetry,
  change: (v: Awaited<ReturnType<typeof executeOpticalWork>>) => unknown = (v) => v,
) {
  let receive: (v: unknown) => void = () => {};
  let active: AbortController | undefined;
  return new ComputePool(() => ({
    listen(callback) {
      receive = callback;
    },
    dispose() {
      active?.abort();
    },
    send(command, buffers) {
      if (command.kind === "compute.cancel") {
        active?.abort();
        return;
      }
      const task: unknown = structuredClone(command.input, { transfer: [...buffers] });
      if (!isOpticalWork(task)) throw Error("Rejected optical wire envelope");
      const controller = new AbortController();
      active = controller;
      void executeOpticalWork(task, telemetry, controller.signal).then(
        (result) => {
          active = undefined;
          receive({
            kind: "compute.completed",
            id: command.id,
            version: 1,
            output: change(result),
          });
        },
        () => {
          active = undefined;
          receive({
            kind: controller.signal.aborted ? "compute.cancelled" : "compute.failed",
            id: command.id,
            version: 1,
          });
        },
      );
    },
  }));
}
const { from, to } = segment(),
  ray = { from, to };
it("reuses the detached index, rejects pose/stamp changes, cancellation and loss with no privileged identity", async () => {
  const telemetry = new Telemetry("optical.integration", false),
    pool = harness(telemetry);
  const lifetime = new AbortController();
  const panes = [sheet("first", -0.5, glass), sheet("second", 0.5, glass)];
  const snapshot = { stamp, covered: full, instances: panes.map((p) => p.instance) };
  let latest = { ...stamp };
  try {
    const opening = installWorkerOptics(pool, telemetry, snapshot, () => latest, lifetime.signal);
    for (const p of panes) p.batch.positions.fill(0);
    const lease = await opening;
    const reading = await lease.query([ray, ray]);
    if (reading.kind !== "Observed") throw Error("Missing observed batch");
    expect(reading.rays).toHaveLength(2);
    expect(reading.rays[0]).toEqual({ kind: "Clear", crossings: 2, transmission: 0.8 ** 2 });
    await expect(lease.query([{ from, to: from }])).rejects.toThrow(/segment/);
    const queued = lease.query([ray]);
    latest = { ...stamp, snapshotEpoch: stamp.snapshotEpoch + 1 };
    expect(await queued).toEqual({ kind: "Unknown", reason: "StaleSnapshot" });
    expect(await lease.query([ray])).toEqual({ kind: "Unknown", reason: "StaleSnapshot" });
    await expect(
      installWorkerOptics(pool, telemetry, snapshot, () => latest, lifetime.signal),
    ).rejects.toThrow(/changed/);
    lifetime.abort();
    expect(await lease.query([ray])).toEqual({ kind: "Unknown", reason: "Cancelled" });
    lease.dispose();
  } finally {
    lifetime.abort();
    pool.dispose();
    await telemetry.shutdown();
  }
});

it("refuses invalid worker correlation and extraneous attributed owners even in an otherwise current epoch", async () => {
  const telemetry = new Telemetry("optical.integration", false),
    lifetime = new AbortController();
  const snapshot = { stamp, covered: full, instances: [sheet("rock", 0, wood).instance] };
  let corrupt: "trace" | "owner" | undefined;
  const pool = harness(telemetry, (result) => {
    if (result.action !== "batch") return result;
    if (corrupt === "trace") return { ...result, parent: "different parent" };
    if (corrupt === "owner" && result.data.kind === "Observed")
      return {
        ...result,
        data: {
          ...result.data,
          results: [
            {
              kind: "Blocked",
              distance: 2,
              crossings: 1,
              transmission: 0,
              surface: { instance: "hidden:intruder", part: "patch", slot: "face" },
            },
          ],
        },
      };
    return result;
  });
  try {
    const lease = await installWorkerOptics(
      pool,
      telemetry,
      snapshot,
      () => stamp,
      lifetime.signal,
    );
    expect(await lease.query([ray])).toMatchObject({
      kind: "Observed",
      rays: [{ kind: "Blocked", distance: 2, surface: { instance: "object:rock" } }],
    });
    for (const fault of ["trace", "owner"] as const) {
      corrupt = fault;
      expect(await lease.query([ray])).toEqual({ kind: "Unknown", reason: "WorkerUnavailable" });
    }
    corrupt = undefined;
    // Deliberately replace the only worker slot. An obsolete release can retire only its exact token.
    const newer = await installWorkerOptics(
      pool,
      telemetry,
      { ...snapshot, instances: [] },
      () => stamp,
      lifetime.signal,
    );
    expect(await lease.query([ray])).toEqual({ kind: "Unknown", reason: "WorkerUnavailable" });
    lease.dispose();
    expect(await newer.query([ray])).toMatchObject({
      kind: "Observed",
      rays: [{ kind: "Clear", transmission: 1, crossings: 0 }],
    });
    pool.dispose();
    expect(await newer.query([ray])).toEqual({ kind: "Unknown", reason: "WorkerUnavailable" });
  } finally {
    lifetime.abort();
    pool.dispose();
    await telemetry.shutdown();
  }
});

it("cannot turn an admitted off-axis or transmissive indexed part into an opaque hit", async () => {
  const block = sheet("wall", 0, wood).instance;
  const side = {
    ...sheet("side", 0, wood).instance,
    pose: { ...block.pose, position: [1.5, 0, 0] as const },
  };
  const tinted = sheet("tinted", -1, glass).instance;
  const telemetry = new Telemetry("optical.terminal-facet", false);
  const lifetime = new AbortController();
  let tamper: "side" | "glass" | undefined;
  const pool = harness(telemetry, (result) => {
    if (!tamper || result.data.kind !== "Observed") return result;
    return {
      ...result,
      data: {
        ...result.data,
        results: result.data.results.map((r) =>
          r.kind === "Blocked"
            ? {
                ...r,
                surface: { ...r.surface, instance: tamper === "side" ? side.id : tinted.id },
                distance: tamper === "side" ? r.distance : 1,
                ...("facet" in r && { facet: tamper === "side" ? [1, 0, 0, 0] : [2, 0, 0, 0] }),
              }
            : r,
        ),
      },
    };
  });
  try {
    const lease = await installWorkerOptics(
      pool,
      telemetry,
      { stamp, covered: full, instances: [block, side, tinted] },
      () => stamp,
      lifetime.signal,
    );
    expect(await lease.query([ray])).toMatchObject({
      kind: "Observed",
      rays: [{ kind: "Blocked", incidentTransmission: 0.8, surface: { instance: block.id } }],
    });
    for (const fault of ["side", "glass"] as const) {
      tamper = fault;
      expect(await lease.query([ray])).toEqual({ kind: "Unknown", reason: "WorkerUnavailable" });
    }
  } finally {
    lifetime.abort();
    pool.dispose();
    await telemetry.shutdown();
  }
});

it("verifies a restored passage wall and never calls an incompletely resident passage clear", async () => {
  const { catalog } = await installedTerrainPortals();
  const life = new AbortController();
  const genesis = {
    world: parseDurableId("test:actual-optical-wall", ""),
    timeline: parseDurableId("test:main", ""),
    seed: parseWorldSeed(68745109),
    catalog,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const writer = new WorldJournal(genesis);
  const generation = await terrainPortalGeneration(writer);
  const draft = terrainPortalDraft(writer.head(), {
    from: [1, 8.5],
    to: [11, 8.5],
    widthM: 3,
    headroomM: 4,
  });
  expect(await generation.handle(canonicalJson(draft), life.signal)).toMatchObject({
    kind: "Committed",
  });
  const reader = WorldJournal.recover(genesis, structuredClone(writer.captureRootCheckpoint()));
  const portal = await restoreTerrainPortal(reader, life.signal);
  const asset = portal && reader.read().asset(portal.owner);
  if (!portal || !asset) throw Error("Missing actual portal mesh");
  const head = reader.head();
  const inputStamp = {
    world: head.world,
    timeline: head.timeline,
    frame: portal.frame,
    worldRevision: head.revision,
    tick: 0,
    snapshotEpoch: head.writerEpoch,
  };
  let current = inputStamp;
  const elevation = portal.metrics.floorMm / 1000 + 1.431;
  const entering = { from: [6.25, elevation, 8.671], to: [11.5, elevation, 8.671] } as const;
  const inside = { from: entering.from, to: [10, elevation, 8.671] as const };
  const near = { from: entering.from, to: [7.4, elevation, 8.671] as const };
  const reverse = { from: inside.to, to: inside.from };
  const { indices, positions } = portal.mesh.geometry;
  const beforeEye = Array.from(indices.keys()).find(
    (at) =>
      at % 3 === 0 &&
      [0, 1, 2].every((corner) => {
        const i = 3 * Number(indices[at + corner]);
        const point = applyPose(
          [Number(positions[i]), Number(positions[i + 1]), Number(positions[i + 2])],
          asset.pose,
        );
        return point[0] < entering.from[0] - 0.1;
      }),
  );
  if (beforeEye === undefined) throw Error("No nonintersecting source facet");
  const telemetry = new Telemetry("optical.world-passage", false);
  let fault: "distance" | "missing" | "other-facet" | "clear-gap" | undefined;
  const pool = harness(telemetry, (result) => {
    if (!fault || result.data.kind !== "Observed") return result;
    return {
      ...result,
      data: {
        ...result.data,
        results: result.data.results.map((r) => {
          if (fault === "clear-gap")
            return r.kind === "Unknown" && r.reason === "CoverageGap"
              ? { kind: "Clear", crossings: 0, transmission: 1 }
              : r;
          if (r.kind !== "Blocked") return r;
          if (fault === "distance") return { ...r, distance: r.distance + 0.125 };
          if (fault === "other-facet") return { ...r, facet: [0, 0, 0, beforeEye] };
          const unproved = { ...r };
          delete unproved.facet;
          return unproved;
        }),
      },
    };
  });
  try {
    const instances = [
      {
        id: portal.owner,
        pose: asset.pose,
        prepared: validatePreparedAsset(asset.recipe),
        built: {
          schemaVersion: 1,
          recipe: asset.recipe.digest,
          level: 0,
          geometry: [portal.mesh.geometry],
        } as const,
        thinSheets: [],
      },
    ];
    const optics = await installWorkerOptics(
      pool,
      telemetry,
      {
        stamp: inputStamp,
        covered: [{ min: [0, -2, 0], max: [12, 7, 12] }],
        instances,
      },
      () => (reader.head() === head ? current : undefined),
      life.signal,
    );
    const checked = await optics.query([entering]);
    if (checked.kind !== "Observed" || checked.rays[0]?.kind !== "Blocked")
      throw Error("No back wall: " + JSON.stringify(checked));
    expect(checked.rays[0].distance).toBeCloseTo(11 - 6.25, 5);
    expect(checked.rays[0].surface.instance).toBe(portal.owner);
    expect(checked.rays[0]).not.toHaveProperty("facet");
    const clear = { kind: "Clear", crossings: 0, transmission: 1 };
    expect(await optics.query([inside, near, reverse])).toEqual({
      kind: "Observed",
      stamp: inputStamp,
      rays: [clear, clear, clear],
    });
    for (const broken of ["distance", "missing", "other-facet"] as const) {
      fault = broken;
      expect(await optics.query([entering])).toEqual({
        kind: "Unknown",
        reason: "WorkerUnavailable",
      });
    }
    fault = undefined;
    // Both endpoints are in resident boxes, but the segment crosses an exact
    // 0.5 mm unsurveyed slit. Opposite traversal and reversed box order agree.
    current = { ...inputStamp, snapshotEpoch: inputStamp.snapshotEpoch + 1 };
    const max: [number, number, number] = [8.5, 7, 12];
    const opening = installWorkerOptics(
      pool,
      telemetry,
      {
        stamp: current,
        covered: [
          { min: [8.5005, -2, 0], max: [12, 7, 12] },
          { min: [0, -2, 0], max },
        ],
        instances,
      },
      () => (reader.head() === head ? current : undefined),
      life.signal,
    );
    // Changing the caller's now obsolete array cannot retroactively fill the
    // already captured host or worker coverage boxes.
    max[0] = 8.5005;
    const partial = await opening;
    const gap = { kind: "Unknown", reason: "CoverageGap" };
    const expected = { kind: "Observed", stamp: current, rays: [gap, clear, gap] };
    expect(await partial.query([inside, near, reverse])).toEqual(expected);
    fault = "clear-gap";
    expect(await partial.query([inside, near, reverse])).toEqual(expected);
    const pending = partial.query([inside]);
    current = { ...current, snapshotEpoch: current.snapshotEpoch + 1 };
    expect(await pending).toEqual({ kind: "Unknown", reason: "StaleSnapshot" });
    expect(reader.head()).toBe(head);
  } finally {
    life.abort();
    pool.dispose();
    await telemetry.shutdown();
  }
});

it("keeps a detached planar zero-transmission witness but refuses a warped zero slot", async () => {
  const opaqueGlass = { kind: "transmissive", transmittance: 0 } as const;
  const a = sheet("planar-zero", 0, opaqueGlass);
  const w = sheet("warped-zero", 0, opaqueGlass);
  w.batch.positions[11] = 0.02;
  const warped = {
    ...w.instance,
    prepared: {
      ...w.instance.prepared,
      construction: {
        ...w.instance.prepared.construction,
        accuracy: "conservative" as const,
        bounds: { min: [-1, -1, 0], max: [1, 1, 0.021] } as const,
      },
    },
  };
  const telemetry = new Telemetry("optical.zero-thin", false);
  const life = new AbortController();
  const pool = harness(telemetry, (received) => {
    if (received.data.kind !== "Observed" || received.data.results[0]?.kind !== "Unknown")
      return received;
    return {
      ...received,
      data: {
        ...received.data,
        results: [
          {
            kind: "Blocked",
            distance: 2,
            crossings: 1,
            transmission: 0,
            surface: { instance: warped.id, part: "patch", slot: "face" },
            facet: [0, 0, 0, 0],
          },
        ],
      },
    };
  });
  const axial = { from: [0.25, -0.1, -2], to: [0.25, -0.1, 2] } as const;
  try {
    const opening = installWorkerOptics(
      pool,
      telemetry,
      { stamp, covered: full, instances: [a.instance] },
      () => stamp,
      life.signal,
    );
    a.batch.positions.fill(0);
    const planar = await opening;
    expect(await planar.query([axial])).toMatchObject({
      kind: "Observed",
      rays: [{ kind: "Blocked", distance: 2, surface: { instance: a.instance.id } }],
    });
    const twisted = await installWorkerOptics(
      pool,
      telemetry,
      { stamp, covered: full, instances: [warped] },
      () => stamp,
      life.signal,
    );
    expect(await twisted.query([axial])).toEqual({ kind: "Unknown", reason: "WorkerUnavailable" });
  } finally {
    life.abort();
    pool.dispose();
    await telemetry.shutdown();
  }
});
