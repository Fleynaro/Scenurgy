import { parseDurableId } from "@scenurgy/contracts";
import type { SurfaceCell } from "@scenurgy/contracts";
import { buildRiverReach, verifyRiverReach } from "@scenurgy/nature-pack";
import type { LakeBank, RiverReachMesh, RiverReachRequest } from "@scenurgy/nature-pack";
import { planGroundApproach } from "@scenurgy/settlement-pack";
import type { GroundHeightGrid } from "@scenurgy/settlement-pack";
import { describe, expect, it } from "vitest";

const frame = parseDurableId("test:river-bank", "/frame"),
  pin = "a".repeat(64);
const side = 17,
  pitch = 4;

/** @param axis - Test both cardinal orientations; the pack contains no fixture coordinates.
 * @param reverse - Reverse flow AND physical slope, rather than silently turning water uphill.
 * @param cell - Signed frame tile containing the local bank; projection must survive far origins.
 * @returns A conforming, indexed, one-metre-deep V-section and a three-knot passive guide.
 * All ordinates are multiples of 1/8 m so these reference values are exactly representable in Float32.
 */
function fixture(axis: "x" | "z" = "z", reverse = false, cell: SurfaceCell = { x: -2, z: 1 }) {
  const positions = new Float32Array(side * side * 3);
  const indices: number[] = [];
  for (let iz = 0; iz < side; iz++)
    for (let ix = 0; ix < side; ix++) {
      const x = ix * pitch,
        z = iz * pitch,
        u = axis === "z" ? z : x,
        v = axis === "z" ? x : z;
      const level = reverse ? u / 8 - 1 : 7 - u / 8;
      const offset = Math.min(1, Math.abs(v - 16) / 4 - 1);
      const a = iz * side + ix;
      positions.set([x, level + offset, z], 3 * a);
      if (ix + 1 < side && iz + 1 < side) {
        const b = a + 1,
          c = a + side,
          d = c + 1;
        // Alternate diagonals deliberately: a verifier must use the supplied faces, not
        // regenerate a preferred index array and accidentally validate it instead of the proposal.
        indices.push(...((ix + iz) % 2 ? [a, c, b, c, d, b] : [a, c, d, a, d, b]));
      }
    }
  const bank: LakeBank = {
    frame,
    samplerDigest: pin,
    cell,
    positions,
    indices: Uint16Array.from(indices),
  };
  const knots = reverse ? [56, 32, 8] : [8, 32, 56];
  const request: RiverReachRequest = {
    profile: {
      frame,
      sourceDigest: pin,
      complete: true,
      sourceMm: 6000,
      outletMm: 0,
      minGradePermille: 125,
      maxGradePermille: 125,
      stations: knots.map((u) => ({
        xMm: 64000 * cell.x + 1000 * (axis === "x" ? u : 16),
        zMm: 64000 * cell.z + 1000 * (axis === "z" ? u : 16),
        window: { minMm: 0, maxMm: 6000 },
      })),
    },
    halfWidthMm: 4000,
    minCenterDepthMm: 1000,
  };
  return { bank, request };
}

/** @param positions - Actual transferable XYZ buffer. @param indices - Indexed water/ground triangles.
 * @param x - Tile-local metres at the probe. @param z - Tile-local metres at the probe.
 * @returns Surface Y from an independent vertical barycentric ray, or undefined in an uncovered patch. */
function verticalRay(
  positions: Float32Array,
  indices: Uint16Array,
  x: number,
  z: number,
): number | undefined {
  for (let i = 0; i < indices.length; i += 3) {
    const read = (j: number, k: number) => Number(positions[3 * Number(indices[i + j]) + k]);
    const a = read(0, 0),
      b = read(0, 2),
      dx1 = read(1, 0) - a,
      dz1 = read(1, 2) - b,
      dx2 = read(2, 0) - a,
      dz2 = read(2, 2) - b;
    const det = dx1 * dz2 - dx2 * dz1,
      s = ((x - a) * dz2 - (z - b) * dx2) / det,
      t = (dx1 * (z - b) - dz1 * (x - a)) / det;
    if (s >= 0 && t >= 0 && s + t <= 1)
      return read(0, 1) * (1 - s - t) + read(1, 1) * s + read(2, 1) * t;
  }
  return undefined;
}

function positive(bank: LakeBank, request: RiverReachRequest): RiverReachMesh {
  const result = buildRiverReach(bank, request);
  if (result.kind !== "Witness")
    throw Error("Expected a verified river fixture: " + JSON.stringify(result));
  return result.mesh;
}

describe("pinned passive river footprint on final indexed terrain", () => {
  it("proves actual continuous depth, shoreline, lateral bank and signed exclusion after transfer", () => {
    for (const axis of ["z", "x"] as const)
      for (const reverse of [false, true]) {
        // Near the supported signed cell limit Math.fround(world X) loses entire local channels;
        // both builders and probes retain local floats and use exact frame millimetres for the receipt.
        const { bank, request } = fixture(axis, reverse, { x: -2_147_483_648, z: 2_147_483_647 });
        const source = positive(bank, request);
        const mesh = structuredClone(source, {
          transfer: [source.positions.buffer, source.normals.buffer, source.indices.buffer],
        });
        expect(source.indices.length).toBe(0);
        const proved = verifyRiverReach(bank, request, mesh);
        const ox = 64000 * bank.cell.x,
          oz = 64000 * bank.cell.z;
        expect(proved).toEqual({
          kind: "Verified",
          footprint:
            axis === "z"
              ? { minXmm: ox + 12000, maxXmm: ox + 20000, minZmm: oz + 8000, maxZmm: oz + 56000 }
              : { minXmm: ox + 8000, maxXmm: ox + 56000, minZmm: oz + 12000, maxZmm: oz + 20000 },
        });
        // Independent rays at off-grid locations probe triangle interiors and both shore contacts.
        for (const u of [8, 17.125, 32, 49.75, 56])
          for (const v of [11.5, 12, 13.75, 16, 19, 20, 20.5]) {
            const [x, z] = axis === "z" ? [v, u] : [u, v];
            const water = verticalRay(mesh.positions, mesh.indices, x, z);
            const bankY = verticalRay(bank.positions, bank.indices, x, z);
            const expected = reverse ? u / 8 - 1 : 7 - u / 8;
            expect(bankY).toBeCloseTo(expected + Math.min(1, Math.abs(v - 16) / 4 - 1), 10);
            if (v < 12 || v > 20) expect(water).toBeUndefined();
            else expect(water).toBeCloseTo(expected, 10);
          }
      }
  });

  it("hands the measured closed footprint to transport without a cross-pack implementation dependency", () => {
    const { bank, request } = fixture("z", false, { x: 0, z: 0 });
    const actual = verifyRiverReach(bank, request, positive(bank, request));
    if (actual.kind !== "Verified") throw Error("No verified wet reservation");
    // Both alternatives follow the same surveyed row. A legitimate dry path to the east succeeds;
    // extending it west through the water fails, with no bridge permission or fabricated detour.
    const grid: GroundHeightGrid = {
      frame,
      sourceDigest: pin,
      columns: 17,
      rows: 1,
      spacingMm: 4000,
      originXmm: 0,
      originZmm: 24000,
      heightsMm: Array.from(
        { length: 17 },
        (_, i) => 1000 * Number(verticalRay(bank.positions, bank.indices, i * pitch, 24)),
      ),
      protectedComplete: true,
      protected: [actual.footprint],
    };
    const limits = { maxSamples: 17, maxProtected: 1, maxExpansions: 100 };
    const dry = {
      start: { x: 8, z: 0 },
      end: { x: 12, z: 0 },
      departure: "+x",
      arrival: "+x",
      halfWidthMm: 750,
      maxGradePermille: 1000,
    } as const;
    expect(planGroundApproach(grid, dry, limits).kind).toBe("Planned");
    expect(planGroundApproach(grid, { ...dry, start: { x: 0, z: 0 } }, limits).kind).toBe(
      "NoGridRoute",
    );
  });

  it("detects an interior weir, a leaking shoreline, a one-float bank breach and missing topology at the original pin", () => {
    const { bank, request } = fixture(),
      water = positive(bank, request);
    const poke = (x: number, z: number, y: number) => {
      const positions = bank.positions.slice();
      positions[3 * ((z / pitch) * side + x / pitch) + 1] = y;
      return verifyRiverReach({ ...bank, positions }, request, water);
    };
    // The mutated vertices are away from the guide ends. Source/outlet metadata are unchanged.
    expect(poke(16, 28, 7 - 28 / 8 - 0.5)).toEqual({ kind: "Rejected", reason: "BedDepth" });
    // A change well under one millimetre must not be rounded onto the contact plane.
    expect(poke(12, 32, 3 - 2 ** -22)).toEqual({ kind: "Rejected", reason: "Shoreline" });
    expect(poke(8, 40, 7 - 40 / 8 - 2 ** -22)).toEqual({ kind: "Rejected", reason: "OpenBank" });
    const indices = bank.indices.slice(),
      offset = 6 * ((32 / pitch) * (side - 1) + 16 / pitch);
    indices.copyWithin(offset, offset + 3, offset + 6);
    // Same face count and same absolute area, but one half-cell appears twice and the other is absent.
    expect(verifyRiverReach({ ...bank, indices }, request, water)).toEqual({
      kind: "Unknown",
      reason: "BankCoverage",
    });
  });

  it("never accepts self-attested water indices, levels, width, coordinate frame or grade", () => {
    const { bank, request } = fixture(),
      water = positive(bank, request);
    const indices = water.indices.slice();
    indices.copyWithin(0, 3, 6);
    expect(verifyRiverReach(bank, request, { ...water, indices })).toEqual({
      kind: "Rejected",
      reason: "WaterGeometry",
    });
    const positions = water.positions.slice();
    // Raise BOTH rails at the middle station. Coverage and width are unchanged; the numerical
    // downstream grade now refutes this candidate even though the measured endpoints still agree.
    positions[7] = 3.125;
    positions[10] = 3.125;
    expect(verifyRiverReach(bank, request, { ...water, positions })).toEqual({
      kind: "Rejected",
      reason: "WaterGeometry",
    });
    const tooNarrow = water.positions.slice();
    for (let i = 0; i < tooNarrow.length; i += 6) tooNarrow[i] = 13;
    expect(verifyRiverReach(bank, request, { ...water, positions: tooNarrow })).toEqual({
      kind: "Rejected",
      reason: "WaterGeometry",
    });
    expect(
      verifyRiverReach(bank, request, { ...water, frame: parseDurableId("test:other", "") }),
    ).toEqual({ kind: "Unknown", reason: "StaleBank" });
    expect(verifyRiverReach({ ...bank, samplerDigest: "f".repeat(64) }, request, water)).toEqual({
      kind: "Unknown",
      reason: "StaleBank",
    });
  });

  it("distinguishes support, profile contradiction, precision, budgets and diagnostic failure", () => {
    const { bank, request } = fixture(),
      p = request.profile;
    // A proof about just one profile is not a verdict about a different route or surface.
    expect(buildRiverReach(bank, { ...request, profile: { ...p, outletMm: 1 } })).toEqual({
      kind: "Rejected",
      reason: "Profile",
    });
    expect(buildRiverReach(bank, { ...request, profile: { ...p, complete: false } })).toEqual({
      kind: "Unknown",
      reason: "IncompletePath",
    });
    expect(
      buildRiverReach(bank, {
        ...request,
        profile: {
          ...p,
          stations: p.stations.map((s, i) => (i === 1 ? { ...s, window: null } : s)),
        },
      }),
    ).toEqual({ kind: "Unknown", reason: "MissingHeightWindow" });
    expect(
      buildRiverReach(bank, {
        ...request,
        profile: {
          ...p,
          stations: p.stations.map((s, i) => (i === 1 ? { ...s, xMm: s.xMm + 500 } : s)),
        },
      }),
    ).toEqual({ kind: "Unknown", reason: "UnsupportedGuide" });
    expect(
      buildRiverReach(bank, {
        ...request,
        profile: {
          ...p,
          sourceMm: 6001,
          outletMm: 1,
          stations: p.stations.map((s) => ({ ...s, window: { minMm: 0, maxMm: 6001 } })),
        },
      }),
    ).toEqual({ kind: "Unknown", reason: "MeshPrecision" });
    expect(buildRiverReach(bank, { ...request, bankMarginMm: 13000 })).toEqual({
      kind: "Unknown",
      reason: "BankCoverage",
    });
    expect(buildRiverReach(bank, request, { maxStations: 2 })).toEqual({
      kind: "BudgetExceeded",
      reason: "Stations",
    });
    expect(
      buildRiverReach(bank, request, { maxBankTriangles: bank.indices.length / 3 - 1 }),
    ).toEqual({ kind: "BudgetExceeded", reason: "BankMesh" });
    expect(() => buildRiverReach(bank, request, { maxStations: -1 })).toThrow(RangeError);
    let finishes = 0;
    const mesh = positive(bank, request);
    expect(
      verifyRiverReach(bank, request, mesh, {
        observe: (phase) => ({
          finish: (_outcome, reason, counts) => {
            expect(phase).toBe("nature.hydrology.verify_reach");
            expect(reason).toBe("Verified");
            expect(counts?.["scenurgy.hydrology.stations"]).toBe(3);
            finishes++;
            throw Error("Exporter offline");
          },
        }),
      }).kind,
    ).toBe("Verified");
    expect(finishes).toBe(1);
    expect(
      buildRiverReach(bank, request, {
        observe: () => {
          throw Error("No telemetry");
        },
      }).kind,
    ).toBe("Witness");
  });
});
