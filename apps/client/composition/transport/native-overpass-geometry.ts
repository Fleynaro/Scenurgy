import { canonicalHash, parseDurableId, type DurableId, type Vec3 } from "@scenurgy/contracts";
import { covers } from "@scenurgy/generation/routes/coverage";
import { obstructs, type HorizontalPatch } from "@scenurgy/generation/routes/mesh";
import {
  inspectGradeSeparatedStrips,
  type IndexedCrossingTier,
} from "@scenurgy/generation/routes/overpass";
import { sitePathLiftM } from "@scenurgy/settlement-pack";
import {
  buildRoadBearing,
  measureBearingSeat,
  verifyRoadBearing,
  type BearingClearance,
  type BearingContributor,
} from "@scenurgy/settlement-pack/transport/bearing";
import { extractBearingSource } from "@scenurgy/settlement-pack/transport/bearing-source";
import {
  literalFaces,
  literalScale,
  literalTick,
} from "@scenurgy/settlement-pack/transport/literal-exact";
import { materializeNativeBridgeDeck } from "@scenurgy/settlement-pack/transport/native-road-span";
import type { AssetBinding } from "@scenurgy/world";
import { sheetHashes } from "../../rendering/site/transport/streams";
import type { IndexedRoadTraffic } from "./grade-replay";
import type { NativeOverpassDemand } from "./native-overpass-contract";

// Both retained and signed crossings are measured in one proved local
// station window. Never manufacture a SitePlan or transplant its receipt
// to measure a signed page in place of the original town.
type Source = Pick<IndexedRoadTraffic, "sheets" | "obstructions"> & {
  readonly plan: Pick<IndexedRoadTraffic["plan"], "size" | "cellSize" | "tiles">;
};
type Axis = 0 | 2;
const peers = (axis: Axis): Axis => (axis === 0 ? 2 : 0);
const streams = ["geometry", "collision"] as const;
const maxFaces = 8192;
const allY = 257 * literalScale;
const footWidthMm = 1000;

function around(x: number, z: number, along: Axis, reach: number, half: number): HorizontalPatch {
  const [dx, dz] = along === 0 ? [reach, half] : [half, reach];
  return { x0: x - dx, x1: x + dx, z0: z - dz, z1: z + dz };
}

/** @param source - Original admitted tile plan. @param r - Whole metric strip, metres.
 * @param omitPavement - Refuse even a nominal existing road within a bearing/approach.
 * @returns Whether all tiles touched by the footprint are observed and dry.
 * This does not replace the independent reads of physical pavement and soil. */
export function insideDryRoadWindow(
  source: Source["plan"],
  r: HorizontalPatch,
  omitPavement = false,
) {
  const { size, cellSize, tiles } = source;
  const col = (u: number) => u / cellSize + size / 2;
  const a = Math.floor(col(r.x0)),
    b = Math.ceil(col(r.x1));
  const c = Math.floor(col(r.z0)),
    d = Math.ceil(col(r.z1));
  if (Math.min(a, c) < 0 || Math.max(b, d) > size) return false;
  for (let z = c; z < d; z++)
    for (let x = a; x < b; x++) {
      const tile = tiles[z * size + x];
      if (!tile || tile.water || tile.bridge || tile.excluded || (omitPavement && tile.road))
        return false;
    }
  return true;
}

/**
 * A bounded overpass keeps the real original lower road in place, sharing no
 * turning port or inferred junction. Actual native Routes stock forms the
 * upper slab. Two SDK bearings separately prove exact body and support down
 * to dry original soil, never draw a simulated footing or move terrain.
 */
export async function measureNativeOverpass(
  source: Source,
  terrain: AssetBinding,
  owner: DurableId,
  demand: NativeOverpassDemand,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const { frame } = terrain;
  const { plan, sheets, obstructions } = source;
  const { size, cellSize, tiles } = plan;
  const {
    station: [i, j],
    lowerAxis,
    spanMm,
    slabMm,
    riseMm,
    lowerWidthMm,
    lowerHeadroomMm,
    lowerReachMm,
    upperWidthMm,
    upperHeadroomMm,
  } = demand;
  const lower: Axis = lowerAxis === 0 ? 0 : 2;
  const upper = peers(lower);
  const tile = (x: number, z: number) => tiles[z * size + x];
  if (i < 1 || j < 1 || i >= size - 1 || j >= size - 1) return;
  const centre = tile(i, j);
  const aligned = (dx: number, dz: number) => {
    const old = tile(i + dx, j + dz);
    return old?.road && !old.water && !old.bridge && !old.excluded && centre?.y === old.y;
  };
  if (
    !centre?.road ||
    centre.water ||
    centre.bridge ||
    centre.excluded ||
    !aligned(lower === 0 ? -1 : 0, lower === 2 ? -1 : 0) ||
    !aligned(lower === 0 ? 1 : 0, lower === 2 ? 1 : 0) ||
    tile(i + (upper === 0 ? 1 : 0), j + (upper === 2 ? 1 : 0))?.road ||
    tile(i - (upper === 0 ? 1 : 0), j - (upper === 2 ? 1 : 0))?.road
  )
    return;
  const x = (i + 0.5 - size / 2) * cellSize,
    z = (j + 0.5 - size / 2) * cellSize;
  const bed = centre.y;
  const lowerSurface = Math.fround(bed + sitePathLiftM);
  const [xMm, zMm, bedMm] = [x * 1000, z * 1000, bed * 1000];
  if (![xMm, zMm, bedMm].every((v) => Number.isSafeInteger(v) && v % 125 === 0)) return;
  const topMm = bedMm + riseMm;
  const soffitMm = topMm - slabMm;
  const along = (offsetMm: number, y: number): Vec3 =>
    upper === 0 ? [xMm + offsetMm, y, zMm] : [xMm, y, zMm + offsetMm];
  const half = spanMm / 2;
  const lowerArea = around(x, z, lower, lowerReachMm / 1000, lowerWidthMm / 2000);
  const deckArea = around(x, z, upper, half / 1000, upperWidthMm / 2000);
  if (!insideDryRoadWindow(plan, deckArea) || !insideDryRoadWindow(plan, lowerArea)) return;

  // A foreign occupancy envelope is a blocker even when no of its shell
  // triangles enter this prism. Do not treat an unmeasured void as empty.
  const conflict = (r: HorizontalPatch, bottom: number, high: number) =>
    obstructions.some(
      ({ span }) =>
        span.min[0] < r.x1 &&
        span.max[0] > r.x0 &&
        span.min[2] < r.z1 &&
        span.max[2] > r.z0 &&
        span.min[1] < high &&
        span.max[1] > bottom,
    );
  if (
    conflict(deckArea, -256, (topMm + upperHeadroomMm) / 1000) ||
    conflict(lowerArea, lowerSurface, lowerSurface + lowerHeadroomMm / 1000)
  )
    return;

  const built = await materializeNativeBridgeDeck(
    {
      fromMm: along(-half, topMm),
      toMm: along(half, topMm),
      frame,
      widthMm: upperWidthMm,
      depthMm: slabMm,
    },
    signal,
  );
  if (built.kind !== "Built") return;
  const deck = { id: owner, ...built.layer };
  const soil = { id: terrain.owner, frame, kind: "soil" as const, ...sheets.ground };
  const lxMm = Math.floor(lowerArea.x0 * 1000),
    rxMm = Math.ceil(lowerArea.x1 * 1000);
  const lzMm = Math.floor(lowerArea.z0 * 1000),
    rzMm = Math.ceil(lowerArea.z1 * 1000);
  const volumes: readonly BearingClearance[] = [
    {
      minMm: [lxMm, Math.floor(lowerSurface * 1000), lzMm],
      maxMm: [rxMm, Math.ceil(lowerSurface * 1000) + lowerHeadroomMm, rzMm],
    },
  ];
  const supports: BearingContributor[] = [];
  const foundation = [];
  const names = ["first", "last"] as const;
  for (const name of names) {
    const sign = name === "first" ? -1 : 1;
    const centre = sign * (half - 1000);
    const pad = around(
      x + (upper === 0 ? centre / 1000 : 0),
      z + (upper === 2 ? centre / 1000 : 0),
      upper,
      0.5,
      footWidthMm / 2000,
    );
    // Check exact actual historic shoulders too, not just the narrower useful
    // lane. Tile exclusion supplements this physical read, not a replacement.
    if (!insideDryRoadWindow(plan, pad, true)) return;
    const exact = {
      x0: pad.x0 * literalScale,
      x1: pad.x1 * literalScale,
      z0: pad.z0 * literalScale,
      z1: pad.z1 * literalScale,
    };
    for (const stream of streams) {
      const previous = literalFaces(sheets.path[stream], exact, maxFaces);
      if (
        typeof previous === "string" ||
        previous.faces.some((f) =>
          obstructs(f, {
            min: [exact.x0, -allY, exact.z0],
            max: [exact.x1, allY, exact.z1],
            alongAxis: upper,
            omitUpperX: false,
          }),
        )
      )
        return;
    }
    const base = {
      id: parseDurableId(owner + ":bearing-" + name, ""),
      frame,
      deckId: owner,
      foundationId: terrain.owner,
      kind: "column" as const,
      fromMm: along(centre - 500, soffitMm),
      toMm: along(centre + 500, soffitMm),
      widthMm: footWidthMm,
    };
    const land = extractBearingSource(base, soil);
    if (land.kind !== "Patch") return;
    const candidate = measureBearingSeat(base, land.foundation, signal, "allow-fine");
    if (candidate.kind !== "Measured") return;
    const bearing = buildRoadBearing(candidate.request);
    const evidence = verifyRoadBearing(candidate.request, bearing, {
      deck,
      foundation: land.foundation,
      clearances: volumes,
    });
    if (evidence.kind !== "Verified") return;
    supports.push(bearing);
    foundation.push({
      seat: candidate.request,
      bearing: evidence,
      geometry: await sheetHashes(land.foundation),
    });
  }
  const [first, last] = supports;
  if (!first || !last) return;

  const centroid = [literalTick(x), literalTick(z)] as const;
  const lowerY = literalTick(lowerSurface),
    upperY = literalTick(topMm / 1000);
  const under = literalTick(soffitMm / 1000);
  if (
    centroid[0] === undefined ||
    centroid[1] === undefined ||
    lowerY === undefined ||
    upperY === undefined ||
    under === undefined
  )
    return;
  const tickMm = (n: number) => literalTick(n / 1000);
  const prerequisites = [
    tickMm(lowerWidthMm / 2),
    tickMm(lowerHeadroomMm),
    tickMm(lowerReachMm),
    tickMm(upperWidthMm / 2),
    tickMm(upperHeadroomMm),
    tickMm(half),
  ];
  const [lwidth, lroom, lreach, uwidth, uroom, ureach] = prerequisites;
  if (
    lwidth === undefined ||
    lroom === undefined ||
    lreach === undefined ||
    uwidth === undefined ||
    uroom === undefined ||
    ureach === undefined
  )
    return;
  const union = {
    x0: Math.min(lowerArea.x0, deckArea.x0) * literalScale,
    x1: Math.max(lowerArea.x1, deckArea.x1) * literalScale,
    z0: Math.min(lowerArea.z0, deckArea.z0) * literalScale,
    z1: Math.max(lowerArea.z1, deckArea.z1) * literalScale,
  };
  const overlap = around(centroid[0], centroid[1], lower, uwidth, lwidth);
  const low: IndexedCrossingTier<string> = {
    owner: terrain.owner,
    along: lower,
    floor: lowerY,
    halfWidth: lwidth,
    headroom: lroom,
    reach: lreach,
  };
  const high: IndexedCrossingTier<string> = {
    owner,
    along: upper,
    floor: upperY,
    halfWidth: uwidth,
    headroom: uroom,
    reach: ureach,
  };
  for (const stream of streams) {
    signal.throwIfAborted();
    const pavement = literalFaces(sheets.path[stream], union, maxFaces);
    const solid = literalFaces(deck[stream], union, maxFaces);
    const earth = literalFaces(sheets.ground[stream], union, maxFaces);
    const legs = supports.map((p) => literalFaces(p[stream], union, maxFaces));
    const [a, b] = legs;
    if (
      typeof pavement === "string" ||
      typeof solid === "string" ||
      typeof earth === "string" ||
      !a ||
      !b ||
      typeof a === "string" ||
      typeof b === "string"
    )
      return;
    // Also require the actual down-facing soffit across the intersection.
    // Two level top surfaces cannot witness a thin roof or a missing slab.
    if (
      covers(solid.faces, {
        normal: 1,
        sign: -1,
        plane: under,
        u: 0,
        v: 2,
        u0: overlap.x0,
        u1: overlap.x1,
        v0: overlap.z0,
        v1: overlap.z1,
      }) !== "Covered"
    )
      return;
    const candidates = new Map<string, typeof solid.faces>([
      [terrain.owner, pavement.faces],
      [owner, solid.faces],
      [first.id, a.faces],
      [last.id, b.faces],
      ["observed-soil", earth.faces],
    ]);
    if (inspectGradeSeparatedStrips(candidates, [centroid[0], centroid[1]], low, high)) return;
  }
  const parts = { deck, "bearing.first": first, "bearing.last": last };
  const fingerprint = await canonicalHash({
    policy: "native-separated-tiers/v1",
    demand,
    lowerOwner: terrain.owner,
    lowerRecipe: terrain.recipe.digest,
    lowerTop: lowerSurface,
    upperSoffitMm: soffitMm,
    tierRelation: "independent",
    lower: await sheetHashes(sheets.path),
    native: built.native.recipe.digest,
    foundation,
    parts: await Promise.all(Object.values(parts).map(sheetHashes)),
  });
  signal.throwIfAborted();
  // The optional in-edition approach consumes the remeasured bridge's exact
  // cut, not a duplicated alignment reconstruction or a new committed field.
  return { parts, fingerprint, portal: { along, axis: upper, half, bedMm } };
}
