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
import { isSiteJob, record } from "../../../apps/client/compute/site/wire";
import { executeSiteWork } from "../../../apps/client/compute/site/worker";
import { isLandscapeWork } from "../../../apps/client/terrain/generation/landscape-wire";
import { runLandscapeWork } from "../../../apps/client/terrain/generation/landscape-work";
import {
  isTerrainWork,
  runTerrainWork,
} from "../../../apps/client/terrain/generation/terrain-work";
import { terrainWorkerSurvey } from "../../../apps/client/terrain/generation/terrain-worker-survey";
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
