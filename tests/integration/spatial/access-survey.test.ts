import { parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { buildRiverReach, TerrainTileBuilder } from "@scenurgy/nature-pack";
import type { LakeBank, RiverReachRequest, TerrainTile } from "@scenurgy/nature-pack";
import { verifyCrossingDeck, verifyLevelPavement } from "@scenurgy/settlement-pack";
import { describe, expect, it } from "vitest";
import {
  buildRiverSiteGround,
  surveyTerracedReach,
} from "@scenurgy/settlement-pack/reference-terrace";
import {
  realizeSpanningDeck,
  realizeSupportedPavement,
} from "@scenurgy/settlement-pack/specialists/access/geometry";
import type {
  AccessPassage,
  AccessSurvey,
} from "@scenurgy/settlement-pack/specialists/access/geometry";
import { readFaces, respectsPatchHeight } from "@scenurgy/generation/routes/mesh";

const frame = parseDurableId("other:ground", ""),
  tilePin = "a".repeat(64),
  base: AccessPassage = {
    frame,
    startXmm: 2000,
    endXmm: 30000,
    centerZmm: 32000,
    minWidthMm: 3000,
  };

/** @param heightMm - Trusted source only used to generate the actual terrain, not available to the
 * proof. @param cell - Explicitly signed tile address. @returns Fresh indexed single-cell land. */
const terrain = (heightMm: (x: number, z: number) => number, cell = { x: 0, z: 0 }) =>
  new TerrainTileBuilder({ frame, digest: tilePin, bandCount: 1, heightMm }).build(cell, 16);
/** @param tile - Known single-cell terrain. @returns An explicit *complete* empty water inventory;
 * omission of that assertion is tested separately and cannot establish absence of water. */
const drySurvey = (tile: TerrainTile): AccessSurvey => ({ tile, waterComplete: true, waters: [] });

/** @param req - Which interval to try; the exact same requirements reach both algorithms.
 * @param tile - Actual terrain/sampler pin. @returns A result from each interchangeable specialist. */
function tryBoth(req: AccessPassage, tile: TerrainTile) {
  const s = drySurvey(tile);
  return [realizeSupportedPavement(req, s), realizeSpanningDeck(req, s)] as const;
}

/** @param waterMm - Analytic height. The independent oracle for the pinned assembly's lowest
 * suspended piece is 8000 + 125 - 750 = 7375 mm. There are no water vertices inside the span:
 * a correct tangent test must intersect triangle interiors rather than inspect four corners.
 * @returns A conforming channel with actual source, water and shore triangles and a full survey. */
function levelWater(waterMm: number): AccessSurvey {
  const tile = terrain((x) => {
    const d = Math.abs(x - 16);
    const h =
      d <= 4 ? waterMm - (4 - d) * 375 : d <= 8 ? waterMm + ((d - 4) * (8000 - waterMm)) / 4 : 8000;
    return 125 * Math.round(h / 125);
  });
  if (!(tile.geometry.indices instanceof Uint16Array))
    throw Error("Unsupported fixture index edition");
  const bank: LakeBank = {
    frame,
    cell: tile.cell,
    samplerDigest: tile.samplerDigest,
    positions: tile.geometry.positions,
    indices: tile.geometry.indices,
  };
  const request: RiverReachRequest = {
    profile: {
      frame,
      sourceDigest: tile.samplerDigest,
      complete: true,
      sourceMm: waterMm,
      outletMm: waterMm,
      minGradePermille: 0,
      maxGradePermille: 0,
      stations: [8, 56].map((z) => ({
        xMm: 16000,
        zMm: z * 1000,
        window: { minMm: waterMm, maxMm: waterMm },
      })),
    },
    halfWidthMm: 4000,
    bankMarginMm: 4000,
    minCenterDepthMm: 1000,
  };
  const reach = buildRiverReach(bank, request);
  if (reach.kind !== "Witness")
    throw Error("Fixture must contain independently measurable water: " + JSON.stringify(reach));
  return {
    tile,
    waterComplete: true,
    waters: [{ mesh: reach.mesh, request, wet: reach.footprint }],
  };
}

describe("frame-bound placement of static passage materializers", () => {
  it("admits different materializations on the same complete real terrace without a scene or wet/dry selector", async () => {
    const ground = await buildRiverSiteGround(parseWorldSeed(41017));
    const reach = surveyTerracedReach(ground, 1000, true);
    if (reach.kind !== "Witness") throw Error("Missing genuine reach");
    const survey: AccessSurvey = { tile: ground.tile, waterComplete: true, waters: [reach] };
    const route = { ...base, frame: ground.tile.frame },
      dry = { ...route, startXmm: 28000, endXmm: 56000 };
    const pavement = realizeSupportedPavement(dry, survey),
      deck = realizeSpanningDeck(route, survey);
    if (pavement.kind !== "Verified" || deck.kind !== "Verified")
      throw Error(
        JSON.stringify([
          pavement.kind === "Verified" ? "ok" : pavement,
          deck.kind === "Verified" ? "ok" : deck,
        ]),
      );
    const dryBase = { minXmm: 28000, maxXmm: 56000, minZmm: 30500, maxZmm: 33500 };
    expect(pavement.proof).toMatchObject({
      lengthMm: 28000,
      clearWidthMm: 3000,
      groundMm: 9500,
      floorMm: 9625,
      footprint: dryBase,
      bearings: [dryBase],
      groundPin: ground.tile.samplerDigest,
    });
    expect(deck.proof).toMatchObject({
      lengthMm: 28000,
      clearWidthMm: 3000,
      groundMm: 9500,
      floorMm: 9625,
      waterFootprints: [{ minXmm: 12000, maxXmm: 20000, minZmm: 8000, maxZmm: 56000 }],
      bearings: [
        { minXmm: 2000, maxXmm: 4000, minZmm: 30250, maxZmm: 33750 },
        { minXmm: 28000, maxXmm: 30000, minZmm: 30250, maxZmm: 33750 },
      ],
    });
    expect(realizeSupportedPavement(route, survey)).toEqual({
      kind: "Rejected",
      reason: "WetSupport",
    });

    // Destroy only the collision triangles or material binding on a genuine output. Geometric
    // identity, frame, roles, and still-visible surfaces cannot preserve evidence for that object.
    const at = { frame: route.frame, footprint: dryBase, groundMm: 9500, thicknessMm: 125 };
    expect(verifyLevelPavement(at, pavement.mesh)).toBe(true);
    pavement.mesh.collision.indices[1] = Number(pavement.mesh.collision.indices[0]);
    expect(verifyLevelPavement(at, pavement.mesh)).toBe(false);
    const changed = {
      ...deck.mesh,
      geometry: {
        ...deck.mesh.geometry,
        surfaces: deck.mesh.geometry.surfaces.map((s) => ({ ...s, slot: "stone" })),
      },
    };
    expect(
      verifyCrossingDeck(
        { frame: route.frame, westMm: 2000, centerZmm: 32000, floorMm: 9625 },
        changed,
      ),
    ).toEqual({ kind: "Rejected", reason: "RenderDeck" });
  });

  it("spans a dry depression in a different signed cell without installing any water feature", () => {
    // Land samples are in FRAME metres. Even though the raw triangle X/Z bytes are tile-local,
    // the returned world-space footprint must remain on the negative-X, positive-Z cell.
    const tile = terrain((x) => (x <= -60 || x >= -36 ? 8000 : 5500), { x: -1, z: 1 });
    const route = { ...base, startXmm: -62000, endXmm: -34000, centerZmm: 96000 };
    const [paving, bridge] = tryBoth(route, tile);
    expect(paving).toEqual({ kind: "Rejected", reason: "LevelSupport" });
    expect(bridge).toMatchObject({
      kind: "Verified",
      proof: {
        frame,
        cell: { x: -1, z: 1 },
        floorMm: 8125,
        footprint: { minXmm: -62000, maxXmm: -34000, minZmm: 94250, maxZmm: 97750 },
        waterFootprints: [],
      },
    });
    expect(
      tryBoth({ ...base, frame: parseDurableId("elsewhere:ground", "") }, tile).every(
        (result) => result.kind === "Unknown",
      ),
    ).toBe(true);
  });

  it("distinguishes unsupported width, full-structure extent and an incomplete reservation survey", () => {
    const tile = terrain(() => 8000),
      survey = drySurvey(tile);
    // The walkable strip would fit this grant; both outer shoulders fall outside it. Never clip
    // the rails or allocate the larger structure under a reservation only wide enough for people.
    const req = {
      ...base,
      envelope: { minXmm: 2000, maxXmm: 30000, minZmm: 30500, maxZmm: 33500 },
    };
    expect(realizeSupportedPavement(req, survey).kind).toBe("Verified");
    // A joint at 8.125 m also has embedded and raised parts. Checking only its riding surface
    // would wrongly permit this deck through a ceiling one millimetre below the rail tops.
    const volume = {
      minXmm: 2000,
      maxXmm: 30000,
      minZmm: 30250,
      maxZmm: 33750,
      minYmm: 6875,
      maxYmm: 9250,
    };
    expect(realizeSpanningDeck({ ...base, envelope: volume }, survey)).toMatchObject({
      kind: "Verified",
      proof: { minYmm: 6875, maxYmm: 9250 },
    });
    expect(realizeSpanningDeck({ ...base, envelope: { ...volume, maxYmm: 9249 } }, survey)).toEqual(
      { kind: "Rejected", reason: "ConstructionEnvelope" },
    );
    expect(realizeSpanningDeck(req, survey)).toEqual({
      kind: "Rejected",
      reason: "ConstructionEnvelope",
    });
    expect(realizeSpanningDeck({ ...base, minWidthMm: 3001 }, survey)).toEqual({
      kind: "Rejected",
      reason: "ProviderDomain",
    });
    expect(realizeSupportedPavement({ ...base, minWidthMm: 3001 }, survey)).toMatchObject({
      kind: "Verified",
      proof: { clearWidthMm: 3250 },
    });
    expect(realizeSupportedPavement(base, { ...survey, waterComplete: false })).toEqual({
      kind: "Unknown",
      reason: "WaterInventory",
    });
    expect(realizeSpanningDeck({ ...base, startXmm: 50000, endXmm: 78000 }, survey)).toEqual({
      kind: "Unknown",
      reason: "GroundCoverage",
    });
  });

  it("rejects water tangency even with no water vertex within the structure; 125 mm of separation passes", () => {
    const touching = levelWater(7375),
      clear = levelWater(7250);
    expect(realizeSpanningDeck(base, clear).kind).toBe("Verified");
    expect(realizeSpanningDeck(base, touching)).toEqual({
      kind: "Rejected",
      reason: "WaterClearance",
    });
    const entry = clear.waters[0];
    if (!entry) throw Error("No forged-water control");
    // Put the submitted exclusion far away while retaining every real water byte and source pin.
    // A rectangle-only implementation would incorrectly accept an apparently dry road here.
    expect(
      realizeSupportedPavement(base, {
        ...clear,
        waters: [{ ...entry, wet: { ...entry.wet, minXmm: 48000, maxXmm: 56000 } }],
      }),
    ).toEqual({ kind: "Unknown", reason: "WaterEvidence" });
    const mesh = { ...entry.mesh, indices: entry.mesh.indices.slice() };
    mesh.indices[1] = Number(mesh.indices[0]);
    expect(realizeSpanningDeck(base, { ...clear, waters: [{ ...entry, mesh }] })).toEqual({
      kind: "Unknown",
      reason: "WaterEvidence",
    });
    expect(
      realizeSupportedPavement(base, { ...clear, waters: Array.from({ length: 9 }, () => entry) }),
    ).toEqual({ kind: "BudgetExceeded", reason: "WaterInventory" });
  });

  it("does not bridge unknown terrain or certify two bearings at different heights", () => {
    const tile = terrain(() => 8000),
      s = drySurvey(tile),
      g = tile.geometry;
    // Excise a triangle, not its vertices. The nominal region, source digest, vertex heights
    // and total triangle count survive; centreline/area-only validation misses this defect.
    const indices = g.indices.slice();
    let replaced = false;
    for (let i = 0; i < indices.length - 3; i += 3) {
      const vertices = Array.from(
        indices.subarray(i, i + 3),
        (v) => [Number(g.positions[3 * v]), Number(g.positions[3 * v + 2])] as const,
      );
      if (vertices.every(([x, z]) => x >= 12 && x <= 16 && z >= 32 && z <= 36)) {
        indices.set(indices.subarray(i + 3, i + 6), i);
        replaced = true;
        break;
      }
    }
    if (!replaced) throw Error("No test triangle was damaged");
    const broken = { ...s, tile: { ...tile, geometry: { ...g, indices } } };
    expect(realizeSpanningDeck(base, broken)).toEqual({
      kind: "Unknown",
      reason: "GroundCoverage",
    });
    expect(realizeSupportedPavement(base, broken)).toEqual({
      kind: "Unknown",
      reason: "GroundCoverage",
    });
    const split = terrain((x) => (x < 16 ? 8000 : 8500));
    expect(realizeSpanningDeck(base, drySurvey(split))).toEqual({
      kind: "Rejected",
      reason: "LevelSupport",
    });
    // Both abutments remain completely dry and level, but a real hill pierces the span in between.
    const hill = terrain((x) => (x === 16 ? 9500 : 8000));
    expect(realizeSpanningDeck(base, drySurvey(hill))).toEqual({
      kind: "Rejected",
      reason: "GroundEncroachment",
    });
  });

  it("distinguishes strict tangency on a clipped sloping edge from a high vertex outside the footprint", () => {
    const mesh = {
      positions: Float32Array.of(0, 0, 0, 0, 0, 4, 4, 4, 0),
      indices: Uint16Array.of(0, 1, 2),
    };
    const faces = readFaces(mesh, [0, 0, 0]);
    if (typeof faces === "string" || !faces[0]) throw Error("Invalid analytic triangle");
    // On this affine face Y equals X everywhere. The tested rectangle ends at X=2m, while
    // the highest source vertex is at X=4m and proves nothing about the requested patch.
    const p = { x0: 2000, x1: 4000, z0: 500, z1: 2000 };
    expect(respectsPatchHeight(faces[0], p, 4000, "atMost")).toBe(true);
    expect(respectsPatchHeight(faces[0], p, 4000, "below")).toBe(false);
    expect(respectsPatchHeight(faces[0], p, 4001, "below")).toBe(true);
  });

  it("does not turn exporter or cancellation state into a World witness", () => {
    const survey = drySurvey(terrain(() => 8000));
    expect(
      realizeSupportedPavement(base, survey, undefined, () => {
        throw Error("Offline exporter");
      }).kind,
    ).toBe("Verified");
    const controller = new AbortController();
    controller.abort(new Error("Stopped by caller"));
    expect(() => realizeSpanningDeck(base, survey, controller.signal)).toThrow("Stopped by caller");
  });
});
