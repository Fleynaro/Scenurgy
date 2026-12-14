import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { ReliefSampler, TerrainTileBuilder } from "@scenurgy/nature-pack";
import { planParcelApproach, verifyParcelApproach } from "@scenurgy/settlement-pack";
import type {
  GridHeading,
  GroundHeightGrid,
  ParcelApproachGeometry,
  ParcelApproachLimits,
  ParcelApproachRequest,
  ProtectedRect,
} from "@scenurgy/settlement-pack";

const frame = parseDurableId("urban:valley", "/frame");
const limits: ParcelApproachLimits = { maxSamples: 256, maxProtected: 4, maxExpansions: 512 };
const columns = 11,
  rows = 9;
const flat: GroundHeightGrid = {
  frame,
  sourceDigest: "b".repeat(64),
  originXmm: 10000,
  originZmm: 10000,
  spacingMm: 1000,
  columns,
  rows,
  heightsMm: Array<number>(columns * rows).fill(100),
  protected: [],
  protectedComplete: true,
};
const spec: ParcelApproachRequest = {
  start: { x: 1, z: 4 },
  departure: "+x",
  halfWidthMm: 200,
  maxGradePermille: 40,
};
const frontage = {
  frame,
  sourceDigest: flat.sourceDigest,
  footprint: { minXmm: 17000, maxXmm: 19000, minZmm: 12000, maxZmm: 16000 },
  access: { xMm: 17000, yMm: 100, zMm: 14000, outward: "-x" as const, halfWidthMm: 500 },
};

function direct(): ParcelApproachGeometry {
  const r = planParcelApproach(flat, spec, frontage, limits);
  if (r.kind !== "Bound") throw Error("Expected the unobstructed surveyed approach");
  return r.geometry;
}

/** Exact XZ overlap oracle for axis-aligned closed geometry, unlike a point-in-lot graph check. */
function meet(a: ProtectedRect, b: ProtectedRect): boolean {
  return (
    Math.max(a.minXmm, b.minXmm) <= Math.min(a.maxXmm, b.maxXmm) &&
    Math.max(a.minZmm, b.minZmm) <= Math.min(a.maxZmm, b.maxZmm)
  );
}

describe("verified full-width approach to a measured parcel entrance", () => {
  it("reroutes around a bank graze on real indexed relief and measures the final cap, station heights and telemetry", async () => {
    const sampler = await ReliefSampler.prepare({
      frame,
      seed: parseWorldSeed(41201),
      featureKey: "valley/frontage",
      datumMm: 100,
      bands: [{ kind: "smooth", amplitudeMm: 850, wavelengthM: 32 }],
    });
    const { geometry } = new TerrainTileBuilder(sampler).build({ x: 0, z: 0 }, 64);
    const heights = new Map<string, number>(),
      edges = new Set<string>();
    const read = (index: number | undefined): readonly [number, number, number] => {
      if (index === undefined) throw Error("Missing indexed face");
      const x = geometry.positions[3 * index],
        y = geometry.positions[3 * index + 1],
        z = geometry.positions[3 * index + 2];
      if (x === undefined || y === undefined || z === undefined)
        throw Error("Missing indexed vertex");
      return [x, Math.round(y * 1000), z];
    };
    for (let i = 0; i < geometry.indices.length; i += 3) {
      const triangle = [
        read(geometry.indices[i]),
        read(geometry.indices[i + 1]),
        read(geometry.indices[i + 2]),
      ] as const;
      for (const [a, b] of [
        [triangle[0], triangle[1]],
        [triangle[1], triangle[2]],
        [triangle[2], triangle[0]],
      ] as const) {
        heights.set([a[0], a[2]].join(":"), a[1]);
        edges.add([a[0], a[2], b[0], b[2]].join(":"));
        edges.add([b[0], b[2], a[0], a[2]].join(":"));
      }
    }
    // The bridge between providers reads emitted indexed triangles, not unreferenced
    // XYZ values or the analytic height sampler. Every chosen edge must actually exist.
    const cells = Array.from(
      { length: columns * rows },
      (_, i) => heights.get([10 + (i % columns), 10 + Math.floor(i / columns)].join(":")) ?? null,
    );
    const river = { minXmm: 13400, maxXmm: 13600, minZmm: 14200, maxZmm: 14500 };
    const data = { ...flat, heightsMm: cells, protected: [river] };
    const grid = {
      ...data,
      sourceDigest: createHash("sha256").update(JSON.stringify(data)).digest("hex"),
    };
    const gateHeight = heights.get("17:14");
    if (gateHeight === undefined) throw Error("Unindexed gate");
    const site = {
      ...frontage,
      sourceDigest: grid.sourceDigest,
      access: { ...frontage.access, yMm: gateHeight },
    };
    const profile = { ...spec, maxGradePermille: 1000 };
    const phases: string[] = [];
    const result = planParcelApproach(grid, profile, site, {
      ...limits,
      observe: (phase) => ({
        finish: (outcome, reason) => {
          phases.push([phase, outcome, reason].join("/"));
        },
      }),
    });
    if (result.kind !== "Bound") throw Error("Expected surveyed detour: " + result.reason);
    expect(phases).toEqual([
      "transport.ground.approach/ok/Planned",
      "transport.parcel.plan/ok/Bound",
    ]);
    expect(result.contact).toEqual({
      xMm: 17000,
      yMm: gateHeight,
      zMm: 14000,
      arrival: "+x",
      outward: "-x",
      halfWidthMm: 200,
    });
    expect(result.horizontalLengthMm).toBe(8000);
    expect(result.footprints.at(-1)).toEqual({
      minXmm: 15800,
      maxXmm: 17000,
      minZmm: 13800,
      maxZmm: 14200,
    });
    let measuredRise = 0;
    for (const [i, p] of result.geometry.stations.entries()) {
      expect(p.yMm).toBe(heights.get([p.xMm / 1000, p.zMm / 1000].join(":")));
      const previous = result.geometry.stations[i - 1],
        sweep = result.footprints[i - 1];
      if (!previous || !sweep) continue;
      expect(
        edges.has([previous.xMm / 1000, previous.zMm / 1000, p.xMm / 1000, p.zMm / 1000].join(":")),
      ).toBe(true);
      measuredRise = Math.max(measuredRise, Math.abs(p.yMm - previous.yMm));
      expect(meet(sweep, river)).toBe(false);
      // All but the terminal interval are disjoint from the *closed* property.
      expect(meet(sweep, site.footprint)).toBe(i === result.geometry.stations.length - 1);
    }
    expect(measuredRise).toBeGreaterThan(0);
    expect(result.maxRiseMm).toBe(measuredRise);
    expect(verifyParcelApproach(grid, profile, site, result.geometry, limits)).toEqual(result);
  });
  it.each([
    ["-x", "+x", -1000, 0, -5000, 0],
    ["+x", "-x", 1000, 0, 5000, 0],
    ["-z", "+z", 0, -1000, 0, -5000],
    ["+z", "-z", 0, 1000, 0, 5000],
  ] as const)(
    "terminates flush against the %s face including the whole road width",
    (outward, arrival, x, z, sx, sz) => {
      const grid = {
        ...flat,
        columns: 13,
        rows: 13,
        originXmm: -6000,
        originZmm: -6000,
        heightsMm: Array<number>(13 * 13).fill(0),
      };
      const lot = {
        ...frontage,
        footprint: { minXmm: -1000, minZmm: -1000, maxXmm: 1000, maxZmm: 1000 },
        access: { xMm: x, zMm: z, yMm: 0, outward, halfWidthMm: 200 },
      };
      const p = {
        ...spec,
        start: { x: (sx + 6000) / 1000, z: (sz + 6000) / 1000 },
        departure: arrival,
      };
      const r = planParcelApproach(grid, p, lot, limits);
      if (r.kind !== "Bound") throw Error("Expected a cardinal frontage: " + r.reason);
      const end = r.footprints.at(-1);
      if (!end) throw Error("Missing final interval");
      const intersection = {
        minXmm: Math.max(lot.footprint.minXmm, end.minXmm),
        maxXmm: Math.min(lot.footprint.maxXmm, end.maxXmm),
        minZmm: Math.max(lot.footprint.minZmm, end.minZmm),
        maxZmm: Math.min(lot.footprint.maxZmm, end.maxZmm),
      };
      // Intersection is a line segment of exactly 400 mm, not a rounded socket at a point.
      const widths = [
        intersection.maxXmm - intersection.minXmm,
        intersection.maxZmm - intersection.minZmm,
      ].sort((a, b) => a - b);
      expect(widths).toEqual([0, 400]);
      expect(r.contact.arrival).toBe(arrival);
      expect(r.horizontalLengthMm).toBe(4000);
    },
  );
  it("rejects forged heights, widths, pins, midpoint river grazing and wrong-direction travel even when the logical endpoints match", () => {
    const g = direct(),
      end = g.stations.at(-1);
    if (!end) throw Error("Missing candidate endpoint");
    const check = (candidate: ParcelApproachGeometry) =>
      verifyParcelApproach(flat, spec, frontage, candidate, limits);
    expect(check({ ...g, halfWidthMm: 100 })).toEqual({ kind: "Rejected", reason: "Width" });
    expect(check({ ...g, frame: parseDurableId("urban:roof", "/frame") })).toEqual({
      kind: "Unknown",
      reason: "Provenance",
    });
    expect(check({ ...g, sourceDigest: "c".repeat(64) })).toEqual({
      kind: "Unknown",
      reason: "Provenance",
    });
    expect(check({ ...g, version: "future:unbounded" })).toEqual({
      kind: "Unknown",
      reason: "GeometryVersion",
    });
    expect(
      check({ ...g, stations: g.stations.map((v, i) => (i === 2 ? { ...v, yMm: v.yMm + 1 } : v)) }),
    ).toEqual({ kind: "Rejected", reason: "GroundContact" });
    expect(check({ ...g, stations: g.stations.slice(0, -1) })).toEqual({
      kind: "Rejected",
      reason: "Endpoint",
    });
    const step = g.stations[1];
    if (!step) throw Error("Expected measured step");
    expect(
      check({ ...g, stations: [g.stations[0] ?? end, step, step, ...g.stations.slice(2)] }),
    ).toEqual({ kind: "Rejected", reason: "RepeatedStation" });
    const river = { minXmm: 13400, maxXmm: 13600, minZmm: 14200, maxZmm: 14200 };
    // Re-pin the present snapshot and even let the candidate claim that new pin.
    // A label-only checker would accept it, but the submitted strip touches the river.
    const grid = { ...flat, sourceDigest: "c".repeat(64), protected: [river] };
    const newSite = { ...frontage, sourceDigest: grid.sourceDigest };
    expect(
      verifyParcelApproach(grid, spec, newSite, { ...g, sourceDigest: grid.sourceDigest }, limits),
    ).toEqual({ kind: "Rejected", reason: "ReservationContact" });
    const interior = { ...end, xMm: end.xMm + 1000 };
    expect(
      verifyParcelApproach(
        flat,
        { ...spec, start: { x: 8, z: 4 }, departure: "-x" },
        frontage,
        { ...g, stations: [interior, end] },
        limits,
      ),
    ).toEqual({ kind: "Rejected", reason: "Heading" });
    // Changing the actual edge slope and reporting matching XYZ does not remove the grade limit.
    const steep = {
      ...flat,
      heightsMm: flat.heightsMm.map((h, i) => (i === 4 * columns + 3 ? 300 : h)),
    };
    expect(
      verifyParcelApproach(
        steep,
        spec,
        frontage,
        { ...g, stations: g.stations.map((p) => (p.xMm === 13000 ? { ...p, yMm: 300 } : p)) },
        limits,
      ),
    ).toEqual({ kind: "Rejected", reason: "Grade" });
  });
  it("never silently snaps or reverses an access, uses an incomplete survey, or treats an overflow as proof of impossibility", () => {
    const plan = (
      access:
        | typeof frontage.access
        | (Omit<typeof frontage.access, "outward"> & { outward: GridHeading }),
    ) => planParcelApproach(flat, spec, { ...frontage, access }, limits);
    expect(plan({ ...frontage.access, outward: "+x" })).toEqual({
      kind: "Rejected",
      reason: "PortBoundary",
    });
    expect(plan({ ...frontage.access, yMm: 101 })).toEqual({
      kind: "Rejected",
      reason: "PortElevation",
    });
    expect(plan({ ...frontage.access, halfWidthMm: 199 })).toEqual({
      kind: "Rejected",
      reason: "OpeningWidth",
    });
    expect(plan({ ...frontage.access, zMm: 16000 })).toEqual({
      kind: "Rejected",
      reason: "PortBoundary",
    });
    expect(plan({ ...frontage.access, zMm: 14100 })).toEqual({
      kind: "Unknown",
      reason: "UnrepresentedPort",
    });
    expect(
      planParcelApproach({ ...flat, protectedComplete: false }, spec, frontage, limits),
    ).toEqual({ kind: "Unknown", reason: "Reservations" });
    expect(
      planParcelApproach(
        { ...flat, heightsMm: flat.heightsMm.map((h, i) => (i === 4 * columns + 7 ? null : h)) },
        spec,
        frontage,
        limits,
      ),
    ).toEqual({ kind: "Unknown", reason: "Heights" });
    expect(planParcelApproach(flat, spec, frontage, { ...limits, maxExpansions: 0 })).toEqual({
      kind: "BudgetExceeded",
      reason: "Expansions",
    });
    expect(
      verifyParcelApproach(flat, spec, frontage, direct(), { ...limits, maxStations: 3 }),
    ).toEqual({ kind: "BudgetExceeded", reason: "Stations" });
    // No bridge is inferred. A complete bank-to-bank closed river across the whole finite
    // survey makes this specific ground-only graph infeasible, not every world layout.
    const block = { minXmm: 13500, maxXmm: 14000, minZmm: 10000, maxZmm: 18000 };
    expect(planParcelApproach({ ...flat, protected: [block] }, spec, frontage, limits)).toEqual({
      kind: "Rejected",
      reason: "NoGridRoute",
    });
  });
  it("rejects shortcuts through a different edge of the lot and does not retain mutable caller geometry", () => {
    // A route can enter through the south fence, leave it again, then approach the
    // correct west gate with a perfectly valid final heading. The earlier intrusion is still hard.
    const ij: readonly (readonly [number, number])[] = [
      [1, 1],
      [2, 1],
      [3, 1],
      [4, 1],
      [5, 1],
      [6, 1],
      [7, 1],
      [8, 1],
      [8, 2],
      [7, 2],
      [6, 2],
      [6, 3],
      [6, 4],
      [7, 4],
    ];
    const stations = ij.map(([x, z]) => ({
      xMm: 10000 + x * 1000,
      zMm: 10000 + z * 1000,
      yMm: 100,
    }));
    expect(
      verifyParcelApproach(
        flat,
        { ...spec, start: { x: 1, z: 1 } },
        frontage,
        { ...direct(), stations },
        limits,
      ),
    ).toEqual({ kind: "Rejected", reason: "ParcelContact" });
    const external = direct().stations.map((p) => ({ ...p }));
    const measured = verifyParcelApproach(
      flat,
      spec,
      frontage,
      { ...direct(), stations: external },
      {
        ...limits,
        observe: () => ({
          finish: () => {
            throw Error("Exporter disconnected");
          },
        }),
      },
    );
    if (measured.kind !== "Bound") throw Error("Expected verified geometry");
    const mutable = external[0];
    if (!mutable) throw Error("Missing initial station");
    mutable.yMm = 999999;
    expect(measured.geometry.stations[0]?.yMm).toBe(100);
  });
});
