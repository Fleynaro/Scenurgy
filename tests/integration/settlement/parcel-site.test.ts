import { createHash } from "node:crypto";
import { parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { ReliefSampler, TerrainTileBuilder } from "@scenurgy/nature-pack";
import { planParcelSite, verifyParcelSite } from "@scenurgy/settlement-pack";
import type {
  GridHeading,
  ParcelGroundSurvey,
  ParcelSite,
  ParcelSiteLimits,
  ParcelSiteRequest,
  ProtectedRect,
} from "@scenurgy/settlement-pack";
import fc from "fast-check";
import { describe, expect, it } from "vitest";

const frame = parseDurableId("city:test-ground", "/frame");
const limits: ParcelSiteLimits = { maxSamples: 2048, maxProtected: 16 };

/** @param lo - Lower X/Z coordinate. @param hi - Upper X/Z coordinate. @returns Closed square in frame-local mm. */
function square(lo: number, hi: number): ProtectedRect {
  return { minXmm: lo, minZmm: lo, maxXmm: hi, maxZmm: hi };
}

/** @param side - Vertex count on each axis. @param step - Sample interval in mm. @param origin - Signed X/Z origin in mm. */
function ground(side = 7, step = 1000, origin = -3000): ParcelGroundSurvey {
  return {
    frame,
    sourceDigest: "b".repeat(64),
    columns: side,
    rows: side,
    originXmm: origin,
    originZmm: origin,
    spacingMm: step,
    heightsMm: Array<number>(side * side).fill(125),
    protectedComplete: true,
    protected: [],
    surface: "triangulatedCells",
  };
}

/** @param g - Trusted survey identity. @param override - Only constraints varied by this test. */
function lot(g: ParcelGroundSurvey, override: Partial<ParcelSiteRequest> = {}): ParcelSiteRequest {
  return {
    frame: g.frame,
    sourceDigest: g.sourceDigest,
    footprint: square(-1000, 1000),
    frontage: "-x",
    accessXmm: -1000,
    accessZmm: 0,
    accessHalfWidthMm: 250,
    minSetbackMm: 0,
    maxReliefMm: 0,
    ...override,
  };
}

/** @param site - Actual gate geometry. @returns One position/width on a different edge, not merely a changed metric. */
function wrongGate(site: ParcelSite): ParcelSite {
  return { ...site, access: { ...site.access, outward: "+x", xMm: site.footprint.maxXmm } };
}

describe("bounded certified parcel siting", () => {
  it("reads full grid cells and exact frontage from actual indexed T07 terrain, then checks the 3–4–5 m corner setback", async () => {
    const sampler = await ReliefSampler.prepare({
      seed: parseWorldSeed(41019),
      frame,
      featureKey: "parcel/affine-crop",
      datumMm: 1500,
      bands: [],
    });
    const mesh = new TerrainTileBuilder(sampler).build({ x: 0, z: 0 }, 16).geometry;
    // Crop the actual regular interior, excluding the perimeter fans. Verify every occupied cell
    // is exactly covered by two complementary triangles. A list of unreferenced vertex heights
    // (or a terrain provider's claim of "flat") would not independently establish this surface.
    const seen = new Map<string, number[]>(),
      ys = new Map<string, number>();
    for (let i = 0; i < mesh.indices.length; i += 3) {
      const vertices = Array.from(mesh.indices.subarray(i, i + 3), (index) => {
        const [x, y, z] = mesh.positions.subarray(index * 3, index * 3 + 3);
        if (x === undefined || y === undefined || z === undefined)
          throw Error("Bad indexed terrain vertex");
        return { x, y, z };
      });
      const x0 = Math.min(...vertices.map((p) => p.x)),
        x1 = Math.max(...vertices.map((p) => p.x));
      const z0 = Math.min(...vertices.map((p) => p.z)),
        z1 = Math.max(...vertices.map((p) => p.z));
      if (x1 <= 4 || x0 >= 28 || z1 <= 4 || z0 >= 28) continue;
      expect(x0 % 4).toBe(0);
      expect(z0 % 4).toBe(0);
      expect([x1 - x0, z1 - z0]).toEqual([4, 4]);
      const cell = [x0, z0].join(":"),
        masks = seen.get(cell) ?? [];
      let mask = 0;
      for (const p of vertices) {
        expect([x0, x1]).toContain(p.x);
        expect([z0, z1]).toContain(p.z);
        // 1.5 m is exactly representable; no optimistic millimetre rounding of a hard constraint.
        expect(Number.isInteger(p.y * 1000)).toBe(true);
        ys.set([p.x, p.z].join(":"), p.y * 1000);
        mask |= 1 << ((p.x === x1 ? 1 : 0) + (p.z === z1 ? 2 : 0));
      }
      masks.push(mask);
      seen.set(cell, masks);
    }
    expect(seen.size).toBe(36);
    for (const masks of seen.values())
      expect(["11,13", "7,14"]).toContain(masks.sort((a, b) => a - b).join(","));
    const crop = ground(7, 4000, 4000),
      heightsMm = Array.from(
        { length: 49 },
        (_, i) => ys.get([4 + (i % 7) * 4, 4 + Math.floor(i / 7) * 4].join(":")) ?? null,
      );
    expect(heightsMm).not.toContain(null);
    const reserve = { minXmm: 23000, maxXmm: 23500, minZmm: 24000, maxZmm: 24001 };
    const snapshot = { ...crop, heightsMm, protected: [reserve] };
    const g = {
      ...snapshot,
      sourceDigest: createHash("sha256").update(JSON.stringify(snapshot)).digest("hex"),
    };
    const q = lot(g, {
      footprint: square(12000, 20000),
      accessXmm: 12000,
      accessZmm: 16000,
      accessHalfWidthMm: 1000,
      minSetbackMm: 5000,
    });
    const result = planParcelSite(g, q, limits);
    if (result.kind !== "Verified") throw Error("Expected an independently surveyed site");
    expect(result.site).toEqual({
      frame,
      sourceDigest: g.sourceDigest,
      footprint: q.footprint,
      access: { xMm: 12000, yMm: 1500, zMm: 16000, outward: "-x", halfWidthMm: 1000 },
    });
    expect([result.minHeightMm, result.maxHeightMm, result.listedClearanceSquaredMm2]).toEqual([
      1500,
      1500,
      "25000000",
    ]);
    expect(verifyParcelSite(g, q, result.site, limits)).toEqual(result);
    expect(planParcelSite(g, { ...q, minSetbackMm: 5001 }, limits)).toEqual({
      kind: "Rejected",
      reason: "Setback",
    });
  });

  it("compares geometric distances to a brute-force all-lattice-points oracle, including touching and contained line/point reserves", () => {
    const random = fc.record({
      x: fc.integer({ min: -10, max: 10 }),
      z: fc.integer({ min: -10, max: 10 }),
      w: fc.integer({ min: 0, max: 3 }),
      h: fc.integer({ min: 0, max: 3 }),
      min: fc.integer({ min: -5, max: -1 }),
      max: fc.integer({ min: 1, max: 4 }),
      setback: fc.integer({ min: 0, max: 5 }),
    });
    fc.assert(
      fc.property(random, (v) => {
        const r = square(v.min, v.max),
          exclusion = { minXmm: v.x, minZmm: v.z, maxXmm: v.x + v.w, maxZmm: v.z + v.h };
        const g = { ...ground(33, 1, -16), protected: [exclusion] };
        // For integer axis-aligned rectangles a closest point pair exists on the integer lattice.
        // Enumerate the two whole footprints instead of repeating the production interval formula.
        let nearest = Infinity;
        for (let x = r.minXmm; x <= r.maxXmm; x++)
          for (let z = r.minZmm; z <= r.maxZmm; z++)
            for (let rx = exclusion.minXmm; rx <= exclusion.maxXmm; rx++)
              for (let rz = exclusion.minZmm; rz <= exclusion.maxZmm; rz++)
                nearest = Math.min(nearest, (x - rx) ** 2 + (z - rz) ** 2);
        const result = planParcelSite(
          g,
          lot(g, {
            footprint: r,
            accessXmm: r.minXmm,
            accessHalfWidthMm: 1,
            minSetbackMm: v.setback,
          }),
          limits,
        );
        if (nearest === 0 || nearest < v.setback ** 2)
          expect(result).toEqual({ kind: "Rejected", reason: "Setback" });
        else
          expect(result).toMatchObject({
            kind: "Verified",
            listedClearanceSquaredMm2: String(nearest),
          });
      }),
      { seed: 41019, numRuns: 160 },
    );
    // An exclusion lying entirely INSIDE a big parcel does not meet its outline, but still forbids it.
    const wet = { ...ground(), protected: [square(0, 0)] };
    expect(planParcelSite(wet, lot(wet), limits)).toEqual({ kind: "Rejected", reason: "Setback" });
  });

  it("does not round a diagonal just short of the setback up to equality in a large signed frame", () => {
    const g0 = ground(11, 100_000_000, -500_000_000);
    const g = {
      ...g0,
      protected: [
        { minXmm: 400_000_000, maxXmm: 400_000_000, minZmm: 200_020_000, maxZmm: 200_020_000 },
      ],
    };
    const n = 200_000_001;
    const q = lot(g, {
      footprint: square(0, 200_000_000),
      accessXmm: 0,
      accessZmm: 100_000_000,
      minSetbackMm: n,
    });
    // dx=2k² and dz=2k for k=10,000. The true squared distance is n² - 1:
    // a binary64 hypotenuse/squared comparison loses this decisive millimetre².
    expect(Number(BigInt(n) ** 2n - 1n)).toBe(Number(BigInt(n) ** 2n));
    expect(planParcelSite(g, q, limits)).toEqual({ kind: "Rejected", reason: "Setback" });
    expect(planParcelSite(g, { ...q, minSetbackMm: n - 1 }, limits)).toMatchObject({
      kind: "Verified",
      listedClearanceSquaredMm2: (BigInt(n) ** 2n - 1n).toString(),
    });
  });

  it("checks all four frontage directions and the actual gate endpoints, not just the centre", () => {
    const g = ground();
    const ports: readonly (readonly [GridHeading, number, number])[] = [
      ["-x", -1000, 0],
      ["+x", 1000, 0],
      ["-z", 0, -1000],
      ["+z", 0, 1000],
    ];
    for (const [frontage, accessXmm, accessZmm] of ports) {
      const q = lot(g, { frontage, accessXmm, accessZmm, accessHalfWidthMm: 1000 });
      expect(planParcelSite(g, q, limits)).toMatchObject({
        kind: "Verified",
        site: { access: { outward: frontage, halfWidthMm: 1000 } },
      });
      // Just one millimetre beyond either boundary cannot be absorbed by an implicit portal tweak.
      expect(planParcelSite(g, { ...q, accessHalfWidthMm: 1001 }, limits)).toEqual({
        kind: "Rejected",
        reason: "Frontage",
      });
    }
    expect(planParcelSite(g, lot(g, { accessZmm: -1000 }), limits)).toEqual({
      kind: "Rejected",
      reason: "Frontage",
    });
    expect(planParcelSite(g, lot(g, { frontage: "+x" }), limits)).toEqual({
      kind: "Rejected",
      reason: "Frontage",
    });
  });

  it("independently rejects equal-area moved rectangles, dishonest port heights/widths and stale evidence", () => {
    const g = ground(),
      q = lot(g),
      plan = planParcelSite(g, q, limits);
    if (plan.kind !== "Verified") throw Error("Expected lot");
    const { site } = plan;
    expect(
      verifyParcelSite(
        g,
        q,
        { ...site, footprint: { ...site.footprint, minXmm: -999, maxXmm: 1001 } },
        limits,
      ),
    ).toEqual({ kind: "Rejected", reason: "Geometry" });
    for (const changed of [
      wrongGate(site),
      { ...site, access: { ...site.access, zMm: 1 } },
      { ...site, access: { ...site.access, halfWidthMm: 249 } },
    ])
      expect(verifyParcelSite(g, q, changed, limits)).toEqual({
        kind: "Rejected",
        reason: "Frontage",
      });
    expect(
      verifyParcelSite(g, q, { ...site, access: { ...site.access, yMm: 126 } }, limits),
    ).toEqual({ kind: "Rejected", reason: "AccessHeight" });
    const other = parseDurableId("city:stacked-floor", "/frame");
    expect(verifyParcelSite(g, q, { ...site, frame: other }, limits)).toEqual({
      kind: "Unknown",
      reason: "Provenance",
    });
    expect(verifyParcelSite({ ...g, sourceDigest: "c".repeat(64) }, q, site, limits)).toEqual({
      kind: "Unknown",
      reason: "Provenance",
    });
    expect(Object.isFrozen(site.footprint)).toBe(true);
    expect(site.footprint).not.toBe(q.footprint);
    // Coordinator readback must be incapable of "verifying" an extinct witness by re-planning.
    expect(Reflect.apply(verifyParcelSite, null, [g, q, undefined, limits])).toEqual({
      kind: "Rejected",
      reason: "Geometry",
    });
  });

  it("charges full-footprint relief and refuses missing/sparse coverage without treating known violations as unknown", () => {
    const base = ground(),
      spike = base.heightsMm.map((h, i) => (i === 24 ? 126 : h)),
      g = { ...base, heightsMm: spike };
    // Only the interior node is raised: checking all four footprint corners would falsely certify a level lot.
    expect(planParcelSite(g, lot(g), limits)).toEqual({ kind: "Rejected", reason: "Relief" });
    expect(planParcelSite(g, lot(g, { maxReliefMm: 1 }), limits)).toMatchObject({
      kind: "Verified",
      minHeightMm: 125,
      maxHeightMm: 126,
    });
    const missing = { ...g, heightsMm: spike.map((h, i) => (i === 16 ? null : h)) };
    expect(planParcelSite(missing, lot(g), limits)).toEqual({ kind: "Rejected", reason: "Relief" });
    expect(planParcelSite(missing, lot(g, { maxReliefMm: 1 }), limits)).toEqual({
      kind: "Unknown",
      reason: "Heights",
    });
    // A gap far away from this closed area cannot retroactively erase one site's proof.
    expect(
      planParcelSite(
        { ...base, heightsMm: base.heightsMm.map((h, i) => (i === 0 ? null : h)) },
        lot(base),
        limits,
      ).kind,
    ).toBe("Verified");
    expect(planParcelSite({ ...base, surface: "unverified" }, lot(base), limits)).toEqual({
      kind: "Unknown",
      reason: "Surface",
    });
    expect(planParcelSite({ ...base, protectedComplete: false }, lot(base), limits)).toEqual({
      kind: "Unknown",
      reason: "Reservations",
    });
    expect(planParcelSite(base, lot(base, { minSetbackMm: 2001 }), limits)).toEqual({
      kind: "Unknown",
      reason: "Coverage",
    });
    expect(planParcelSite(base, lot(base, { accessZmm: 500 }), limits)).toEqual({
      kind: "Unknown",
      reason: "Resolution",
    });
    expect(
      planParcelSite(
        base,
        lot(base, { footprint: { ...square(-1000, 1000), maxXmm: 1250 } }),
        limits,
      ),
    ).toEqual({ kind: "Unknown", reason: "Resolution" });
  });

  it("keeps admission bounded, records terminal diagnostics once and survives exporter failure", () => {
    const g = ground(),
      q = lot(g),
      history: string[] = [];
    const traced: ParcelSiteLimits = {
      ...limits,
      observe: (name) => ({
        finish: (outcome, reason, attrs) => {
          history.push([name, outcome, reason, attrs?.["scenurgy.parcel.heights_read"]].join("/"));
          throw Error("Collector is offline");
        },
      }),
    };
    expect(planParcelSite(g, q, traced).kind).toBe("Verified");
    expect(history).toEqual(["settlement.parcel.plan/ok/Verified/9"]);
    const over = {
      ...g,
      get heightsMm(): readonly (number | null)[] {
        throw Error("Budget must be checked before reading samples");
      },
    };
    expect(planParcelSite(over, q, { ...traced, maxSamples: 48 })).toEqual({
      kind: "BudgetExceeded",
      reason: "Samples",
    });
    expect(
      planParcelSite({ ...g, protected: [square(0, 0)] }, q, { ...traced, maxProtected: 0 }),
    ).toEqual({ kind: "BudgetExceeded", reason: "Reservations" });
    expect(() => planParcelSite(g, { ...q, accessHalfWidthMm: -1 }, traced)).toThrow(
      "Invalid site footprint",
    );
    expect(history.slice(1)).toEqual([
      "settlement.parcel.plan/ok/BudgetExceeded/0",
      "settlement.parcel.plan/ok/BudgetExceeded/0",
      "settlement.parcel.plan/error/Invalid/0",
    ]);
  });
});
