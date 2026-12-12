import { expect, it } from "vitest";
import { author, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { buildSiteGeometry } from "@scenurgy/settlement-pack";
import type {
  Cell,
  SiteBatch,
  SiteGeometry,
  SiteMaterial,
  SitePoint,
  SiteSketch,
} from "@scenurgy/settlement-pack";
import {
  installSiteProviders,
  restoreSite,
  riparianSitePack,
  siteDraft,
  siteLayoutCapability,
  strataSitePack,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";

const signal = new AbortController().signal;
const surveys = [
  { seed: 385649118, pitch: 2.75, size: 13, u: 4, v: 5, flip: false },
  { seed: 3175819374, pitch: 3.375, size: 15, u: 6, v: 3, flip: true },
] as const;
type Survey = (typeof surveys)[number];
type Fill = "open" | "dry" | "wet";

/** @param s - Independently reserved seed, axes and dimensions.
 * @param x - Column before transpose. @param z - Row before transpose.
 * @returns The corresponding cell or polygon corner. */
const point = (s: Survey, x: number, z: number): Cell => (s.flip ? [z, x] : [x, z]);

/** @param s - Survey extent. @param fill - An omitted, hard dry or hard wet window.
 * @returns The director's region-level defaults plus sparse point-level exceptions. */
function survey(s: Survey, fill: Fill): SiteSketch {
  const { u, v, size } = s;
  const box = (id: string, x: number, z: number, right: number, base: number) => ({
    id,
    vertices: [point(s, x, z), point(s, right, z), point(s, right, base), point(s, x, base)],
  });
  const w = u + 2,
    d = v + 4;
  const zones = [
    box("west", 0, 0, u, size),
    box("east", w, 0, size, size),
    box("north", u, 0, w, v),
    box("south", u, d, w, size),
    ...(fill === "open" ? [] : [box("basin", u, v, w, d)]),
  ];
  return {
    size,
    cellSize: s.pitch,
    rivers: 0,
    lakes: 0,
    vegetation: 0,
    relief: 8,
    style: { period: s.flip ? 0.8 : 0.19, hue: 195, richness: 0.33 },
    items: [],
    links: [],
    zones,
    zoneFields: zones.map(({ id }) => ({
      zone: id,
      layer: "water",
      value: fill === "wet" && id === "basin" ? 1 : 0,
    })),
    samples: [
      { at: point(s, 2, 2), layer: "height", value: 0.375 },
      { at: point(s, size - 3, size - 3), layer: "forest", value: 0.81 },
    ],
  };
}

const metres = (s: Survey, cell: Cell): Cell => [
  (cell[0] + 0.5 - s.size / 2) * s.pitch,
  (cell[1] + 0.5 - s.size / 2) * s.pitch,
];

/** Read the emitted index stream, not owner envelopes or virtual flat-cell proxies. */
function vertex(batch: SiteBatch, offset: number): SitePoint {
  const index = batch.indices[offset];
  if (index === undefined) throw Error("Missing indexed station");
  const p: SitePoint = [
    batch.positions[3 * index] ?? NaN,
    batch.positions[3 * index + 1] ?? NaN,
    batch.positions[3 * index + 2] ?? NaN,
  ];
  if (!p.every(Number.isFinite)) throw Error("Invalid actual surface");
  return p;
}

/** @param mesh - The reopened detail tier. @param material - Selected actual draw batches.
 * @param at - Projected metric position. @returns Top surface on an independent vertical ray. */
function top(mesh: SiteGeometry, material: SiteMaterial, [x, z]: Cell) {
  let height: number | undefined;
  for (const b of mesh.batches) {
    if (b.material !== material) continue;
    for (let i = 0; i < b.indices.length; i += 3) {
      const [ax, ay, az] = vertex(b, i),
        [bx, by, bz] = vertex(b, i + 1),
        [cx, cy, cz] = vertex(b, i + 2);
      const [ux, uz, vx, vz] = [bx - ax, bz - az, cx - ax, cz - az];
      const det = ux * vz - uz * vx;
      if (Math.abs(det) < 1e-9) continue;
      const u = ((x - ax) * vz - (z - az) * vx) / det,
        v = ((z - az) * ux - (x - ax) * uz) / det;
      if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
      height = Math.max(height ?? -Infinity, ay + u * (by - ay) + v * (cy - ay));
    }
  }
  return height;
}

/** @param mesh - Production near or far indexed output.
 * @param owner - Exact durable boat's local ID. @param water - Recovered level in metres.
 * @returns Actual faces of the hull intersecting the wet height at both details. */
function hull(mesh: SiteGeometry, owner: string, water: number) {
  let min = Infinity,
    max = -Infinity,
    faces = 0;
  for (const b of mesh.batches)
    for (const p of b.parts) {
      if (p.owner !== owner || p.part !== "hull") continue;
      faces += p.faceCount;
      for (let i = 3 * p.firstFace; i < 3 * (p.firstFace + p.faceCount); i++) {
        const [, y] = vertex(b, i);
        min = Math.min(min, y);
        max = Math.max(max, y);
      }
    }
  expect(min).toBeLessThan(water);
  expect(max).toBeGreaterThan(water);
  expect(faces).toBeGreaterThan(0);
  return faces;
}

it("creates a measured mooring only where a bounded survey leaves water free", async () => {
  const installation = await installSiteProviders([strataSitePack, riparianSitePack]),
    reader = await installSiteProviders([riparianSitePack, strataSitePack]);
  expect(reader.metadata.lock).toBe(installation.metadata.lock);
  const host = await installedWorldGeneration({}, [siteLayoutCapability(installation)]);
  for (const s of surveys) {
    for (const fill of ["open", "dry", "wet"] as const) {
      const root = {
        world: parseDurableId(s.flip ? "inlet:east" : "inlet:south", ""),
        timeline: parseDurableId("inlet:" + fill, ""),
        seed: parseWorldSeed(s.seed),
        catalog: installation.metadata.lock,
        revision: 0,
        writerEpoch: 1,
        nextSequence: 1,
      };
      const journal = new WorldJournal(root),
        before = journal.snapshot(),
        initial = siteDraft(root, survey(s, fill));
      const draft = {
        ...initial,
        constraints: [...initial.constraints, author.require("waterAccess", "site:provide.moor")],
      };
      expect(draft.entities).toEqual([]);
      const result = await host.handle(journal, draft, signal);
      if (fill === "dry") {
        // Current bounded search refuses; this reason is not an infeasibility certificate.
        expect(result).toEqual({ kind: "Unresolved", reason: "SearchExhausted" });
        expect(journal.read()).toBe(before.view);
        expect(journal.head()).toEqual(before.head);
        expect(journal.batches(undefined, 1)).toEqual([]);
        expect(journal.commandReceipts(undefined, 1)).toEqual([]);
        continue;
      }
      expect(result).toMatchObject({ kind: "Committed", outcome: { revision: 1 } });
      const archive = journal.captureRootCheckpoint();
      const restored = WorldJournal.recover(root, archive);
      const { plan } = await restoreSite(restored, undefined, reader);
      const [boat] = plan.placed;
      expect(plan.placed).toHaveLength(1);
      if (!boat) throw Error("No resolved mooring");
      expect(boat).toMatchObject({ form: "boat", support: "water", entrance: true, y: 0 });
      expect(plan.lakes).toEqual([]);
      expect(plan.rivers).toEqual([]);
      expect(plan.preparedWater).toEqual(fill === "open" ? [boat.id] : undefined);
      const wet = plan.tiles.flatMap((t, i) =>
        t.water ? ([[i % s.size, Math.floor(i / s.size)]] as const) : [],
      );
      expect(wet).toHaveLength(fill === "open" ? 2 : 8);
      for (const [x, z] of wet) {
        const [u, v] = point(s, x, z); // Transposition is its own inverse.
        expect(u >= s.u && u < s.u + 2 && v >= s.v && v < s.v + 4).toBe(true);
      }
      const [ground] = restored.read().byType("site:Surface", undefined, 2);
      if (!ground) throw Error("No ground supplier");
      expect(restored.read().asset(ground.id)?.recipe).toMatchObject({
        provider: "habitat:basin",
        packageDigest: reader.metadata.packPin("habitat")?.digest,
      });
      const boatId = parseDurableId("site:" + boat.id, "");
      expect(restored.read().asset(boatId)?.recipe).toMatchObject({
        outputType: "site:Boat",
        packageDigest: reader.metadata.packPin("site")?.digest,
      });
      const [dx, dz] = (
        [
          [0, 1],
          [1, 0],
          [0, -1],
          [-1, 0],
        ] as const
      )[boat.turn];
      const shore: Cell = [boat.at[0] + dx, boat.at[1] + dz];
      const ridge = point(s, 2, 2);
      const [tx, tz] = point(s, s.size - 3, s.size - 3);
      expect(plan.tiles[tz * s.size + tx]?.vegetation).toBe(0.81);
      const faces = (["near", "far"] as const).map((detail) => {
        const mesh = buildSiteGeometry(plan, detail, 0, s.size, undefined, reader.stock);
        expect(mesh.nextSurface).toBeUndefined();
        const water = top(mesh, "water", metres(s, boat.at));
        if (water === undefined) throw Error("The indexed water does not underlie the mooring");
        expect(top(mesh, "water", metres(s, shore))).toBeUndefined();
        expect(top(mesh, "earth", metres(s, shore))).toBeCloseTo(0, 5);
        expect(top(mesh, "earth", metres(s, ridge))).toBeCloseTo(3, 5);
        return hull(mesh, boat.id, water);
      });
      expect(faces[0]).toBeGreaterThan(faces[1] ?? Infinity);
      expect(restored.captureRootCheckpoint()).toEqual(archive);
    }
  }
}, 30000);
