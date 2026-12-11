import type { OperationObservation } from "@scenurgy/telemetry";
import { parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { TerrainTile } from "@scenurgy/nature-pack";
import { describe, expect, it, vi } from "vitest";
import {
  planRiverHouseSiting,
  verifyRiverHouseSiting,
} from "../../../apps/world-host/compatibility/river-site/house/river-house-siting";
import { riverSiteOffers } from "../../../apps/world-host/compatibility/river-site/river-site-design";
import { constructRiverSite } from "../../../apps/world-host/compatibility/river-site/river-site-specialists";
import type { SitePlacement } from "../../../apps/world-host/compatibility/river-site/river-site-specialists";
import { measureSweep } from "./river-site-surface-oracle";

/** @param seed - Any installed World seed; the terrace datum must come from indexed geometry.
 * @param index - A or B, chosen from the *same* authenticated river-site capability.
 * @returns Emitted input geometry and a positive control proved actually available before corruption. */
async function fixture(seed = 41017, index: 0 | 1 = 0) {
  const pair = riverSiteOffers.pairs[index];
  const scene = await constructRiverSite(parseWorldSeed(seed), new AbortController().signal, true, [
    pair,
  ]);
  if (scene.kind !== "Measured" || !scene.placements[0])
    throw Error("Missing upstream river survey");
  const placement = scene.placements[0],
    site = planRiverHouseSiting(scene.tile, placement);
  if (!site) throw Error("The real positive placement should support a cottage");
  return { tile: scene.tile, water: scene.water, placement, site };
}

/** @param tile - Otherwise-good indexed terrain whose sampler pin remains unchanged.
 * @param x - Coordinate of a real native grid node, in metres.
 * @param z - Second horizontal coordinate, in metres.
 * @returns A dent exactly 125 mm deep at that point; centreline-only checks can miss this fault. */
function dent(tile: TerrainTile, x: number, z: number): TerrainTile {
  const positions = tile.geometry.positions.slice();
  let changed = 0;
  for (let i = 0; i < positions.length; i += 3) {
    const h = positions[i + 1];
    if (positions[i] === x && positions[i + 2] === z && h !== undefined) {
      positions[i + 1] = h - 0.125;
      changed++;
    }
  }
  expect(changed).toBeGreaterThan(0);
  return { ...tile, geometry: { ...tile.geometry, positions } };
}

describe("measured parcel-to-west-door siting, in one immutable surface frame", () => {
  it.each([
    { seed: 41017, index: 0, west: 36 },
    { seed: 41017, index: 1, west: 48 },
    { seed: 0, index: 0, west: 36 },
    { seed: 928, index: 1, west: 48 },
  ] as const)(
    "covers the pad and both width endpoints on plot $west, seed $seed",
    async ({ seed, index, west }) => {
      const { site, placement, tile, water } = await fixture(seed, index);
      const { connector, pose } = site;
      expect(verifyRiverHouseSiting(tile, placement, JSON.parse(JSON.stringify(site)))).toBe(true);
      expect(pose).toEqual({
        frame: tile.frame,
        westMm: (west + 1) * 1000,
        centerZmm: 32000,
        floorMm: placement.parcel.access.yMm,
      });
      expect(site.terrainDigest).toBe(tile.samplerDigest);
      expect(site.sourceDigest).toBe(placement.approach.sourceDigest);
      expect(site.siteWitness).toBe(placement.witness);
      expect(connector.from).toEqual(placement.approach.stations.at(-1));
      expect(connector.to).toEqual({ xMm: pose.westMm, yMm: pose.floorMm, zMm: pose.centerZmm });
      expect(site.roofBounds).toEqual({
        minXmm: (west + 0.5) * 1000,
        maxXmm: (west + 7.5) * 1000,
        minZmm: 27500,
        maxZmm: 36500,
      });
      expect(site.pad).toEqual({
        minXmm: (west + 1) * 1000,
        maxXmm: (west + 7) * 1000,
        minZmm: 28000,
        maxZmm: 36000,
      });
      // Clip the triangles with an independent floating-point polygon operation. Do not ask the
      // siting verifier a second time as a substitute for measuring its emitted surface/bearing.
      const connectorM = { minX: west, maxX: west + 1, minZ: 31.25, maxZ: 32.75 };
      const deck = measureSweep(
        {
          positions: Float32Array.from(connector.positionsMm, (mm) => mm / 1000),
          indices: Uint16Array.from(connector.indices),
        },
        connectorM,
      );
      expect(deck).toMatchObject({
        areaM2: 1.5,
        lowM: pose.floorMm / 1000,
        highM: pose.floorMm / 1000,
        contacts: 2,
      });
      for (const [rect, requiredM2] of [
        [connectorM, 1.5],
        [{ minX: west + 1, maxX: west + 7, minZ: 28, maxZ: 36 }, 48],
      ] as const) {
        const support = measureSweep(tile.geometry, rect);
        expect(support.areaM2).toBeCloseTo(requiredM2, 11);
        expect(support.lowM).toBe(deck.lowM);
        expect(support.highM).toBe(deck.highM);
        expect(measureSweep(water, rect).contacts).toBe(0);
      }
    },
  );

  it("refuses undermined pads and road shoulders even with all route stations and pins unchanged", async () => {
    const { site, placement, tile } = await fixture();
    // First point bears the house's northern wall and lies outside the entire connector. The
    // second breaks the source road's rear shoulder, far from every selected centreline station.
    for (const [x, z] of [
      [40, 36],
      [32, 28],
    ] as const) {
      const damaged = dent(tile, x, z);
      expect(damaged.samplerDigest).toBe(site.terrainDigest);
      expect(planRiverHouseSiting(damaged, placement)).toBeUndefined();
      expect(verifyRiverHouseSiting(damaged, placement, site)).toBe(false);
    }
    // Siting reads the actual covered subset, not max relief over the entire world. A local dent in
    // a remote intact cell should not masquerade as loss of foundation support.
    expect(planRiverHouseSiting(dent(tile, 56, 12), placement)).toEqual(site);
  });

  it("refuses an actual terrain hole even if every station, node height and backing digest survive", async () => {
    const { tile, placement, site } = await fixture();
    const { positions, indices } = tile.geometry;
    // Replace a true pad face inside [36..44]×[28..36] with a duplicate. Removing only vertices
    // would be a weaker adversary: the false positive under test is a *complete point survey*.
    const candidate = indices.slice();
    let erased = false;
    for (let n = 0; n < indices.length; n += 3) {
      if (
        indices.subarray(n, n + 3).every((id) => {
          const x = positions[id * 3],
            z = positions[id * 3 + 2];
          return x !== undefined && z !== undefined && x >= 36 && x <= 44 && z >= 28 && z <= 36;
        })
      ) {
        candidate.set(indices.subarray(0, 3), n);
        erased = true;
        break;
      }
    }
    expect(erased).toBe(true);
    expect(
      verifyRiverHouseSiting(
        { ...tile, geometry: { ...tile.geometry, indices: candidate } },
        placement,
        site,
      ),
    ).toBe(false);
  });

  it("requires a full-width, level road in the same frame, tied to this accepted frontage", async () => {
    const { tile, placement, site } = await fixture();
    const foreign = parseDurableId("elsewhere:surface", ""),
      route = placement.approach,
      lot = placement.parcel;
    const alternate = await fixture(41017, 1);
    const changes: readonly SitePlacement[] = [
      { ...placement, pair: alternate.placement.pair },
      { ...placement, parcel: { ...lot, access: { ...lot.access, outward: "+x" } } },
      {
        ...placement,
        parcel: { ...lot, footprint: { ...lot.footprint, maxXmm: lot.footprint.maxXmm - 1 } },
      },
      { ...placement, approach: { ...route, frame: foreign } },
      { ...placement, approach: { ...route, sourceDigest: "0".repeat(64) } },
      { ...placement, approach: { ...route, halfWidthMm: route.halfWidthMm - 1 } },
      {
        ...placement,
        approach: {
          ...route,
          stations: route.stations.map((s, i) => (i === 0 ? s : { ...s, zMm: s.zMm + 1 })),
        },
      },
      {
        ...placement,
        approach: { ...route, stations: route.stations.map((s) => ({ ...s, yMm: s.yMm + 1 })) },
      },
      {
        ...placement,
        footprints: placement.footprints.map((f) => ({ ...f, maxXmm: f.maxXmm - 1 })),
      },
      {
        ...placement,
        approach: { ...route, stations: Array.from({ length: 33 }, () => lot.access) },
      },
    ];
    for (const changed of changes) {
      expect(planRiverHouseSiting(tile, changed)).toBeUndefined();
      expect(verifyRiverHouseSiting(tile, changed, site)).toBe(false);
    }
  });

  it("binds actual ground-strip faces, eaves and floor rather than trusting positive labels", async () => {
    const { tile, placement, site } = await fixture();
    const c = site.connector;
    const proposals: readonly unknown[] = [
      { ...site, terrainDigest: "1".repeat(64) },
      { ...site, siteWitness: "2".repeat(64) },
      { ...site, pose: { ...site.pose, floorMm: site.pose.floorMm + 1 } },
      { ...site, roofBounds: { ...site.roofBounds, maxXmm: site.roofBounds.maxXmm + 1 } },
      { ...site, connector: { ...c, to: { ...c.to, xMm: c.to.xMm - 1 } } },
      { ...site, connector: { ...c, indices: [0, 1, 2, 0, 1, 2] } },
      {
        ...site,
        connector: { ...c, positionsMm: c.positionsMm.map((n, i) => (i === 1 ? n + 1 : n)) },
      },
      { ...site, connector: { ...c, positionsMm: Array(1024).fill(0) } },
      { ...site, unexpected: "not in the pinned edition" },
      null,
    ];
    for (const candidate of proposals)
      expect(verifyRiverHouseSiting(tile, placement, candidate)).toBe(false);
    // An external worker's object must not run a getter while the writer is verifying it.
    const getter = vi.fn(() => {
      throw Error("side effect");
    });
    const trap = Object.defineProperty({ ...site }, "pad", { enumerable: true, get: getter });
    expect(verifyRiverHouseSiting(tile, placement, trap)).toBe(false);
    expect(getter).not.toHaveBeenCalled();
  });

  it("emits bounded OTel finish reasons; disabled and throwing exporters don't alter geometry", async () => {
    const { tile, placement, site } = await fixture(),
      finish = vi.fn<OperationObservation["finish"]>(),
      observe = vi.fn(() => ({ finish }));
    expect(planRiverHouseSiting(tile, placement, observe)).toEqual(site);
    // A structurally valid but changed connector reaches the independent builder readback.
    const forged = { ...site, connector: { ...site.connector, indices: [0, 1, 2, 0, 1, 2] } };
    expect(verifyRiverHouseSiting(tile, placement, forged, observe)).toBe(false);
    expect(observe.mock.calls).toEqual([
      ["settlement.house.siting.plan"],
      ["settlement.placement.frontage.plan"],
      ["settlement.house.siting.verify"],
      ["settlement.placement.frontage.verify"],
    ]);
    expect(finish.mock.calls.map((entry) => entry[1])).toEqual([
      "Placed",
      "Surveyed",
      "Candidate",
      "GeometryMismatch",
    ]);
    const broken = () => {
      throw Error("offline collector");
    };
    expect(planRiverHouseSiting(tile, placement, broken)).toEqual(site);
    expect(verifyRiverHouseSiting(tile, placement, site, () => ({ finish: broken }))).toBe(true);
  });
});
