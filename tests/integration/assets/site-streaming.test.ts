import { createHash, type Hash } from "node:crypto";
import { Telemetry } from "@scenurgy/telemetry";
import { ComputePool } from "../../../apps/client/compute/compute-pool";
import { buildFrontierBlock, planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import { materializeSite, openFrontierReader } from "../../../apps/client/compute/site";
import { isSiteJob } from "../../../apps/client/compute/site/wire";
import { executeSiteWork } from "../../../apps/client/compute/site/worker";
import { expect, it } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { restoreSite, siteDraft } from "@scenurgy/settlement-pack/specialists";
import {
  buildSiteGeometry,
  sitePartAtFace,
  type SiteGeometry,
  type SiteSketch,
} from "@scenurgy/settlement-pack";
import { WorldJournal } from "@scenurgy/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { bundledSite } from "../../../apps/client/composition/site-installation";
import { geometryBytes, siteOutputBytes } from "../../../apps/client/compute/site/packet";

const signal = new AbortController().signal;

/** Submit abstract services and specific owner pins across a bent wet cut.
 * A cold journal must be sufficient to reconstruct every output page.
 * @param seed - Deterministic world seed. @param size - Number of square stations.
 * @param vegetation - Gross canopy demand, independent of object placement. */
async function town(seed: number, size: number, vegetation: number) {
  const kit = await bundledSite(),
    registry = await installedWorldGeneration();
  const root = {
    world: parseDurableId("detail:world", ""),
    timeline: parseDurableId("detail:timeline", ""),
    seed: parseWorldSeed(seed),
    catalog: kit.metadata.lock,
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
  };
  const n = Math.floor(size / 2);
  const input: SiteSketch = {
    size,
    cellSize: 3.125,
    style: { hue: seed % 360, period: 0.34, richness: 0.85 },
    relief: 0,
    vegetation,
    rivers: 0,
    lakes: 0,
    samples: [],
    courses: [
      {
        id: "reach",
        layer: "water",
        vertices: [
          [n, 0],
          [n, n],
          [n + 1, n],
          [n + 1, size - 1],
        ],
      },
    ],
    items: [
      { id: "market", form: "trade", pin: [3, 4] },
      { id: "inn", form: "hall", pin: [size - 5, size - 5] },
      { id: "shepherd", form: "house", pin: [4, size - 5] },
      { id: "lights", form: "light", amount: [3, 3] },
    ],
    links: [
      { kind: "connect", from: "market", to: "inn", distance: 1 },
      { kind: "connect", from: "shepherd", to: "market", distance: 1 },
    ],
  };
  const journal = new WorldJournal(root);
  const outcome = await registry.handle(journal, canonicalJson(siteDraft(root, input)), signal);
  if (outcome.kind !== "Committed") throw Error(canonicalJson(outcome));
  const frozen = structuredClone(journal.captureRootCheckpoint());
  const cold = WorldJournal.recover(root, frozen);
  const { request, plan } = await restoreSite(cold, undefined, kit);
  return { request, plan, kit };
}

/** Only the Worker scheduling boundary is local here. Both directions use actual
 * transferred ownership. The pool, hash/trace envelopes, edition lookup, worker
 * verification and split/retry logic are all the normal client implementations.
 * @param telemetry - Shared instrumentation for this in-process transport. */
function transport(telemetry: Telemetry) {
  const packets: number[] = [],
    sent: number[] = [];
  let detached = true;
  let receive: (value: unknown) => void = () => {};
  const life = new AbortController();
  const pool = new ComputePool(() => ({
    listen(callback) {
      receive = callback;
    },
    dispose() {
      life.abort();
    },
    send(command, buffers) {
      if (command.kind === "compute.cancel") {
        life.abort();
        return;
      }
      const input: unknown = structuredClone(command.input, { transfer: [...buffers] });
      if (!isSiteJob(input)) throw Error("Invalid site job");
      sent.push(input.packet.byteLength);
      detached &&= buffers.every((b) => !b.byteLength);
      void executeSiteWork(input, telemetry, life.signal).then(
        ({ output, transfer }) => {
          packets.push(transfer.reduce((n, b) => n + b.byteLength, 0));
          const copy: unknown = structuredClone(output, { transfer });
          detached &&= transfer.every((b) => !b.byteLength);
          receive({ kind: "compute.completed", version: 1, id: command.id, output: copy });
        },
        () => {
          receive({ kind: "compute.failed", version: 1, id: command.id });
        },
      );
    },
  }));
  return { pool, packets, sent, detached: () => detached };
}

/** Re-batching can reorder materials, change vertex numbering and split one part
 * across packets. Compare the ordered indexed triangles *within* each physical
 * owner, finish and part. Reversing a winding, dropping a repeated leaf or losing
 * a single vertex colour now changes the witness, even if totals still agree.
 * @param mesh - One whole survey, either computed directly or joined after transfer. */
function signatures(mesh: SiteGeometry) {
  const groups = new Map<string, Hash>();
  // Each expanded vertex has XYZ position, XYZ normal and linear RGBA colour.
  const triangle = new Float32Array(3 * (3 + 3 + 4));
  const bits = new Uint8Array(triangle.buffer);
  let faces = 0;
  for (const batch of mesh.batches) {
    for (const part of batch.parts) {
      const key = JSON.stringify([part.owner, batch.material, part.part]);
      const digest = groups.get(key) ?? createHash("sha256");
      groups.set(key, digest);
      const end = part.firstFace + part.faceCount;
      for (let face = part.firstFace; face < end; face++) {
        if (sitePartAtFace(batch, face) !== part) throw Error("Unpickable face: " + key);
        for (let corner = 0; corner < 3; corner++) {
          const index = batch.indices[3 * face + corner];
          if (index === undefined) throw Error("Missing face corner");
          const base = 10 * corner;
          triangle.set(batch.positions.subarray(3 * index, 3 * index + 3), base);
          triangle.set(batch.normals.subarray(3 * index, 3 * index + 3), base + 3);
          triangle.set(batch.colors.subarray(4 * index, 4 * index + 4), base + 6);
        }
        digest.update(bits);
        faces++;
      }
    }
  }
  const owners = new Map(mesh.owners.map(({ id, bounds }) => [id, bounds]));
  return {
    faces,
    owners,
    bounds: mesh.bounds,
    coverage: mesh.coverage,
    fingerprints: new Map([...groups].map(([key, hash]) => [key, hash.digest("hex")])),
  };
}

it.each([
  [391, 19, 0.8],
  [578, 24, 1],
] as const)(
  "reassembles transferred material and owner streams after cold publication, seed %i",
  async (seed, size, vegetation) => {
    const { plan, kit, request } = await town(seed, size, vegetation);
    expect(plan.tiles.some((tile) => tile.bridge)).toBe(true);
    const telemetry = new Telemetry("test.site.stream", false);
    const stream = transport(telemetry);
    const span = telemetry.start("test.site.recovery");
    const counts: number[] = [];
    let verified = false;
    try {
      for (const detail of ["near", "far"] as const) {
        const direct = buildSiteGeometry(plan, detail, 0, size, undefined, kit.stock);
        const first = stream.packets.length;
        const rendered = await materializeSite(
          stream.pool,
          request,
          plan,
          telemetry,
          telemetry.inject(span),
          signal,
          detail,
          kit.metadata.lock,
        );
        const pages = stream.packets.slice(first);
        // A worker forgetting a transfer list would quietly clone valid bytes.
        // Every byte reaching the consumer must have left the worker by transfer.
        const consumed = rendered.batches.reduce(
          (n, b) =>
            n +
            b.positions.byteLength +
            b.normals.byteLength +
            b.colors.byteLength +
            b.indices.byteLength,
          0,
        );
        expect(stream.detached()).toBe(true);
        expect(pages.reduce((sum, bytes) => sum + bytes, 0)).toBe(consumed);
        expect(Math.max(...pages)).toBeLessThanOrEqual(siteOutputBytes);
        if (geometryBytes(direct.batches) > siteOutputBytes) {
          // A split carries no geometry. At least two child strips must arrive.
          expect(pages).toContain(0);
          expect(pages.filter(Boolean).length).toBeGreaterThan(1);
        }
        const actual = signatures(rendered);
        expect(actual).toEqual(signatures(direct));
        expect(new Set(actual.owners.keys())).toEqual(new Set(plan.placed.map((p) => p.id)));
        counts.push(actual.faces);
      }
      expect(counts[0]).toBeGreaterThan(counts[1] ?? 0);
      verified = true;
    } finally {
      stream.pool.dispose();
      telemetry.finish(span, verified ? "ok" : "error");
    }
  },
  30000,
);

it("transfers a signed source only on first read and once again after a different World evicts it", async () => {
  const telemetry = new Telemetry("test.region.reader", false),
    stream = transport(telemetry),
    span = telemetry.start("test.site.signed");
  let done = false;
  try {
    const channel = async (seed: number, size: number) => {
      const { plan, request, kit } = await town(seed, size, 0.8);
      const field = planSiteFrontier(request, plan, kit.stock);
      if (field.kind !== "Planned") throw Error(field.detail);
      const read = await openFrontierReader(
        stream.pool,
        request,
        field,
        telemetry,
        telemetry.inject(span),
        kit.metadata.lock,
      );
      return { field, read };
    };
    const a = await channel(391, 19),
      b = await channel(578, 24);
    const first = await a.read([-2, 1], signal);
    const second = await a.read([-1, 1], signal);
    expect(second).toEqual(buildFrontierBlock(a.field, [-1, 1]));
    await b.read([-2, 1], signal);
    // A miss from a realm restart, a replacement installation or a different source
    // has the same recovery path. Re-open once through the complete verifier.
    const revisited = await a.read([-2, 1], signal);
    expect(revisited).toEqual(first);
    expect(revisited.geometry?.batches[0]?.positions).not.toBe(
      first.geometry?.batches[0]?.positions,
    );
    expect(stream.packets).toHaveLength(5);
    expect(stream.packets[3]).toBe(0);
    expect(stream.sent[0]).toBeGreaterThan(16384);
    expect(stream.sent[1]).toBeLessThan(256);
    expect(stream.sent[3]).toBeLessThan(256);
    expect(stream.sent[4]).toBe(stream.sent[0]);
    expect(stream.detached()).toBe(true);
    const retired = new AbortController();
    retired.abort();
    await expect(a.read([1, 1], retired.signal)).rejects.toThrow();
    expect(stream.sent).toHaveLength(5);
    done = true;
  } finally {
    stream.pool.dispose();
    telemetry.finish(span, done ? "ok" : "error");
  }
}, 30000);
