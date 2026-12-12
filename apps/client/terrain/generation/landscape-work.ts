import { woodlandVersion, woodlandShapes } from "@scenurgy/nature-pack/trees";
import { canonicalHash, parseWorldSeed } from "@scenurgy/contracts";
import type { SurfaceCell } from "@scenurgy/contracts";
import type { Telemetry } from "@scenurgy/telemetry";
import { TerrainTileBuilder, terrainMeshVersion, vegetationVersion } from "@scenurgy/nature-pack";
import type { VegetationTileBinding } from "@scenurgy/nature-pack";
import {
  terrainDomain,
  terrainRecipe,
  terrainSampler,
} from "@scenurgy/nature-pack/elevation/terrain-design";
import {
  LandscapeSampler,
  canopyVersion,
  coverLedger,
  coverSurveyVersion,
  coverVersion,
  caveVersion,
  inMouth,
  landscapeLayers,
  prepareLandscapeVegetation,
} from "@scenurgy/nature-pack/landscape";
import { prepareTerrainCave } from "./landscape-cave";
import { encodeGrowth } from "./canopy-climate";
import { prepareUplandEcology } from "./terrain-ecology";
import { composeTerrainWater } from "../physics/terrain-water-profile";
import type { LandscapeWork } from "./landscape-wire";
import { flightCellBytes } from "./flight-window";

type Parent = Pick<LandscapeWork, "seed" | "catalog" | "pin">;

/** @param binding - Independently prepared forest, including host-only admission details.
 * @returns Exactly the installed v2 hash fields. Validating the existing feature scope
 * on delivery changes neither distribution nor any v2/v3/v4 bookmark identity. */
function flightForestPin({ frame, owner, recipeDigest, groundDigest }: VegetationTileBinding) {
  return { frame, owner, recipeDigest, groundDigest };
}

/** @param source - Checked World seed, catalog and immutable core pin.
 * @returns Versioned, deterministic visual continuation. It grants no new static facts,
 * collision, or implied changes to the area for which minimum relief was actually proved. */
async function prepare({ seed, catalog, pin }: Parent) {
  const core = await terrainSampler(parseWorldSeed(seed), catalog, pin);
  const domain = terrainDomain();
  const landscape = await LandscapeSampler.prepare(terrainRecipe(seed), domain);
  const [trees, legacy] = await Promise.all([
    prepareLandscapeVegetation(landscape),
    prepareUplandEcology({ seed, catalog, pin }),
  ]);
  // Include both distributions and ground masks. The chosen representative is a stable
  // input-domain address, never the observer's current position or a selected tree.
  const recipe = await canonicalHash([
    "client:flight-range/v2",
    caveVersion,
    catalog,
    pin,
    landscape.digest,
    terrainMeshVersion,
    vegetationVersion,
    flightForestPin(trees.expected(domain.min)),
    legacy ? flightForestPin(legacy.expected(domain.min)) : null,
    16,
  ]);
  const canopyRecipe = await canonicalHash(["client:flight-range/v3", recipe, canopyVersion]);
  // Display and terrain pins stay distinct. A v5 tree stock changes neither
  // landscape samples nor the signed clearances in v2-v4.
  const coverRecipe = await canonicalHash([
    "client:flight-range/v4",
    canopyRecipe,
    coverVersion,
    coverSurveyVersion,
  ]);
  const woodlandRecipe = await canonicalHash([
    "client:flight-range/v5",
    canopyRecipe,
    woodlandVersion,
    woodlandShapes,
  ]);
  const woodlandCoverRecipe = await canonicalHash([
    "client:flight-ground/v5",
    woodlandRecipe,
    coverRecipe,
  ]);
  const retained = ({ x, z }: SurfaceCell) =>
    x >= domain.min.x &&
    x < domain.maxExclusive.x &&
    z >= domain.min.z &&
    z < domain.maxExclusive.z;
  return {
    recipe,
    // Keep the exact v2 digest and projection available to recovered cameras.
    canopyRecipe,
    coverRecipe,
    woodlandRecipe,
    woodlandCoverRecipe,
    landscape,
    core,
    retained,
    forest: (cell: SurfaceCell) => (retained(cell) ? legacy : trees),
  };
}

let cached: { source: Parent; ready: ReturnType<typeof prepare> } | undefined;
/** @param source - Immutable recipe inputs only. @returns One preparation per source per realm;
 * no worker job, event prefix, per-cell result or rendered buffer enters this one-entry cache. */
export function prepareFlightLandscape(source: Parent) {
  const { seed, catalog, pin } = source;
  if (
    cached?.source.seed === seed &&
    cached.source.catalog === catalog &&
    cached.source.pin === pin
  )
    return cached.ready;
  const key = { seed, catalog, pin };
  const ready = prepare(key);
  cached = { source: key, ready };
  void ready.catch(() => {
    if (cached?.ready === ready) cached = undefined;
  });
  return ready;
}
export type FlightLandscape = Awaited<ReturnType<typeof prepare>>;

/** @param input - Validated single-cell request. @param telemetry - Common worker facade.
 * @param signal - Retirement fence. @returns Tile-relative arrays and the only transfer list. */
export async function runLandscapeWork(
  input: LandscapeWork,
  telemetry: Telemetry,
  signal: AbortSignal,
) {
  const parent = telemetry.extract(input.trace);
  const span = telemetry.start(
    "terrain.flight.tile",
    { "scenurgy.tile.x": input.cell.x, "scenurgy.tile.z": input.cell.z },
    parent,
  );
  let ok = false;
  try {
    signal.throwIfAborted();
    const context = await prepareFlightLandscape(input);
    const understorey = context.coverRecipe === input.recipe;
    const stock = understorey || context.canopyRecipe === input.recipe;
    if (!stock && context.recipe !== input.recipe) throw Error("Landscape recipe was superseded");
    signal.throwIfAborted();
    const observe = (name: string) => telemetry.observe(name, parent);
    const { landscape, core, retained } = context;
    const cell = { x: input.cell.x, z: input.cell.z };
    if (input.soilVersion !== undefined && (!understorey || retained(cell)))
      throw Error("Invalid landscape soil request");
    const limits = { maxOutputBytes: 64 * 1024, maxBandEvaluations: 60000, observe };
    const tile = new TerrainTileBuilder(landscape).build(cell, 16, limits);
    const { positions, normals, indices } = tile.geometry;
    const layers = landscapeLayers(landscape, tile, observe, input.soilVersion === 1);
    let water: Pick<typeof tile.geometry, "positions" | "normals" | "indices"> | undefined =
      layers.water;
    if (retained(cell)) {
      // The protected core is entitled to its own pond, not a second catchment mask.
      // Independently rebuild its pinned bank at the same resolution. Refuse any change
      // to the original surface, including the normals contributed by its outer halo.
      const old = new TerrainTileBuilder(core).build(cell, 16, limits);
      if (
        water ||
        !(old.geometry.indices instanceof Uint16Array) ||
        !positions.every((n, i) => n === old.geometry.positions[i]) ||
        !normals.every((n, i) => n === old.geometry.normals[i])
      )
        throw Error("Landscape changed the preserved terrain");
      const lake = composeTerrainWater(
        core,
        {
          cell,
          frame: old.frame,
          samplerDigest: old.samplerDigest,
          positions: old.geometry.positions,
          indices: old.geometry.indices,
        },
        observe,
      );
      if (lake.kind === "WaterMesh")
        water = { positions: lake.positions, normals: lake.normals, indices: lake.indices };
    }
    const candidates = context.forest(cell)?.build(cell, { observe }, tile) ?? null;
    const { cave, forest, buffers } = prepareTerrainCave(landscape, tile, candidates, {
      bankColors: layers.colors,
      observe,
      signal,
    });
    // Preserve the existing lip: its wall shares the surface swatch but
    // does not receive outdoor microrelief. No new seam down the throat.
    const soil = layers.soil;
    if (soil && cave) {
      for (let i = 0; i < positions.length; i += 3) {
        if (inMouth(cave.site, Number(positions[i]), Number(positions[i + 2])))
          soil[(i / 3) * 4 + 3] = 0;
      }
    }
    signal.throwIfAborted();
    const growth = stock && !retained(cell) && forest ? encodeGrowth(landscape, forest) : undefined;
    if (understorey && !retained(cell) && !forest) throw Error("Missing signed forest");
    const cover =
      understorey && !retained(cell) && forest
        ? coverLedger(
            landscape,
            {
              cell,
              positions,
              indices,
              forest,
              ...(cave && { cave }),
              ...(water && { water }),
            },
            observe,
          )
        : undefined;
    signal.throwIfAborted();
    const transfer = [
      positions,
      normals,
      indices,
      layers.colors,
      ...(soil ? [soil] : []),
      ...(growth ? [growth] : []),
      ...(cover ? [cover] : []),
      ...buffers,
      ...(water ? [water.positions, water.normals, water.indices] : []),
    ].map((a) => {
      if (!(a.buffer instanceof ArrayBuffer) || a.byteLength !== a.buffer.byteLength)
        throw Error("Unexpected landscape backing store");
      return a.buffer;
    });
    const transferred = transfer.reduce((s, b) => s + b.byteLength, 0);
    span.setAttribute("scenurgy.tile.bytes", transferred);
    if (soil) {
      span.setAttribute("scenurgy.soil.bytes", soil.byteLength);
      if (transferred > flightCellBytes) throw Error("Soil exceeds tile reservation");
    }
    telemetry.log("debug", "terrain.flight.tile-ready", span);
    ok = true;
    return {
      output: {
        kind: "terrain.landscape-result",
        version: 1,
        cell,
        recipe: input.recipe,
        pin: input.pin,
        catalog: input.catalog,
        positions,
        normals,
        indices,
        colors: layers.colors,
        ...(soil && { soil, soilVersion: 1 as const }),
        water,
        cave,
        forest,
        ...(growth && { growth }),
        ...(cover && { cover }),
      },
      transfer,
    };
  } finally {
    telemetry.finish(span, signal.aborted ? "cancelled" : ok ? "ok" : "error");
  }
}
