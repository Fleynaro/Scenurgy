import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { PhysicsEngine } from "@babylonjs/core/Physics/v2/physicsEngine";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import { Scene } from "@babylonjs/core/scene";
import { canonicalHash, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { Cell } from "@scenurgy/settlement-pack";
import { frontierOrigin, frontierSide } from "@scenurgy/settlement-pack/frontier";
import { siteDraft, siteGeneration } from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { assert, expect, it, vi } from "vitest";
import { bundledSite } from "../../../apps/client/composition/site-installation";
import type { FlightEye, FlightRange } from "../../../apps/client/rendering/flight";
import { readGroundViewpoint } from "../../../apps/client/world/checkpoint-slot";
import { companionWorkerTransport } from "../settlement/companion-worker-transport";
import { flightEnvironment, projection, waitForFlight, windowState } from "./site-flight-observer";

const id = (name: string) => parseDurableId("g-lifecycle:" + name, "");
const mib = 1024 * 1024;

/** The real Standard birth is deliberately free of authored streets or terrain
 * outside the retained 24-Station survey. Remote G reads are never writes. */
async function retainedSurvey() {
  const kit = await bundledSite();
  const genesis = {
    world: id("terrain"),
    timeline: id("source"),
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(45269),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const journal = new WorldJournal(genesis);
  const writer = await siteGeneration(journal, undefined, { installation: kit });
  const admitted = await writer.handle(
    siteDraft(genesis, {
      size: 24,
      cellSize: 4.5,
      relief: 0.39,
      vegetation: 0.16,
      rivers: 0,
      lakes: 0,
      style: { hue: 73, period: 0.58, richness: 0.34 },
      items: [],
      links: [],
      samples: [],
    }),
    new AbortController().signal,
  );
  assert(admitted.kind === "Committed", JSON.stringify(admitted));
  return { genesis, journal };
}

it("drains a closed signed G activation before another native WASM source opens", async () => {
  const pool = companionWorkerTransport(1, () => {});
  const telemetry = new Telemetry("test.signed-flight.boot", false);
  let active: Awaited<ReturnType<typeof projection>> | undefined;
  let current: FlightRange | undefined;
  const physics = vi.spyOn(Scene.prototype, "enablePhysics");
  const freed = vi.spyOn(HavokPlugin.prototype, "dispose");
  let releaseFirst = () => {},
    releaseLate = () => {};
  const first = new Promise<void>((resolve) => {
    releaseFirst = resolve;
  });
  const late = new Promise<void>((resolve) => {
    releaseLate = resolve;
  });
  try {
    await flightEnvironment();
    const actualFetch = globalThis.fetch;
    let nativeLoads = 0;
    vi.stubGlobal("fetch", (...args: Parameters<typeof fetch>) => {
      const load = ++nativeLoads;
      if (load === 1) return first.then(() => actualFetch(...args));
      if (load === 3) return late.then(() => actualFetch(...args));
      return actualFetch(...args);
    });
    // The harness installs the Node clock on its small Window surface.
    const timer = vi
      .spyOn(window, "setTimeout")
      .mockImplementation((handler, ms, ...args) =>
        setTimeout(handler, nativeLoads === 2 && ms === 8000 ? 40 : ms, ...args),
      );
    const { journal } = await retainedSurvey();
    active = await projection(journal, telemetry, pool);
    const eye: FlightEye = { position: [149_508, 25, -131_022], yaw: 0, pitch: 0 };
    const old = active.extension.expand(eye);
    await expect.poll(() => nativeLoads).toBe(1);
    old.close(eye);
    const intermediate = active.extension.expand(eye);
    intermediate.close(eye);
    current = active.extension.expand(eye);
    expect(old.status()).toBe("blocked");
    expect(intermediate.status()).toBe("blocked");
    // Normal G toggles must not start a second actual Havok instantiation
    // while the first can still return an unbound native World.
    await new Promise<void>((resolve) => {
      setImmediate(resolve);
    });
    expect(nativeLoads).toBe(1);
    expect(active.status.dataset.frontierStage).toBe("draining");
    expect(physics).not.toHaveBeenCalled();
    expect(active.batches.size).toBe(0);
    releaseFirst();
    await waitForFlight(current, active.status);
    expect(nativeLoads).toBe(2);
    expect(physics).toHaveBeenCalledTimes(1);
    expect(active.status.dataset.frontierBlocks).toBe("25");
    expect(pool.report().workers).toBe(1);

    current.close(eye);
    const expired = active.extension.expand(eye);
    current = expired;
    await expect.poll(() => expired.status()).toBe("blocked");
    expect(nativeLoads).toBe(3);
    expect(active.status.dataset.frontierRefusal).toBe("MissingNative");
    expect(active.batches.size).toBe(0);
    expect(physics).toHaveBeenCalledTimes(1);
    expired.close(eye);
    timer.mockRestore();

    // Timing out is an explicit native refusal, not lifetime poisoning.
    // The next G progresses even before the non-abortable WASM returns.
    current = active.extension.expand(eye);
    await waitForFlight(current, active.status);
    expect(nativeLoads).toBe(4);
    expect(physics).toHaveBeenCalledTimes(2);
    const disposed = freed.mock.calls.length;
    releaseLate();
    await expect.poll(() => freed.mock.calls.length).toBe(disposed + 1);
    expect(physics).toHaveBeenCalledTimes(2);
    expect(active.status.dataset.frontierBlocks).toBe("25");
  } finally {
    releaseFirst();
    releaseLate();
    current?.close();
    active?.dispose();
    pool.pool.dispose();
    freed.mockRestore();
    physics.mockRestore();
    vi.unstubAllGlobals();
  }
}, 40_000);

/** Compare actual uploaded ground positions and normals between independent
 * owners, not a resample of the terrain function used to build both. */
function uploadedEdge(view: Awaited<ReturnType<typeof projection>>, focus: Cell) {
  const border = (frontierSide / 2 + 0.5) * view.plan.cellSize;
  const bank = (cell: Cell) => {
    const stations = new Map<number, readonly number[]>();
    for (const [mesh, batch] of view.batches) {
      if (mesh.name !== "region:" + cell.join(":") + ":earth") continue;
      const positions = mesh.getVerticesData("position"),
        normals = mesh.getVerticesData("normal"),
        indices = mesh.getIndices();
      assert(positions && normals && indices && mesh.isEnabled());
      for (const part of batch.parts) {
        if (part.part !== "ground") continue;
        for (let i = part.firstFace * 3; i < (part.firstFace + part.faceCount) * 3; ++i) {
          const index = indices[i];
          assert(index !== undefined);
          const offset = 3 * index;
          const x = positions[offset];
          if (x === undefined || x + mesh.position.x !== border) continue;
          const y = positions[offset + 1],
            z = positions[offset + 2],
            nx = normals[offset],
            ny = normals[offset + 1],
            nz = normals[offset + 2];
          assert(
            y !== undefined &&
              z !== undefined &&
              nx !== undefined &&
              ny !== undefined &&
              nz !== undefined,
          );
          stations.set(z + mesh.position.z, [z + mesh.position.z, y, nx, ny, nz]);
        }
      }
    }
    return [...stations].sort(([a], [b]) => a - b).map(([, row]) => row);
  };
  const lower = bank(focus),
    upper = bank([focus[0] + 1, focus[1]]);
  expect(lower).toHaveLength(frontierSide + 1);
  expect(upper).toEqual(lower);
  return lower;
}

it("meters two disjoint signed G windows, fences a delayed receipt, and recreates the exact returned view on Continue", async () => {
  const warm = companionWorkerTransport(1, () => {});
  const cold = companionWorkerTransport(1, () => {});
  const telemetry = new Telemetry("test.signed-flight.disjoint", false);
  const physics = vi.spyOn(Scene.prototype, "enablePhysics");
  let present: Awaited<ReturnType<typeof projection>> | undefined;
  let reopened: typeof present;
  let range: FlightRange | undefined;
  let release: (() => void) | undefined;
  try {
    await flightEnvironment();
    const { journal, genesis } = await retainedSurvey();
    const archive = journal.captureRootCheckpoint();
    const archiveDigest = await canonicalHash(archive);
    present = await projection(journal, telemetry, warm);
    const { extension, status, batches, plan } = present;
    const a: Cell = [-8_213, 13_818],
      b: Cell = [17_621, -16_551];
    const eye = (cell: Cell): FlightEye => {
      const [x, z] = frontierOrigin(plan, cell);
      return { position: [x, 25, z], yaw: Math.PI / 2, pitch: 0 };
    };
    // Start G with an eye whose +X lookahead selects A, then supply explicit
    // demand coordinates to the same range API used by flight controls.
    // This is a renderer demand trace, not a real-time travel benchmark.
    const atA = eye(a),
      towardA = eye([a[0] - 1, a[1]]),
      towardB = eye([b[0], b[1] - 1]);
    range = extension.expand(towardA);
    await waitForFlight(range, status);
    const checkActive = (cell: Cell) => {
      expect([status.dataset.frontierX, status.dataset.frontierZ]).toEqual(cell.map(String));
      expect(status.dataset.frontierBlocks).toBe("25");
      expect(status.dataset.frontierUnits).toBe("25");
      expect(status.dataset.frontierParked).toBe("0");
      expect(status.dataset.frontierPending).toBe("0");
      expect(status.dataset.frontierPeakRunning).toBe("1");
      expect(Number(status.dataset.frontierChargedUnits)).toBe(25);
      expect(Number(status.dataset.frontierPeakChargedBytes)).toBeLessThanOrEqual(51 * 3 * mib);
      expect(Number(status.dataset.frontierReservationCeiling)).toBeLessThanOrEqual(161 * mib);
      expect(Number(status.dataset.frontierBytes)).toBeLessThanOrEqual(25 * 3 * mib);
      expect(batches.size).toBeGreaterThanOrEqual(25);
      expect([...batches.keys()].every((m) => m.isEnabled() && !m.isDisposed())).toBe(true);
      if (process.env.SCENURGY_FLIGHT_TRACE === "1")
        console.info(
          "signed G charge",
          JSON.stringify({
            cell,
            actual: status.dataset.frontierBytes,
            peak: status.dataset.frontierPeakChargedBytes,
            ceiling: status.dataset.frontierReservationCeiling,
          }),
        );
    };
    checkActive(a);
    const scope = physics.mock.contexts.at(-1);
    assert(scope instanceof Scene);
    const native = scope.getPhysicsEngine();
    assert(native instanceof PhysicsEngine);
    const probe = (engine: PhysicsEngine) => {
      // The low station owns the high quad. Sample two sides of one actual
      // internal +X ownership edge, near y=0 in the re-based local frame.
      const x = (frontierSide / 2 + 0.5) * plan.cellSize;
      return [x - 0.05, x + 0.05].map((u) => {
        const hit = engine.raycast(new Vector3(u, 20, 0), new Vector3(u, -20, 0));
        expect(hit.hasHit).toBe(true);
        return hit.hitPointWorld.y;
      });
    };
    const original = windowState(status),
      originalBodies = new Set(native.getBodies()),
      originalDraws = new Set(batches.keys()),
      seam = probe(native),
      indexed = uploadedEdge(present, a);
    expect(Math.abs((seam[0] ?? 0) - (seam[1] ?? 0))).toBeLessThan(0.03);
    const first = warm.holdNext("frontier.read");
    range.project(towardB.position, [0, 1]);
    const held = await first;
    release = () => {
      held.deliver();
    };
    expect(range.status()).toBe("loading");
    expect(windowState(status)).toEqual(original);
    range.project(towardA.position, [1, 0]);
    expect(range.status()).toBe("streaming");
    expect(status.dataset.frontierPending).toBe("1");
    expect(native.getBodies().every((body) => originalBodies.has(body))).toBe(true);
    expect(new Set(batches.keys())).toEqual(originalDraws);
    release();
    release = undefined;

    // Inverse gaze/lookahead offset: project a signed eye one block before
    // the target and use cardinal travel to select its full, disjoint window.
    range.project(towardB.position, [0, 1]);
    await waitForFlight(range, status);
    checkActive(b);
    const middle = windowState(status);
    expect(middle[0]).not.toBe(original[0]);
    expect(middle.slice(1, 3)).toEqual(original.slice(1, 3));
    expect([...originalDraws].every((mesh) => mesh.isDisposed())).toBe(true);
    expect(native.getBodies().some((body) => originalBodies.has(body))).toBe(false);
    const bDraws = [...batches.keys()];
    probe(native);
    expect(uploadedEdge(present, b)).not.toEqual(indexed);

    range.project(towardA.position, [1, 0]);
    await waitForFlight(range, status);
    checkActive(a);
    expect(windowState(status)).toEqual(original);
    expect(probe(native)).toEqual(seam);
    expect(uploadedEdge(present, a)).toEqual(indexed);
    expect(bDraws.every((mesh) => mesh.isDisposed())).toBe(true);
    expect(warm.report().workers).toBe(1);
    expect(warm.report().jobs).toMatchObject({ frontier: 1, "frontier.read": 75 });
    range.close(atA);
    range = undefined;
    const saved = readGroundViewpoint(structuredClone(extension.viewpoint()));
    assert(saved);
    expect(saved.centre).toEqual(atA.position);
    expect(batches.size).toBe(0);
    expect(await canonicalHash(journal.captureRootCheckpoint())).toBe(archiveDigest);
    present.dispose();
    present = undefined;
    warm.pool.dispose();

    const recovered = WorldJournal.recover(genesis, structuredClone(archive));
    expect(await canonicalHash(recovered.captureRootCheckpoint())).toBe(archiveDigest);
    const continued = recovered.fork(id("continue"));
    reopened = await projection(continued, telemetry, cold, saved);
    range = reopened.extension.expand({ position: [0, 25, 0], yaw: 0, pitch: 0 });
    expect(range.resume).toEqual(atA);
    await waitForFlight(range, reopened.status);
    expect(windowState(reopened.status)).toEqual(original);
    const coldScope = physics.mock.contexts.at(-1);
    assert(coldScope instanceof Scene);
    const coldNative = coldScope.getPhysicsEngine();
    assert(coldNative instanceof PhysicsEngine);
    expect(probe(coldNative)).toEqual(seam);
    expect(uploadedEdge(reopened, a)).toEqual(indexed);
    expect(cold.report().workers).toBe(1);
    expect(cold.report().jobs).toMatchObject({ frontier: 1, "frontier.read": 24 });
    if (process.env.SCENURGY_FLIGHT_TRACE === "1")
      console.info(
        "signed G Worker trace",
        JSON.stringify({ warm: warm.report(), cold: cold.report() }),
      );
    expect(await canonicalHash(journal.captureRootCheckpoint())).toBe(archiveDigest);
  } finally {
    release?.();
    range?.close();
    present?.dispose();
    reopened?.dispose();
    warm.pool.dispose();
    cold.pool.dispose();
    physics.mockRestore();
    vi.unstubAllGlobals();
  }
}, 60_000);
