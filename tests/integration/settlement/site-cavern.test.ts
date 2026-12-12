import { expect, it } from "vitest";
import { Ray } from "@babylonjs/core/Culling/ray";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import {
  buildSiteGeometry,
  materializeSiteCavern,
  sitePose,
  sitePartAtFace,
  siteSurfaceBehavior,
  parcelCells,
  stockExtents,
} from "@scenurgy/settlement-pack";
import type { SiteGeometry, SitePlan, SiteItem, SiteSketch } from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  cavernSitePack,
  restoreSite,
  siteDraft,
  siteGeneration,
  siteFrame,
} from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { geometryReply, packetHash } from "../../../apps/client/compute/site/packet";
import { executeSiteWork } from "../../../apps/client/compute/site/worker";
import { walkGalleries } from "./gallery-walk";
import { withNativeContacts } from "../physics/native-contact-chamber";

/** @param local - Complete local shape. @param from - Eye in metres.
 * @param direction - Unit view. @returns Nearest actual opaque surface, without
 * using the verifier's station projections or testing a named part first. */
function pick(local: SiteGeometry, from: Vec3, direction: Vec3) {
  const ray = new Ray(new Vector3(...from), new Vector3(...direction));
  let nearest = Infinity;
  let part: string | undefined;
  for (const b of local.batches) {
    const vertex = (k: number) => Vector3.FromArray(b.positions, 3 * Number(b.indices[k]));
    for (let i = 0; i < b.indices.length; i += 3) {
      const hit = ray.intersectsTriangle(vertex(i), vertex(i + 1), vertex(i + 2));
      if (!hit || hit.distance <= 0 || hit.distance >= nearest) continue;
      const slot = sitePartAtFace(b, i / 3);
      if (!slot || slot.owner !== local.owners[0]?.id) throw Error("Unattributed stone");
      if (siteSurfaceBehavior(b.material, slot.part).opaque) {
        nearest = hit.distance;
        part = slot.part;
      }
    }
  }
  return part;
}

const style = { period: 0.21, richness: 0.57, hue: 92 };
const stop = new AbortController().signal;
const kit = () => installSiteProviders([cavernSitePack]);

/** @param seed - One independent World. @param extra - Hard or soft site facts.
 * @returns The actual public result and its recovery root. No direct solver fallback. */
async function admit(seed: number, extra: Partial<SiteSketch> = {}) {
  const installation = await kit();
  const root = {
    world: parseDurableId("probe:earth", ""),
    timeline: parseDurableId("probe:edition", ""),
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
    seed: parseWorldSeed(seed),
    catalog: installation.metadata.lock,
  };
  const journal = new WorldJournal(root);
  const draft = siteDraft(root, {
    size: 24,
    cellSize: 3,
    style,
    relief: 4,
    vegetation: 0.22,
    rivers: 0,
    lakes: 0,
    samples: [],
    links: [],
    items: [{ id: "sink", form: "hollow:Subterranean", pin: [7, 6] }],
    ...extra,
  });
  const api = await siteGeneration(journal, undefined, { installation });
  const result = await api.handle(canonicalJson(draft), stop);
  return { journal, root, result };
}

/** @param plan - Recovered final layout. @param geometry - Actual whole site, not a local gallery.
 * Verify the front station, grade, open sky and rock compartment in the same native frame. */
async function traverse(plan: SitePlan, geometry: SiteGeometry) {
  const owner = parseDurableId("fixture:site", "");
  const bodies = geometry.batches.flatMap((batch) => {
    const kept = batch.parts.flatMap((p) =>
      siteSurfaceBehavior(batch.material, p.part).solid
        ? Array.from(batch.indices.subarray(p.firstFace * 3, (p.firstFace + p.faceCount) * 3))
        : [],
    );
    return kept.length
      ? [{ owner, contact: { positions: batch.positions, indices: new Uint32Array(kept) } }]
      : [];
  });
  await withNativeContacts(
    {
      frame: siteFrame,
      covered: { min: [-250, -65, -250], max: [250, 256, 250] },
      bodies,
      profile: { radius: 0.28, height: 1.72, maxDistance: 32, endpointError: 0.00001 },
    },
    (q) => {
      for (const item of plan.placed.filter((i) => i.form === "hollow:Cavern")) {
        const p = sitePose(item, plan.cellSize),
          centre = (plan.size * plan.cellSize) / 2;
        const dir = (p.turn * Math.PI) / 2;
        const at = (z: number, y: number): Vec3 => [
          p.x - centre + z * Math.sin(dir),
          item.y + y,
          p.z - centre + z * Math.cos(dir),
        ];
        const ramp = ((item.depth - 1) * plan.cellSize) / 2,
          length = ramp - 0.5;
        const drop = Math.min(3.337, ramp * 0.275),
          fall = Math.min(3.5074 - drop, length * 0.265);
        const path = [
          at(ramp + plan.cellSize, 0.96),
          at(ramp, 0.96),
          at(0, 0.96 - drop),
          at(-length * 0.72, 0.96 - drop - 0.72 * fall),
        ];
        for (let i = 1; i < path.length; i++) {
          const a = path[i - 1],
            b = path[i];
          if (!a || !b) throw Error("Incomplete path");
          expect(q.sweep(a, b).kind).toBe("Clear");
          expect(q.sweep(b, a).kind).toBe("Clear");
        }
        const sky = q.ray(at(ramp * 0.5, 4), at(ramp * 0.5, -5));
        expect(sky.kind).toBe("Hit");
        if (sky.kind === "Hit")
          expect(Math.abs(sky.position[1] - item.y + drop * 0.5)).toBeLessThan(0.01);
        const rock = q.ray(at(-length * 0.45, 0.9 - drop - 0.45 * fall), at(-length * 0.45, 5));
        expect(rock.kind).toBe("Hit");
        const ground = q.ray(at(-length * 0.45, 0.9 - drop - 0.45 * fall), at(-length * 0.45, -6));
        expect(ground.kind).toBe("Hit");
        if (ground.kind === "Hit") expect(ground.position[1]).toBeLessThan(item.y - 2.2);
        expect(
          q.sweep(at(-length * 0.72, 0.9 - drop - 0.72 * fall), at(-ramp, 0.9 - drop - fall)).kind,
        ).toBe("Blocked");
      }
    },
  );
}

it("negotiates underground exploration on a flat and a sloped joint survey, verifies cold contacts through each assigned route", async () => {
  for (const [seed, options] of [
    [701, { relief: 0, cellSize: 4 }],
    [
      50107,
      {
        items: [
          { id: "north", form: "hollow:Subterranean", pin: [5, 6] },
          { id: "south", form: "hollow:Cavern", pin: [17, 7] },
          { id: "west", form: "hollow:Subterranean", pin: [9, 18] },
        ],
        links: [
          { from: "north", to: "south", kind: "connect", distance: 1 },
          { from: "south", to: "west", kind: "connect", distance: 1 },
          { from: "north", to: "west", kind: "connect", distance: 1 },
        ],
      },
    ],
  ] as const) {
    const { root, journal, result } = await admit(seed, options);
    expect(result).toMatchObject({ kind: "Committed" });
    const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
    const restored = await kit();
    const { plan, request } = await restoreSite(cold, undefined, restored);
    expect(plan.placed.filter((i) => i.form === "hollow:Cavern")).toHaveLength(
      seed === 701 ? 1 : 3,
    );
    for (const item of plan.placed)
      expect(cold.read().asset(parseDurableId("site:" + item.id, ""))?.recipe).toMatchObject({
        outputType: "hollow:Cavern",
        packageDigest: restored.metadata.packPin("hollow")?.digest,
      });
    for (const detail of ["near", "far"] as const) {
      const t = new Telemetry("test.cavern", false),
        span = t.start("test.cavern.transfer");
      try {
        const packet = new TextEncoder().encode(
          canonicalJson({
            op: "geometry",
            catalog: restored.metadata.lock,
            plan,
            request,
            detail,
            begin: 0,
            end: plan.size,
            firstSurface: 0,
          }),
        ).buffer;
        const hash = await packetHash(packet);
        const { output, transfer } = await executeSiteWork(
          { kind: "site.work", version: 1, packet, hash, trace: t.inject(span) },
          t,
          stop,
          restored,
        );
        expect(output.traceId).toBe(span.spanContext().traceId);
        const geometry = geometryReply(structuredClone(output.value, { transfer }));
        if (geometry === "split" || geometry.nextSurface !== undefined)
          throw Error("Unexpected partial survey");
        await traverse(plan, geometry);
        if (detail === "near") expect(await walkGalleries(plan, geometry)).toBeGreaterThan(0);
      } finally {
        t.finish(span, "ok");
      }
    }
    // A forged road in the retired pad must fail even if the caller only
    // asks for the preceding strip (where no owner batch is emitted yet).
    const first = plan.placed[0];
    if (!first) throw Error("Missing gallery owner");
    const tiles = plan.tiles.map((tile, i) =>
      i === first.at[0] + first.at[1] * plan.size ? { ...tile, road: true } : tile,
    );
    expect(() =>
      buildSiteGeometry({ ...plan, tiles }, "near", 0, 1, undefined, restored.stock),
    ).toThrow("Terrain joint");
    expect(() =>
      buildSiteGeometry(
        { ...plan, placed: [...plan.placed, first] },
        "near",
        0,
        1,
        undefined,
        restored.stock,
      ),
    ).toThrow("Overlapping terrain joints");
    for (const item of plan.placed) {
      let lastCost = 0;
      for (const [detail, limit] of [
        [8, 16254],
        [16, 45738],
        [32, 134442],
      ] as const) {
        const local = materializeSiteCavern(item, plan.cellSize, plan.seed, detail);
        const verify = restored.stock.form(item.form)?.verify;
        expect(verify?.(item, local)).toBe(true);
        expect(pick(local, [0, 5, 3], [0, -1, 0])).toBe("approach");
        expect(pick(local, [0, 5, -3], [0, -1, 0])).toBe("mantle");
        expect(pick(local, [0, -2, -3], [0, -1, 0])).toBe("floor");
        expect(pick(local, [0, -2, -3], [0, 1, 0])).toBe("vault");
        expect(pick(local, [0, -2, -3], [0, 0, -1])).toBe("endwall");
        expect(pick(local, [0, 1.18, 2], [0, 0, -1])).toBe("arch");
        const bytes = local.batches.reduce(
          (total, b) =>
            total +
            b.colors.byteLength +
            b.positions.byteLength +
            b.normals.byteLength +
            b.indices.byteLength,
          0,
        );
        expect(bytes).toBe(limit);
        expect(bytes).toBeGreaterThan(lastCost);
        lastCost = bytes;
        const again = materializeSiteCavern(item, plan.cellSize, plan.seed, detail);
        expect(again).toEqual(local);
        const batch = again.batches[0];
        if (!batch) throw Error("Missing excavation streams");
        batch.positions[1] = 20;
        expect(verify?.(item, again)).toBe(false);
      }
    }
  }
}, 30000);

it("refuses a wet pinned portal and leaves the root unchanged", async () => {
  const { journal, result } = await admit(701, {
    samples: [{ at: [7, 6], layer: "water", value: 1 }],
  });
  expect(result.kind).not.toBe("Committed");
  expect(journal.head().revision).toBe(0);
});

it("measures 140 seeded pads across multiple physical sampling pitches and rejects an undersized lease", async () => {
  const installation = await kit();
  const r = installation.stock.form("hollow:Cavern");
  if (!r) throw Error("Missing physical provider");
  for (const step of [1, 1.1, 2, 3, 4, 6, 10]) {
    const item: SiteItem = {
      id: "deep",
      form: r.form,
      ...parcelCells(r, step),
      style,
      floors: 1,
      entrance: true,
      support: "land",
    };
    for (let seed = 0; seed < 20; seed++)
      expect(stockExtents(item, step, seed, undefined, installation.stock)).toBeDefined();
    expect(
      stockExtents({ ...item, depth: 1 }, step, 0, undefined, installation.stock),
    ).toBeUndefined();
  }
}, 30000);
