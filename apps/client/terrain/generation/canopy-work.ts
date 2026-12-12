import { validateBuiltAsset } from "@scenurgy/asset-sdk";
import type { PreparedAsset } from "@scenurgy/asset-sdk";
import { bindCanopy, canopyGeometry, prepareCanopy } from "@scenurgy/nature-pack/landscape";
import type { TreeDetail } from "@scenurgy/nature-pack/landscape";
import type { Telemetry } from "@scenurgy/telemetry";
import { prepareFlightLandscape } from "./landscape-work";
import { isCanopyWork } from "./canopy-wire";
import type { CanopyWork } from "./canopy-wire";
const levels = [0, 1, 2] as const;
const record = (v: unknown): v is Readonly<Record<string, unknown>> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** @param finest - Signed range's actual quality budget.
 * @returns Upper bound for a single battery of transferred buffers.
 * No repeated per-cell geometry or prepared semantic table travels here. */
export const stockBudget = (finest: TreeDetail) =>
  finest === 2 ? 8192 : finest === 1 ? 24576 : 106496;

/** @param input - Validated single-species request. @param telemetry - Worker telemetry.
 * @param signal - Owning flight's cancellation fence.
 * @returns Only the requested real levels and their transfer list.
 * The worker cannot bind an earlier landscape recipe or a foreign World. */
export async function runCanopyWork(input: CanopyWork, telemetry: Telemetry, signal: AbortSignal) {
  const parent = telemetry.extract(input.trace);
  const span = telemetry.start(
    "terrain.flight.stock",
    { "scenurgy.tree.finest": input.finest },
    parent,
  );
  let ok = false;
  try {
    signal.throwIfAborted();
    if (!isCanopyWork(input)) throw Error("Invalid canopy request");
    const context = await prepareFlightLandscape(input);
    if (context.canopyRecipe !== input.recipe) throw Error("Retired stock range");
    const recipe = await prepareCanopy(input.species, input.catalog);
    if (recipe.digest !== input.stock) throw Error("Retired tree stock");
    const transfer: ArrayBuffer[] = [];
    const batches = levels.slice(input.finest).map((level) => {
      signal.throwIfAborted();
      const g = canopyGeometry(input.species, level);
      validateBuiltAsset(recipe, { schemaVersion: 1, recipe: recipe.digest, level, geometry: [g] });
      if (!g.colors) throw Error("Unshaded tree stock");
      const packet = [g.positions, g.normals, g.colors, g.indices];
      for (const a of packet) {
        if (!(a.buffer instanceof ArrayBuffer) || a.buffer.byteLength !== a.byteLength)
          throw Error("Padded tree geometry");
        transfer.push(a.buffer);
      }
      return packet;
    });
    const bytes = transfer.reduce((n, b) => n + b.byteLength, 0);
    if (bytes > stockBudget(input.finest)) throw Error("Tree stock transfer limit");
    span.setAttribute("scenurgy.tree.bytes", bytes);
    telemetry.log("debug", "terrain.flight.stock-ready", span);
    ok = true;
    return {
      output: {
        kind: "terrain.canopy-result",
        version: 1,
        recipe: input.recipe,
        stock: recipe.digest,
        species: input.species,
        finest: input.finest,
        batches,
      },
      transfer,
    };
  } finally {
    telemetry.finish(span, signal.aborted ? "cancelled" : ok ? "ok" : "error");
  }
}

/** @param value - Worker result. @param job - Exact captured demand.
 * @param recipe - Locally prepared, not a response to trust.
 * @returns SDK-checked single draws with independently reconstructed labels. */
export function decodeCanopy(value: unknown, job: CanopyWork, recipe: PreparedAsset) {
  if (
    !record(value) ||
    value.kind !== "terrain.canopy-result" ||
    value.version !== 1 ||
    value.recipe !== job.recipe ||
    value.species !== job.species ||
    value.finest !== job.finest ||
    value.stock !== job.stock ||
    recipe.digest !== job.stock ||
    recipe.catalog !== job.catalog ||
    !Array.isArray(value.batches) ||
    value.batches.length !== 3 - job.finest
  )
    throw Error("Stale canopy owner");
  const packets = value.batches as readonly unknown[];
  let bytes = 0;
  const buffers = new Set<ArrayBufferLike>();
  const parts = new Map(recipe.construction.slots.map((slot) => [slot.id, slot]));
  const batches = levels.slice(job.finest).map((level) => {
    const g = bindCanopy(job.species, level, packets[level - job.finest]);
    const report = validateBuiltAsset(recipe, {
      schemaVersion: 1,
      recipe: recipe.digest,
      level,
      geometry: [g],
    });
    if (!g.colors) throw Error("Missing tree colour");
    for (const b of [g.positions, g.normals, g.colors, g.indices]) {
      if (buffers.has(b.buffer)) throw Error("Shared LOD transfer");
      buffers.add(b.buffer);
    }
    bytes += report.bytes;
    return { level, g, triangles: report.triangles };
  });
  if (bytes > stockBudget(job.finest)) throw Error("Canopy tier budget");
  return { species: job.species, finest: job.finest, batches, parts, bytes };
}
export type CanopyStock = ReturnType<typeof decodeCanopy>;
