import type { PreparedAsset } from "@scenurgy/asset-sdk";
import { validateBuiltAsset } from "@scenurgy/asset-sdk";
import type { Telemetry } from "@scenurgy/telemetry";
import type { TreeDetail } from "@scenurgy/nature-pack/landscape";
import {
  bindWoodland,
  buildTree,
  prepareWoodland,
  treeAtlas,
  woodlandLevels,
  woodlandVersion,
} from "@scenurgy/nature-pack/trees";
import { prepareFlightLandscape } from "./landscape-work";
import type { CanopyWork } from "./stock-wire";

/** @param finest - Existing flight ring. @returns Reservation including a
 * 256² atlas shared across all tiers. Even the full battery stays below
 * one 512 KiB landscape credit; no new queue or relaxed World budget. */
export const woodlandBudget = (finest: TreeDetail) => ([448, 304, 272] as const)[finest] * 1024;

/** @param input - Validated canopy demand. @param telemetry - Worker tracer.
 * @param signal - Cancellation fence. @returns Only the requested levels
 * plus one common atlas. Construction metadata never crosses this transport. */
export async function runWoodlandWork(
  input: CanopyWork,
  telemetry: Telemetry,
  signal: AbortSignal,
) {
  const span = telemetry.start(
    "terrain.flight.woodland",
    { "scenurgy.tree.finest": input.finest },
    telemetry.extract(input.trace),
  );
  let ok = false;
  try {
    signal.throwIfAborted();
    const owner = await prepareFlightLandscape(input);
    if (input.profile !== woodlandVersion || input.recipe !== owner.woodlandRecipe)
      throw Error("Retired woodland edition");
    const recipe = await prepareWoodland(input.species, input.catalog);
    if (recipe.digest !== input.stock) throw Error("Retired woodland stock");
    const transfer: ArrayBuffer[] = [];
    const batches = woodlandLevels.slice(input.finest).map((level) => {
      signal.throwIfAborted();
      const { g } = buildTree(recipe, level);
      if (!g.colors || g.mapping.kind !== "uv0" || !(g.indices instanceof Uint16Array))
        throw Error("Invalid woodland batch");
      const packet = [g.positions, g.normals, g.colors, g.indices, g.mapping.uv];
      for (const v of packet) {
        if (
          !(v.buffer instanceof ArrayBuffer) ||
          v.buffer.byteLength !== v.byteLength ||
          transfer.includes(v.buffer)
        )
          throw Error("Invalid tree storage");
        transfer.push(v.buffer);
      }
      return packet;
    });
    signal.throwIfAborted();
    const atlas = treeAtlas(recipe.shape, 256).pixels;
    if (!(atlas.buffer instanceof ArrayBuffer)) throw Error("Unowned tree texture");
    transfer.push(atlas.buffer);
    const bytes = transfer.reduce((n, b) => n + b.byteLength, 0);
    if (bytes > woodlandBudget(input.finest)) throw Error("Excess woodland transfer");
    span.setAttribute("scenurgy.tree.bytes", bytes);
    telemetry.log("debug", "terrain.flight.woodland-ready", span);
    ok = true;
    return {
      output: {
        kind: "terrain.canopy-result",
        profile: woodlandVersion,
        version: 1,
        recipe: input.recipe,
        stock: input.stock,
        species: input.species,
        finest: input.finest,
        batches,
        atlas,
      },
      transfer,
    };
  } finally {
    telemetry.finish(span, signal.aborted ? "cancelled" : ok ? "ok" : "error");
  }
}

const record = (v: unknown): v is Readonly<Record<string, unknown>> =>
  !!v && typeof v === "object" && !Array.isArray(v);

/** @param value - Worker output. @param job - Captured demand.
 * @param recipe - Host-local approved stock. @returns A family with disjoint
 * typed arrays, checked coverage and independently reconstructed bindings. */
export function decodeWoodland(value: unknown, job: CanopyWork, recipe: PreparedAsset) {
  if (
    !record(value) ||
    value.kind !== "terrain.canopy-result" ||
    value.version !== 1 ||
    value.profile !== woodlandVersion ||
    job.profile !== woodlandVersion ||
    value.recipe !== job.recipe ||
    recipe.provider !== "nature:branchingTree" ||
    value.stock !== job.stock ||
    recipe.digest !== job.stock ||
    job.catalog !== recipe.catalog ||
    job.species !== value.species ||
    value.finest !== job.finest ||
    !Array.isArray(value.batches) ||
    value.batches.length !== 3 - job.finest
  )
    throw Error("Stale woodland result");
  const pixels = value.atlas;
  if (
    !(pixels instanceof Uint8Array) ||
    !(pixels.buffer instanceof ArrayBuffer) ||
    pixels.byteLength !== 256 * 256 * 4 ||
    pixels.buffer.byteLength !== pixels.byteLength
  )
    throw Error("Invalid woodland chart");
  // No blend layer may be smuggled in as cutout bark. Every leaf quadrant
  // must contain both real openings and opaque samples.
  const solids = [0, 0, 0, 0];
  for (let j = 0; j < 256; j++)
    for (let i = 0; i < 256; i++) {
      const a = pixels[(j * 256 + i) * 4 + 3];
      if (a !== 0 && a !== 255) throw Error("Invalid binary foliage");
      const q = (j >> 7) * 2 + (i >> 7);
      if (a) solids[q] = Number(solids[q]) + 1;
    }
  if (solids[0] !== 16384 || solids.slice(1).some((n) => !n || n === 16384))
    throw Error("Invalid atlas coverage");
  const buffers = new Set<ArrayBufferLike>([pixels.buffer]);
  const packets = value.batches as readonly unknown[];
  let bytes = pixels.byteLength;
  const batches = woodlandLevels.slice(job.finest).map((tier, i) => {
    const level = (job.finest + i) as TreeDetail;
    const g = bindWoodland(job.species, level, recipe, packets[i]);
    if (!g.colors || g.mapping.kind !== "uv0") throw Error("Missing tree colours");
    for (const b of [g.positions, g.normals, g.colors, g.indices, g.mapping.uv]) {
      if (buffers.has(b.buffer)) throw Error("Shared woodland backing store");
      buffers.add(b.buffer);
    }
    const report = validateBuiltAsset(recipe, {
      schemaVersion: 1,
      recipe: recipe.digest,
      geometry: [g],
      level: tier,
    });
    bytes += report.bytes;
    return { level, g, triangles: report.triangles };
  });
  if (bytes > woodlandBudget(job.finest)) throw Error("Woodland transfer above reserve");
  const parts = new Map(recipe.construction.slots.map((slot) => [slot.id, slot]));
  return {
    species: job.species,
    finest: job.finest,
    batches,
    parts,
    bytes,
    atlas: { side: 256, pixels },
  };
}
