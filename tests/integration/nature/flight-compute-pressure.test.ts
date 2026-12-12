import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { expect, it, vi } from "vitest";
import { parseWorldSeed } from "@scenurgy/contracts";
import { ReliefSampler } from "@scenurgy/nature-pack";
import { terrainRecipe } from "@scenurgy/nature-pack/elevation/terrain-design";
import { surveyReferenceRelief } from "@scenurgy/nature-pack/elevation/terrain-relief-specialist";
import { Telemetry } from "@scenurgy/telemetry";
import { acquireBrowserCompute } from "../../../apps/client/compute/compute-browser";
import { ComputePool, type ComputeJob } from "../../../apps/client/compute/compute-pool";
import type { ComputeCommand } from "../../../apps/client/compute/compute-protocol";
import { materializeSite } from "../../../apps/client/compute/site";
import * as sitePacket from "../../../apps/client/compute/site/packet";
import { isSiteJob, record } from "../../../apps/client/compute/site/wire";
import { executeSiteWork } from "../../../apps/client/compute/site/worker";
import { isLandscapeWork } from "../../../apps/client/terrain/generation/landscape-wire";
import { runLandscapeWork } from "../../../apps/client/terrain/generation/landscape-work";
import {
  isTerrainWork,
  runTerrainWork,
} from "../../../apps/client/terrain/generation/terrain-work";
import { terrainWorkerSurvey } from "../../../apps/client/terrain/generation/terrain-worker-survey";
import { createTerrainRegion } from "../../../apps/client/terrain/terrain-region";
import { isCanopyWork } from "../../../apps/client/terrain/generation/stock-wire";
import { runCanopyWork } from "../../../apps/client/terrain/generation/stock-work";
import { roadSurvey } from "../assets/site-road";
import { range, settle } from "./flight-fixture";

it("progresses the actual landscape demand after a charged Standard Site opening", async () => {
  const house = await roadSurvey(false);
  const land = new AbortController(),
    plot = new AbortController();
  const log = new Telemetry("test.shared-landscape", false),
    span = log.start("test.ordinary-pressure");
  const trace = log.inject(span);
  const attempts: string[] = [],
    receipts: string[] = [],
    terrainX: number[] = [];
  let rooms = 0,
    closed = 0;
  let hold: ((deliver: () => void) => void) | undefined;
  let looked = false;
  let malformed = false;
  /** Real Web Worker logic and transfers with only terminal event timing controlled. */
  class Transport extends EventTarget {
    constructor() {
      super();
      rooms++;
    }
    /** @param job - Pool envelope. @param buffers - Detached on real transport ownership. */
    postMessage(job: ComputeCommand, buffers: ArrayBuffer[]) {
      if (job.kind !== "compute.run") return;
      const take = structuredClone(job, { transfer: buffers }).input;
      expect(buffers.every((b) => !b.byteLength)).toBe(true);
      const stop = land.signal;
      let answer;
      if (isLandscapeWork(take)) {
        terrainX.push(take.cell.x);
        answer = runLandscapeWork(take, log, stop);
      } else if (isTerrainWork(take)) answer = runTerrainWork(take, log, stop);
      else if (isCanopyWork(take)) answer = runCanopyWork(take, log, stop);
      else if (isSiteJob(take)) answer = executeSiteWork(take, log, stop);
      else throw Error("Missing real flight job");
      const kind = isSiteJob(take)
        ? "site"
        : isLandscapeWork(take)
          ? "landscape"
          : isCanopyWork(take)
            ? "canopy"
            : "survey";
      attempts.push(kind);
      const barrier = hold;
      hold = undefined;
      void answer.then(
        ({ output, transfer }) => {
          const value: unknown = structuredClone(output, { transfer });
          expect(transfer.every((a) => !a.byteLength)).toBe(true);
          if (malformed && kind === "landscape" && record(value)) value.pin = "0".repeat(64);
          const deliver = () => {
            receipts.push(kind);
            this.dispatchEvent(
              new MessageEvent("message", {
                data: { kind: "compute.completed", version: 1, id: job.id, output: value },
              }),
            );
          };
          if (barrier) barrier(deliver);
          else deliver();
        },
        () => {
          this.dispatchEvent(
            new MessageEvent("message", {
              data: { kind: "compute.failed", version: 1, id: job.id },
            }),
          );
        },
      );
    }
    terminate() {
      closed++;
    }
  }
  vi.stubGlobal("Worker", Transport);
  const ground = acquireBrowserCompute(land.signal),
    site = acquireBrowserCompute(plot.signal);
  const admitted = vi.spyOn(ComputePool.prototype, "submitDeferred");
  let view: Awaited<ReturnType<typeof range>> | undefined;
  let refusal: unknown;
  try {
    const seed = parseWorldSeed(8173057),
      sampler = await ReliefSampler.prepare(terrainRecipe(seed));
    const survey = terrainWorkerSurvey(ground.port, seed, log, trace);
    const cell = { x: 0, z: 0 };
    /** @returns A real held survey and an already accepted full Site waiter. Both Scope
     * owners are separate from the current landscape's cell and stock lifetimes. */
    async function pressure() {
      const captured = new Promise<() => void>((resolve) => {
        if (hold) throw Error("Already holding a survey");
        hold = resolve;
      });
      const initial = survey(sampler, cell, land.signal);
      void initial.catch(() => {});
      const release = await captured;
      const first = admitted.mock.calls.length;
      const opening = materializeSite(
        { prepareAfterAdmission: site.port },
        house.request,
        house.plan,
        log,
        trace,
        plot.signal,
        "near",
        house.catalog,
      );
      void opening.catch(() => {});
      await expect
        .poll(() => admitted.mock.calls.slice(first).some(([job]) => job.key === "site.geometry"))
        .toBe(true);
      return { initial, opening, release };
    }
    const expectedRelief = await surveyReferenceRelief(sampler, cell, land.signal);
    /** @param held - Independent pressure epoch. @returns Only after actual survey and Site settle. */
    async function resume(held: Awaited<ReturnType<typeof pressure>>) {
      held.release();
      expect(await held.initial).toEqual(expectedRelief);
      expect((await held.opening).batches.length).toBeGreaterThan(0);
    }
    let mixedCanopy = false;
    const observe = <R>(job: ComputeJob<R>, future: Promise<R>) => {
      if (isLandscapeWork(job.input) && job.input.cell.x === 6) {
        looked = true;
        void future.catch((reason: unknown) => {
          refusal = reason;
        });
      }
      return future;
    };
    view = await range("compact", undefined, undefined, false, undefined, {
      ...ground.port,
      submit(job) {
        return observe(job, ground.port.submit(job));
      },
      async submitDeferred(job) {
        if (!mixedCanopy && job.key.startsWith("grove/")) {
          // Interrupt real first stock acquisition before submission, not
          // with a synthetic worker status or an invented cached species.
          mixedCanopy = true;
          const first = attempts.length;
          const held = await pressure();
          expect(job).toMatchObject({ small: true, reserveBytes: 8192 });
          const stock = ground.port.submitDeferred(job);
          void stock.catch(() => {});
          expect(attempts.slice(first)).toEqual(["survey"]);
          await resume(held);
          const result = await stock;
          expect(attempts.slice(first)).toEqual(["survey", "site", "canopy"]);
          return result;
        }
        return ground.port.submitDeferred(job);
      },
    });
    expect(await settle(view.flight)).toBe("streaming");
    expect(terrainX).toHaveLength(25);
    expect(mixedCanopy).toBe(true);
    expect(Number(view.dataset["canopyDraws"])).toBeGreaterThan(0);
    const visible = () =>
      view?.scene.meshes.filter(
        (m): m is Mesh =>
          m instanceof Mesh && m.isEnabled() && m.name.startsWith("flight:Terrain surface:"),
      ) ?? [];
    const old = visible();

    const before = attempts.length;
    const held = await pressure();
    view.flight.project([224, 30, 32], [1, 0]);
    await expect
      .poll(
        () =>
          looked ||
          view?.flight.status() === "blocked" ||
          admitted.mock.calls.some(
            ([job]) =>
              job.small && job.key.startsWith("flight/") && job.key.split("/").at(-2) === "6",
          ),
      )
      .toBe(true);
    // The existing window stays valid; a transient scheduling refusal is not
    // allowed to classify its next signed tiles as unverified forever.
    expect(view.flight.status(), refusal instanceof Error ? refusal.message : String(refusal)).toBe(
      "loading",
    );
    expect(view.host.visibleOrigin).toEqual({ x: 3, z: 0 });
    expect(visible()).toEqual(old);
    expect(attempts.slice(before)).toEqual(["survey"]);
    await resume(held);
    expect(await settle(view.flight)).toBe("streaming");
    expect(view.host.visibleOrigin).toEqual({ x: 4, z: 0 });
    expect(visible().filter((mesh) => old.includes(mesh))).toHaveLength(20);
    expect(terrainX).toHaveLength(30);
    expect(terrainX.slice(25)).toEqual([6, 6, 6, 6, 6]);
    expect(receipts.slice(before).filter((kind) => kind !== "canopy")).toEqual([
      "survey",
      "site",
      ...Array.from({ length: 5 }, () => "landscape"),
    ]);
    expect(rooms).toBe(1);

    const now = visible();
    const retiring = await pressure();
    const first = admitted.mock.calls.length;
    view.flight.project([288, 30, 32], [1, 0]);
    await expect.poll(() => admitted.mock.calls.slice(first).some(([job]) => job.small)).toBe(true);
    const stale = admitted.mock.calls[first]?.[0];
    expect(stale?.signal.aborted).toBe(false);
    view.flight.project([324, 30, 32], [-1, 0]);
    expect(await settle(view.flight)).toBe("streaming");
    expect(stale?.signal.aborted).toBe(true);
    await resume(retiring);
    expect(terrainX).toHaveLength(30);
    expect(visible()).toEqual(now);
    expect(view.host.visibleOrigin).toEqual({ x: 4, z: 0 });

    malformed = true;
    view.flight.project([288, 30, 32], [1, 0]);
    expect(await settle(view.flight)).toBe("blocked");
    expect(view.host.visibleOrigin).toEqual({ x: 4, z: 0 });
    expect(visible()).toEqual(now);
    expect(terrainX).toHaveLength(31);
    expect(rooms).toBe(1);
    plot.abort();
    expect(closed).toBe(0);
    land.abort();
    expect(closed).toBe(1);
  } finally {
    await view?.close();
    plot.abort();
    land.abort();
    admitted.mockRestore();
    vi.unstubAllGlobals();
    log.finish(span, "ok");
    await log.shutdown();
  }
}, 22000);

it.each(["flight", "fresh terrain"] as const)(
  "keeps the retiring last loan charged before a succeeding %s",
  async (kind) => {
    const house = await roadSurvey(false);
    const old = new AbortController(),
      next = new AbortController();
    const log = new Telemetry("test.shared-rollover", false),
      span = log.start("test.retiring-site-packet"),
      trace = log.inject(span);
    const posted: ("survey" | "landscape" | "site")[] = [];
    let realms = 0,
      stopped = 0,
      peak = 0;
    let releaseHash = () => {};
    const holding = new Promise<void>((ready) => {
      releaseHash = ready;
    });
    let capture: (packet: ArrayBuffer) => void = () => {
      throw Error("Missing rollover digest sampler");
    };
    const captured = new Promise<ArrayBuffer>((ready) => {
      capture = ready;
    });
    const packetHash = sitePacket.packetHash;
    const encode = vi.spyOn(sitePacket, "packetHash").mockImplementationOnce(async (packet) => {
      capture(packet);
      await holding;
      return packetHash(packet);
    });
    const admitted = vi.spyOn(ComputePool.prototype, "submitDeferred");
    /** Only the message boundary and one actual host digest are paused; both terrain
     * kernels, the exact Site encoder and the normal detached rendering are real. */
    class Transport extends EventTarget {
      constructor() {
        super();
        peak = Math.max(peak, ++realms - stopped);
      }
      /** @param command - The common Worker envelope. @param transfer - Newly owned inputs. */
      postMessage(command: ComputeCommand, transfer: ArrayBuffer[]) {
        if (command.kind !== "compute.run") return;
        const { id, input } = structuredClone(command, { transfer });
        expect(transfer.every((a) => !a.byteLength)).toBe(true);
        const landscape = isLandscapeWork(input);
        const reply = landscape
          ? runLandscapeWork(input, log, next.signal)
          : isTerrainWork(input)
            ? runTerrainWork(input, log, next.signal)
            : isSiteJob(input)
              ? executeSiteWork(input, log, next.signal)
              : undefined;
        if (!reply) throw Error("Unexpected rollover work");
        posted.push(landscape ? "landscape" : isSiteJob(input) ? "site" : "survey");
        void reply.then(
          ({ output, transfer: buffers }) => {
            const value: unknown = structuredClone(output, { transfer: buffers });
            expect(buffers.every((a) => !a.byteLength)).toBe(true);
            this.dispatchEvent(
              new MessageEvent("message", {
                data: { kind: "compute.completed", version: 1, id, output: value },
              }),
            );
          },
          () => {
            this.dispatchEvent(
              new MessageEvent("message", { data: { kind: "compute.failed", version: 1, id } }),
            );
          },
        );
      }
      terminate() {
        stopped++;
      }
    }
    vi.stubGlobal("Worker", Transport);
    let view: Awaited<ReturnType<typeof range>> | undefined;
    try {
      const site = acquireBrowserCompute(old.signal);
      const seed = parseWorldSeed(770127),
        cell = { x: 0, z: 0 },
        sampler = await ReliefSampler.prepare(terrainRecipe(seed));
      const survey = terrainWorkerSurvey(site.port, seed, log, trace);
      expect(await survey(sampler, cell, old.signal)).toEqual(
        await surveyReferenceRelief(sampler, cell, old.signal),
      );
      const before = admitted.mock.calls.length;
      const opening = materializeSite(
        { prepareAfterAdmission: site.port },
        house.request,
        house.plan,
        log,
        trace,
        old.signal,
        "near",
        house.catalog,
      );
      const rejected = expect(opening).rejects.toMatchObject({ name: "AbortError" });
      const stillOwned = await captured;
      expect(stillOwned.byteLength).toBeGreaterThan(0);
      expect(admitted.mock.calls[before]?.[0].reserveBytes).toBe(8 * 1024 * 1024);
      expect(posted).toEqual(["survey"]);
      old.abort();
      await rejected;
      expect(stopped).toBe(1);

      const ground = acquireBrowserCompute(next.signal);
      let world: ReturnType<typeof createTerrainRegion> | undefined;
      if (kind === "fresh terrain") {
        const survey = terrainWorkerSurvey(ground.port, seed, log, trace);
        let offered = false;
        world = createTerrainRegion(seed, undefined, {
          signal: next.signal,
          survey(sampler, cell, signal) {
            offered = true;
            return survey(sampler, cell, signal);
          },
        });
        void world.catch(() => {});
        await expect.poll(() => offered).toBe(true);
        // A raw direct submission would erroneously turn a valid World into a
        // permanent refusal when the retired encoder still owns all credit.
        await Promise.race([world, new Promise<void>((ready) => setImmediate(ready))]);
      } else {
        view = await range(undefined, undefined, undefined, false, undefined, ground.port);
        await expect.poll(() => admitted.mock.calls[before + 1]?.[0].small).toBe(true);
      }
      // Give synchronous preparation a turn without releasing the previous hash.
      await new Promise<void>((ready) => setImmediate(ready));
      expect(admitted.mock.calls[before + 1]?.[0].reserveBytes).toBe(
        (kind === "fresh terrain" ? 128 : 512) * 1024,
      );
      expect(
        posted,
        `retired encoded Site still owns ${String(stillOwned.byteLength)} bytes`,
      ).toEqual(["survey"]);
      expect(realms).toBe(1);
      expect(view?.host.visibleOrigin).toBeUndefined();
      expect(view?.flight.status() ?? "loading").toBe("loading");

      const following = materializeSite(
        { prepareAfterAdmission: ground.port },
        house.request,
        house.plan,
        log,
        trace,
        next.signal,
        "near",
        house.catalog,
      );
      void following.catch(() => {});
      expect(admitted.mock.calls[before + 2]?.[0].reserveBytes).toBe(8 * 1024 * 1024);
      expect(encode).toHaveBeenCalledOnce();

      releaseHash();
      expect((await following).batches.length).toBeGreaterThan(0);
      if (world) {
        const { journal } = await world;
        expect(journal.head().revision).toBe(1);
        view = await range(undefined, undefined, undefined, false, undefined, ground.port, journal);
      }
      if (!view) throw Error("Missing live terrain flight");
      expect(await settle(view.flight)).toBe("streaming");
      expect(view.host.visibleOrigin).toEqual({ x: 3, z: 0 });
      expect(view.dataset.residentTiles).toBe("25");
      expect(posted.filter((work) => work === "landscape")).toHaveLength(25);
      expect(posted.slice(0, 3)).toEqual([
        "survey",
        kind === "fresh terrain" ? "survey" : "landscape",
        "site",
      ]);
      expect(posted.filter((work) => work === "site")).toHaveLength(1);
      // Old host packet, one newly transferred host packet, and the worker's
      // independent re-hash of the latter. No canceled operation retries.
      expect(encode.mock.calls.map(([packet]) => packet.byteLength)).toEqual([
        stillOwned.byteLength,
        0,
        stillOwned.byteLength,
      ]);
      expect(stillOwned.byteLength).toBeGreaterThan(0); // stale packet was never transferred
      expect(realms).toBe(2);
      expect(peak).toBe(1);
    } finally {
      releaseHash();
      await view?.close();
      next.abort();
      old.abort();
      admitted.mockRestore();
      encode.mockRestore();
      vi.unstubAllGlobals();
      log.finish(span, "ok");
      await log.shutdown();
    }
  },
  16000,
);
