import { createHash } from "node:crypto";
import { expect, it, vi } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { ReliefSampler } from "@scenurgy/nature-pack";
import { installedTerrain, terrainRecipe } from "@scenurgy/nature-pack/elevation/terrain-design";
import { surveyReferenceRelief } from "@scenurgy/nature-pack/elevation/terrain-relief-specialist";
import { buildSiteGeometry, type SiteGeometry } from "@scenurgy/settlement-pack";
import { siteDraft, siteGeneration } from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { bundledSite } from "../../../apps/client/composition/site-installation";
import * as browserCompute from "../../../apps/client/compute/compute-browser";
import { ComputePool } from "../../../apps/client/compute/compute-pool";
import type { ComputeCommand } from "../../../apps/client/compute/compute-protocol";
import * as sitePacket from "../../../apps/client/compute/site/packet";
import { isSiteJob, record } from "../../../apps/client/compute/site/wire";
import { executeSiteWork } from "../../../apps/client/compute/site/worker";
import { site } from "../../../apps/client/player/capabilities/site.player";
import { openSiteView } from "../../../apps/client/rendering/site";
import {
  decodeTerrainTile,
  isTerrainWork,
  runTerrainWork,
  type TerrainWork,
} from "../../../apps/client/terrain/generation/terrain-work";
import { terrainWorkerSurvey } from "../../../apps/client/terrain/generation/terrain-worker-survey";

// Stop only at the graphics boundary; retained recipient, queued Worker
// transport, all generating kernels, actual transfers and readback are real.
vi.mock("../../../apps/client/rendering/site", () => ({ openSiteView: vi.fn() }));

const cap = 8 * 1024 * 1024;
const surveyed = 128 * 1024;
const scenery = 512 * 1024;

/** @param signal - Scope of the actual World.Generate command. @returns A cold installed
 * ordinary Site journal with a signed road, not a mock provider or alternate authoring path. */
async function coldSite(signal: AbortSignal) {
  const kit = await bundledSite();
  const genesis = {
    world: parseDurableId("test:ordinary-site-compute", ""),
    timeline: parseDurableId("test:main", ""),
    seed: parseWorldSeed(31721),
    catalog: kit.metadata.lock,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const writer = new WorldJournal(genesis);
  const host = await siteGeneration(writer, undefined, { installation: kit });
  const command = siteDraft(genesis, {
    size: 15,
    cellSize: 4.3,
    relief: 1.2,
    vegetation: 0.4,
    rivers: 0,
    lakes: 0,
    style: { period: 0.2, richness: 0.58, hue: 28 },
    links: [],
    items: [{ id: "lantern", form: "lamp", pin: [4, 6] }],
    samples: [0, 1, 2].map((x) => ({ at: [x, 7], layer: "road", value: 1 })),
  });
  expect(await host.handle(canonicalJson(command), signal)).toMatchObject({ kind: "Committed" });
  return WorldJournal.recover(genesis, structuredClone(writer.captureRootCheckpoint()));
}

/** @param geometry - Stock rebuilt directly, or exact transferred renderer input.
 * @returns Digests of all numeric streams and labels, without copying typed arrays. */
function meshDigest(geometry: SiteGeometry) {
  const hash = createHash("sha256");
  for (const { material, parts, positions, normals, colors, indices } of geometry.batches) {
    hash.update(canonicalJson([material, parts]));
    for (const view of [positions, normals, colors, indices]) {
      hash.update(String(view.byteLength) + ":");
      hash.update(new Uint8Array(view.buffer, view.byteOffset, view.byteLength));
    }
  }
  return hash.digest("hex");
}

it.each(["verified handoff", "cancelled waiter", "retired receipt", "altered label"] as const)(
  "keeps an ordinary cold Site %s on one terrain worker budget",
  async (kind) => {
    const workers: Transport[] = [];
    const issued: { realm: Transport; job: Extract<ComputeCommand, { kind: "compute.run" }> }[] =
      [];
    const cancelled: number[] = [];
    let closed = 0;
    const siteLife = new AbortController(),
      terrainLife = new AbortController(),
      signal = new AbortController();
    const telemetry = new Telemetry("test.shared-site", false),
      span = telemetry.start("test.cold-overlap"),
      trace = telemetry.inject(span);

    /** Browser-shaped transport with a controllable receipt, running the same actual kernels. */
    class Transport extends EventTarget {
      constructor() {
        super();
        workers.push(this);
      }
      /** @param command - Exact running envelope. @param transfer - Worker-owned input buffers. */
      postMessage(command: ComputeCommand, transfer: ArrayBuffer[]) {
        if (command.kind === "compute.cancel") cancelled.push(command.id);
        else issued.push({ realm: this, job: structuredClone(command, { transfer }) });
        expect(transfer.every((a) => a.byteLength === 0)).toBe(true);
      }
      /** Observe last-borrower termination separately from per-attempt retirement. */
      terminate() {
        closed++;
      }
    }

    const parseGeometry = sitePacket.geometryReply;
    /** @param i - Expected real dispatch index. @param retag - Change one ordinal label only.
     * @returns A terminal event with actual detached buffers. May be delivered after retirement. */
    async function complete(i: number, retag = false) {
      await expect.poll(() => issued[i] !== undefined).toBe(true);
      const current = issued[i];
      if (!current) throw Error("Missing worker job");
      const { realm, job } = current;
      const work = job.input;
      const result = isSiteJob(work)
        ? await executeSiteWork(work, telemetry, signal.signal)
        : isTerrainWork(work)
          ? await runTerrainWork(work, telemetry, signal.signal)
          : undefined;
      if (!result?.transfer.length) throw Error("Missing actual transferable buffers");
      const copy: unknown = structuredClone(result.output, { transfer: result.transfer });
      expect(result.transfer.every((a) => a.byteLength === 0)).toBe(true);
      if (retag) {
        if (!record(copy)) throw Error("Missing geometry envelope");
        const geometry = parseGeometry(copy.value);
        if (geometry === "split") throw Error("Unexpected bounded fixture split");
        const i = geometry.batches.findIndex((b) => b.parts.some((p) => p.owner === "lantern"));
        const batch = geometry.batches[i];
        const part = batch?.parts.find((p) => p.owner === "lantern");
        if (!part) throw Error("Missing installed lamp attribution");
        copy.value = {
          ...geometry,
          batches: geometry.batches.map((b, j) =>
            i === j
              ? {
                  ...b,
                  parts: b.parts.map((p) => (p === part ? { ...p, part: "counterfeit-lamp" } : p)),
                }
              : b,
          ),
        };
        // The corruption is not a framing error and never rewrites any mesh array.
        expect(parseGeometry(copy.value)).not.toBe("split");
      }
      return () => {
        realm.dispatchEvent(
          new MessageEvent("message", {
            data: { kind: "compute.completed", version: 1, id: job.id, output: copy },
          }),
        );
      };
    }

    vi.stubGlobal("Worker", Transport);
    const admission = vi.spyOn(ComputePool.prototype, "submitDeferred");
    // The terrain reference survey uses the small lane too. Isolate Site
    // calls without hiding their count or permitting an extra opening.
    const siteAdmissions = () =>
      admission.mock.calls.filter(([job]) => job.key.startsWith("site."));
    const encode = vi.spyOn(sitePacket, "packetHash");
    const boundary = Error("Reached real checked render handoff");
    const borrow = browserCompute.acquireBrowserCompute;
    let siteLoan: ReturnType<typeof borrow> | undefined;
    const ownership = vi
      .spyOn(browserCompute, "acquireBrowserCompute")
      .mockImplementation((owner) => {
        const borrowed = borrow(owner);
        if (owner === siteLife.signal) siteLoan = borrowed;
        return borrowed;
      });
    const view = vi
      .mocked(openSiteView)
      .mockReset()
      .mockImplementation(async () => {
        if (!siteLoan) throw Error("Missing initial Site loan");
        // A deliberately cancelled submission would normally fail as a job;
        // check the distinct loan error without dispatching from this boundary.
        const stopped = new AbortController();
        stopped.abort();
        await expect(
          siteLoan.port.submit({
            key: "retired-site-port",
            priority: 1,
            input: null,
            reserveBytes: 1,
            signal: stopped.signal,
            decode: () => null,
          }),
        ).rejects.toThrow("Compute loan released");
        throw boundary;
      });
    const ground = borrow(terrainLife.signal);
    const extraDuringDecode: Promise<unknown>[] = [];
    const decode = vi.spyOn(sitePacket, "geometryReply").mockImplementation((raw) => {
      // A boundary/telemetry observer cannot spend the original full 8 MiB
      // again while it is receiving and independently checking this result.
      const pending = ground.port.submit({
        key: "competing-credit-during-site-readback",
        priority: 1,
        input: null,
        reserveBytes: 1,
        decode: () => null,
      });
      void pending.catch(() => {});
      extraDuringDecode.push(pending);
      return parseGeometry(raw);
    });
    try {
      const journal = await coldSite(signal.signal),
        { head, view: facts } = journal.snapshot();
      const seed = parseWorldSeed(8173057),
        sampler = await ReliefSampler.prepare(terrainRecipe(seed)),
        { catalog } = await installedTerrain();
      const cell = { x: 0, z: 0 };
      const survey = terrainWorkerSurvey(ground.port, seed, telemetry, trace);
      const first = survey(sampler, cell, signal.signal);
      void first.catch(() => {});
      const terrainReceipt = await complete(0);
      const peers = [-1, 0].flatMap((x) =>
        ([8, 16] as const).map((detail) => {
          const input: TerrainWork = {
            kind: "terrain.tile",
            version: 1,
            catalog,
            seed,
            pin: sampler.digest,
            resource: "scenery-v1",
            cell: { x, z: 0 },
            detail,
            trace,
          };
          const pending = ground.port.submit({
            input,
            key: "terrain/scenery/" + String(x) + "/" + String(detail),
            priority: 10,
            signal: signal.signal,
            reserveBytes: scenery,
            decode: (value) => decodeTerrainTile(value, input),
          });
          void pending.catch(() => {});
          return pending;
        }),
      );
      const status = { dataset: {}, textContent: "" };
      const launch = site.open(
        { kind: "restored", journal },
        // The native renderer is probed separately; these controls cannot attest readiness.
        {
          status: status as unknown as HTMLElement,
          canvas: {} as HTMLCanvasElement,
          step: {} as HTMLButtonElement,
        },
        telemetry,
        siteLife.signal,
      );
      void launch.catch(() => {});
      await expect.poll(() => siteAdmissions().length, { timeout: 5000 }).toBe(1);
      expect(siteAdmissions()[0]?.[0]).toMatchObject({
        key: "site.geometry",
        reserveBytes: cap,
      });
      expect(encode).not.toHaveBeenCalled();
      expect(view).not.toHaveBeenCalled();
      expect(issued).toHaveLength(1);
      expect(workers).toHaveLength(1);
      if (kind === "cancelled waiter") {
        siteLife.abort();
        await expect(launch).rejects.toMatchObject({ name: "AbortError" });
        expect(cancelled).toEqual([]);
      }
      terrainReceipt();
      expect(await first).toEqual(await surveyReferenceRelief(sampler, cell, signal.signal));
      // Each was accepted before the Site waiter. Let them finish without
      // cancellation or user retry. No Site packet can hash while one owns credit.
      for (let i = 1; i <= peers.length; i++) {
        const settle = await complete(i);
        expect(encode).not.toHaveBeenCalled();
        settle();
      }
      for (const tile of await Promise.all(peers)) expect(tile.indices.length).toBeGreaterThan(0);
      if (kind === "cancelled waiter") {
        expect(encode).not.toHaveBeenCalled();
        expect(issued).toHaveLength(1 + peers.length);
      } else {
        const siteRun = 1 + peers.length;
        const settle = await complete(siteRun, kind === "altered label");
        const entry = issued[siteRun];
        if (!entry || !isSiteJob(entry.job.input)) throw Error("Missing admitted Site transfer");
        const previousCharge = 6 * 1024 * 1024 + entry.job.input.packet.byteLength * 2;
        expect(previousCharge).toBe(6_356_430);
        expect(previousCharge + surveyed + peers.length * scenery).toBe(8_584_654);
        expect(previousCharge + surveyed + peers.length * scenery).toBeGreaterThan(cap);
        expect(entry.realm).toBe(issued[0]?.realm);
        if (kind === "retired receipt") {
          siteLife.abort();
          expect(cancelled).toEqual([entry.job.id]);
          await expect(launch).rejects.toMatchObject({ name: "AbortError" });
          await expect(
            ground.port.submit({
              key: "still-in-worker",
              priority: 2,
              input: null,
              reserveBytes: 1,
              decode: () => null,
            }),
          ).rejects.toThrow("Compute pool budget exceeded");
        }
        settle();
        if (kind === "altered label")
          await expect(launch).rejects.toThrow("Site attribution: label");
        if (kind === "verified handoff") {
          await expect(launch).rejects.toBe(boundary);
          const presented = view.mock.calls[0];
          if (!presented?.[2]?.plan) throw Error("No verified geometry at the draw boundary");
          const [, geometry, { plan }] = presented;
          const kit = await bundledSite();
          const expected = buildSiteGeometry(plan, "near", 0, plan.size, undefined, kit.stock);
          expect(meshDigest(geometry)).toBe(meshDigest(expected));
          expect(geometry.owners.map(({ id }) => id)).toEqual(["lantern"]);
          expect(siteAdmissions()).toHaveLength(1); // The original open, not a retry.
        }
      }
      expect(extraDuringDecode).toHaveLength(
        kind === "verified handoff" || kind === "altered label" ? 1 : 0,
      );
      for (const pending of extraDuringDecode)
        await expect(pending).rejects.toThrow("Compute pool budget exceeded");
      expect(view).toHaveBeenCalledTimes(kind === "verified handoff" ? 1 : 0);
      expect(journal.head()).toBe(head);
      expect(journal.read()).toBe(facts);
      expect(status.dataset).toEqual({});
      const following = issued.length;
      const next = { x: 1, z: 0 },
        second = survey(sampler, next, signal.signal);
      void second.catch(() => {});
      (await complete(following))();
      expect(await second).toEqual(await surveyReferenceRelief(sampler, next, signal.signal));
      expect(workers).toHaveLength(1);
      expect(issued.every(({ realm }) => realm === workers[0])).toBe(true);
      expect(closed).toBe(0);
      terrainLife.abort();
      expect(closed).toBe(1);
    } finally {
      signal.abort();
      siteLife.abort();
      terrainLife.abort();
      view.mockReset();
      ownership.mockRestore();
      decode.mockRestore();
      encode.mockRestore();
      admission.mockRestore();
      vi.unstubAllGlobals();
      telemetry.finish(span, "ok");
      await telemetry.shutdown();
    }
  },
  15000,
);
