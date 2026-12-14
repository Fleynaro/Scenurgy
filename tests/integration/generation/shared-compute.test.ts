import { expect, it, vi } from "vitest";
import { parseLocalId, parseWorldSeed } from "@scenurgy/contracts";
import { ReliefSampler } from "@scenurgy/nature-pack";
import { terrainRecipe } from "@scenurgy/nature-pack/elevation/terrain-design";
import { surveyReferenceRelief } from "@scenurgy/nature-pack/elevation/terrain-relief-specialist";
import { Telemetry } from "@scenurgy/telemetry";
import {
  executeFloorWork,
  isFloorWork,
  planFloor,
} from "../../../apps/client/assets/committed/floor-work";
import { acquireBrowserCompute } from "../../../apps/client/compute/compute-browser";
import type { ComputeCommand } from "../../../apps/client/compute/compute-protocol";
import {
  decodeTerrainTile,
  isTerrainWork,
  runTerrainWork,
} from "../../../apps/client/terrain/generation/terrain-work";
import { terrainWorkerSurvey } from "../../../apps/client/terrain/generation/terrain-worker-survey";

/** Overlap real module clients, not two menu selections. Only the browser
 * transport is controlled so a completed reply can cross an owner's abort. */
it("keeps terrain queued behind retiring floor work, then delivers detached terrain on the same worker", async () => {
  const sent: ComputeCommand[] = [],
    launches: EventTarget[] = [],
    events = new EventTarget();
  let closures = 0;
  /** @param name - Exact boundary. @returns A one-shot barrier for deterministic scheduling. */
  const next = (name: string) =>
    new Promise<void>((resolve) => {
      events.addEventListener(
        name,
        () => {
          resolve();
        },
        { once: true },
      );
    });
  /** Browser-shaped channel only; each captured job goes to its normal CPU kernel below. */
  class Transport extends EventTarget {
    /** Distinguish actual launches from unstarted acquisitions. */
    constructor() {
      super();
      launches.push(this);
    }
    /** @param command - Actual host dispatch. @param transfer - Buffers to detach on enqueue. */
    postMessage(command: ComputeCommand, transfer: ArrayBuffer[]) {
      sent.push(structuredClone(command, { transfer }));
      expect(transfer.every((buffer) => buffer.byteLength === 0)).toBe(true);
      events.dispatchEvent(new Event("posted"));
    }
    /** Count physical termination independently from logical owner releases. */
    terminate() {
      closures++;
    }
  }
  const telemetry = new Telemetry("test.shared-compute", false),
    span = telemetry.start("test.overlap"),
    trace = telemetry.inject(span);
  const room = new AbortController(),
    terrain = new AbortController(),
    attempt = new AbortController();
  const seed = parseWorldSeed(8173057),
    cell = { x: -1, z: 0 };
  vi.stubGlobal("Worker", Transport);
  try {
    const furnishing = acquireBrowserCompute(room.signal),
      upland = acquireBrowserCompute(terrain.signal);
    expect(launches).toHaveLength(0);
    const posted = next("posted");
    const proposal = planFloor(
      furnishing.port,
      {
        items: ["north", "south"].map((id) => ({
          key: parseLocalId(id, ""),
          bounds: { min: [-0.4, 0, -0.35], max: [0.4, 0.85, 0.35] },
        })),
        floor: { min: [-3, -2], max: [3, 2] },
        height: 0,
        protected: [],
        turn: 1,
      },
      telemetry,
      trace,
      attempt.signal,
    );
    await posted;
    const worker = launches[0],
      first = sent[0];
    if (!worker || first?.kind !== "compute.run" || !isFloorWork(first.input))
      throw Error("Missing floor transfer");
    const output = await executeFloorWork(first.input, telemetry, attempt.signal);
    expect(output.result.kind).toBe("Proposed");

    // Observe actual submission after asynchronous catalog resolution. Do
    // not assume an elapsed timeout or number of microtasks means queued.
    const queued = next("queued");
    let prepared = 0;
    const survey = terrainWorkerSurvey(
      {
        /** @param job - Actual survey job. @returns Its unmodified completion. */
        submit(job) {
          const pending = upland.port.submit({
            ...job,
            decode(value) {
              expect(prepared).toBe(0);
              return job.decode(value);
            },
          });
          events.dispatchEvent(new Event("queued"));
          return pending;
        },
      },
      seed,
      telemetry,
      trace,
    );
    const sampler = await ReliefSampler.prepare(terrainRecipe(seed));
    const result = survey(sampler, cell, attempt.signal);
    await queued;
    room.abort();
    furnishing.release();
    await expect(proposal).rejects.toMatchObject({ name: "AbortError" });
    expect(attempt.signal.aborted).toBe(false);
    expect(closures).toBe(0);
    expect(sent).toHaveLength(2);
    expect(sent[1]).toMatchObject({ kind: "compute.cancel", id: first.id });

    // This would fit beside just the 128 KiB survey. The cancelled floor
    // still owns both its slot and its bytes until the delayed terminal reply.
    const probe = {
      input: null,
      priority: 0,
      key: "reservation",
      reserveBytes: (8192 - 128) * 1024,
      decode: () => null,
    };
    await expect(furnishing.port.submit(probe)).rejects.toMatchObject({ name: "AbortError" });
    await expect(upland.port.submit(probe)).rejects.toThrow("Compute pool budget exceeded");
    worker.dispatchEvent(
      new MessageEvent("message", {
        data: {
          kind: "compute.completed",
          id: first.id,
          version: 1,
          output: structuredClone(output),
        },
      }),
    );
    const second = sent[2];
    if (second?.kind !== "compute.run" || !isTerrainWork(second.input))
      throw Error("Missing terrain request after floor retirement");
    // The survey result is physically held. The full-bound claimant may
    // wait as metadata, but cannot create or dispatch a page on that credit.
    const retired = acquireBrowserCompute(attempt.signal);
    const input = second.input;
    const demand = {
      key: "terrain/deferred-east",
      priority: 10,
      reserveBytes: 8 * 1024 * 1024,
      signal: attempt.signal,
      prepare(own: AbortSignal) {
        own.throwIfAborted();
        prepared++;
        const neighbor = { ...input, cell: { x: 0, z: 0 } };
        return { input: neighbor, decode: (raw: unknown) => decodeTerrainTile(raw, neighbor) };
      },
    };
    const abandoned = retired.port.submitDeferred(demand);
    retired.release();
    await expect(abandoned).rejects.toMatchObject({ name: "AbortError" });
    const held = upland.port.submitDeferred(demand);
    expect(prepared).toBe(0);
    await expect(upland.port.submit(probe)).rejects.toThrow("Compute pool budget exceeded");
    const tile = await runTerrainWork(second.input, telemetry, attempt.signal);
    expect(tile.transfer).toHaveLength(3);
    expect(tile.transfer.every((buffer) => buffer.byteLength > 0)).toBe(true);
    worker.dispatchEvent(
      new MessageEvent("message", {
        data: {
          kind: "compute.completed",
          id: second.id,
          version: 1,
          output: structuredClone(tile.output, { transfer: tile.transfer }),
        },
      }),
    );
    expect(tile.transfer.every((buffer) => buffer.byteLength === 0)).toBe(true);
    const expected = await surveyReferenceRelief(sampler, cell, attempt.signal);
    expect(expected).toBeDefined();
    expect(await result).toEqual(expected);
    await expect.poll(() => sent.length).toBe(4);
    expect(prepared).toBe(1);
    const third = sent[3];
    if (third?.kind !== "compute.run" || !isTerrainWork(third.input))
      throw Error("Missing admitted neighboring terrain request");
    expect(third.input.cell).toEqual({ x: 0, z: 0 });
    const neighbor = await runTerrainWork(third.input, telemetry, attempt.signal);
    worker.dispatchEvent(
      new MessageEvent("message", {
        data: {
          kind: "compute.completed",
          version: 1,
          id: third.id,
          output: structuredClone(neighbor.output, { transfer: neighbor.transfer }),
        },
      }),
    );
    expect((await held).positions.length).toBeGreaterThan(0);
    expect(neighbor.transfer.every((buffer) => buffer.byteLength === 0)).toBe(true);
    expect(launches).toHaveLength(1);
    expect(closures).toBe(0);
    upland.release();
    upland.release();
    expect(closures).toBe(1);
    expect(() => acquireBrowserCompute(room.signal)).toThrow();
  } finally {
    terrain.abort();
    room.abort();
    vi.unstubAllGlobals();
    telemetry.finish(span, "ok");
    await telemetry.shutdown();
  }
});
