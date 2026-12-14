import { runWoodlandWork, decodeWoodland } from "./woodland-work";
import { validateBuiltAsset } from "@scenurgy/asset-sdk";
import type { PreparedAsset } from "@scenurgy/asset-sdk";
import {
  bindCanopy,
  canopyGeometry,
  prepareCanopy,
  bindCover,
  coverGeometry,
  prepareCover,
} from "@scenurgy/nature-pack/landscape";
import type { TreeDetail } from "@scenurgy/nature-pack/landscape";
import type { Telemetry } from "@scenurgy/telemetry";
import { prepareFlightLandscape } from "./landscape-work";
import { isCanopyWork, isCoverWork } from "./stock-wire";
import type { CanopyWork, CoverWork } from "./stock-wire";
type Demand = CanopyWork | CoverWork;
const levels = [0, 1, 2] as const;
const record = (v: unknown): v is Readonly<Record<string, unknown>> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** @param finest - Signed range's actual quality budget.
 * @returns Upper bound for a single battery of transferred tree buffers.
 * No repeated per-cell geometry or prepared semantic table travels here. */
export const stockBudget = (finest: TreeDetail) =>
  finest === 2 ? 8192 : finest === 1 ? 24576 : 106496;

/** @param finest - Host's actual quality request. @returns Per-family cap.
 * One full package fits the sum of the real 16, 6 and 1 KiB budgets. */
export const coverBudget = (finest: TreeDetail) =>
  finest === 2 ? 1024 : finest === 1 ? 7168 : 23552;

const budget = (job: Demand) =>
  job.kind === "terrain.canopy" ? stockBudget(job.finest) : coverBudget(job.finest);

/** @param input - Validated request. @param telemetry - Worker telemetry.
 * @param signal - Owning flight's cancellation fence.
 * @returns Only the requested real levels and their transfer list.
 * The v4 environment embeds the earlier tree pin. Its tree jobs continue
 * to use that exact v3 authority, not a newly relaxed range predicate. */
async function cook(input: Demand, telemetry: Telemetry, signal: AbortSignal) {
  const tree = input.kind === "terrain.canopy";
  const parent = telemetry.extract(input.trace);
  const span = telemetry.start(
    tree ? "terrain.flight.stock" : "terrain.flight.ground-stock",
    tree ? { "scenurgy.tree.finest": input.finest } : { "scenurgy.cover.finest": input.finest },
    parent,
  );
  let ok = false;
  try {
    signal.throwIfAborted();
    const context = await prepareFlightLandscape(input);
    if ((tree ? context.canopyRecipe : context.coverRecipe) !== input.recipe)
      throw Error("Retired stock range");
    signal.throwIfAborted();
    const recipe = tree
      ? await prepareCanopy(input.species, input.catalog)
      : await prepareCover(input.form, input.catalog);
    if (recipe.digest !== input.stock) throw Error("Retired stock");
    const transfer: ArrayBuffer[] = [];
    const batches = levels.slice(input.finest).map((level) => {
      signal.throwIfAborted();
      const g = tree ? canopyGeometry(input.species, level) : coverGeometry(input.form, level);
      validateBuiltAsset(recipe, { schemaVersion: 1, recipe: recipe.digest, level, geometry: [g] });
      if (!g.colors) throw Error("Unshaded flight stock");
      const packet = [g.positions, g.normals, g.colors, g.indices];
      for (const a of packet) {
        if (
          !(a.buffer instanceof ArrayBuffer) ||
          a.buffer.byteLength !== a.byteLength ||
          transfer.includes(a.buffer)
        )
          throw Error("Shared or padded flight geometry");
        transfer.push(a.buffer);
      }
      return packet;
    });
    const bytes = transfer.reduce((n, b) => n + b.byteLength, 0);
    if (bytes > budget(input)) throw Error("Flight stock transfer limit");
    span.setAttribute(tree ? "scenurgy.tree.bytes" : "scenurgy.cover.bytes", bytes);
    telemetry.log(
      "debug",
      tree ? "terrain.flight.stock-ready" : "terrain.flight.ground-stock-ready",
      span,
    );
    ok = true;
    return { batches, transfer };
  } finally {
    telemetry.finish(span, signal.aborted ? "cancelled" : ok ? "ok" : "error");
  }
}

/** @param input - Original signed tree demand. @param telemetry - Linked
 * tracing. @param signal - Lifetime fence. @returns The exact v3 envelope. */
export async function runCanopyWork(input: CanopyWork, telemetry: Telemetry, signal: AbortSignal) {
  if (!isCanopyWork(input)) throw Error("Invalid canopy request");
  if (input.profile) return runWoodlandWork(input, telemetry, signal);
  const { batches, transfer } = await cook(input, telemetry, signal);
  return {
    output: {
      kind: "terrain.canopy-result",
      version: 1,
      recipe: input.recipe,
      stock: input.stock,
      species: input.species,
      finest: input.finest,
      batches,
    },
    transfer,
  };
}

/** @param input - One signed ground family. @param telemetry - Linked
 * tracing. @param signal - Lifetime fence. @returns A v4-only envelope. */
export async function runCoverWork(input: CoverWork, telemetry: Telemetry, signal: AbortSignal) {
  if (!isCoverWork(input)) throw Error("Invalid ground request");
  const { batches, transfer } = await cook(input, telemetry, signal);
  return {
    output: {
      kind: "terrain.ground-stock-result",
      version: 1,
      recipe: input.recipe,
      stock: input.stock,
      form: input.form,
      finest: input.finest,
      batches,
    },
    transfer,
  };
}

/** @param value - Worker result. @param job - Exact captured demand.
 * @param recipe - Locally prepared, not a response to trust.
 * @returns SDK-checked single draws with independently reconstructed labels. */
function decode(value: unknown, job: Demand, recipe: PreparedAsset) {
  const tree = job.kind === "terrain.canopy";
  if (
    !record(value) ||
    (tree
      ? value.kind !== "terrain.canopy-result" || value.species !== job.species
      : value.kind !== "terrain.ground-stock-result" || value.form !== job.form) ||
    value.version !== 1 ||
    value.recipe !== job.recipe ||
    value.finest !== job.finest ||
    value.stock !== job.stock ||
    recipe.digest !== job.stock ||
    recipe.catalog !== job.catalog ||
    !Array.isArray(value.batches) ||
    value.batches.length !== 3 - job.finest
  )
    throw Error("Stale flight stock owner");
  const packets = value.batches as readonly unknown[];
  let bytes = 0;
  const buffers = new Set<ArrayBufferLike>();
  const parts = new Map(recipe.construction.slots.map((slot) => [slot.id, slot]));
  const batches = levels.slice(job.finest).map((level) => {
    const raw = packets[level - job.finest];
    const g = tree ? bindCanopy(job.species, level, raw) : bindCover(job.form, level, raw);
    const report = validateBuiltAsset(recipe, {
      schemaVersion: 1,
      recipe: recipe.digest,
      level,
      geometry: [g],
    });
    if (!g.colors) throw Error("Missing stock colour");
    for (const b of [g.positions, g.normals, g.colors, g.indices]) {
      if (buffers.has(b.buffer)) throw Error("Shared LOD transfer");
      buffers.add(b.buffer);
    }
    bytes += report.bytes;
    return { level, g, triangles: report.triangles };
  });
  if (bytes > budget(job)) throw Error("Stock tier budget");
  return { finest: job.finest, batches, parts, bytes };
}

/** @param value - Worker result. @param job - Captured tree request.
 * @param recipe - Local stock. @returns Checked, owner-specific tree levels. */
export function decodeCanopy(value: unknown, job: CanopyWork, recipe: PreparedAsset) {
  if (!isCanopyWork(job)) throw Error("Invalid canopy owner");
  if (job.profile) return decodeWoodland(value, job, recipe);
  if (record(value) && (value.profile !== undefined || value.atlas !== undefined))
    throw Error("Unexpected woodland stock");
  return { species: job.species, ...decode(value, job, recipe) };
}
/** @param value - Worker result. @param job - Captured ground request.
 * @param recipe - Local stock. @returns Checked, owner-specific ground levels. */
export function decodeCover(value: unknown, job: CoverWork, recipe: PreparedAsset) {
  if (!isCoverWork(job)) throw Error("Invalid ground owner");
  return { form: job.form, ...decode(value, job, recipe) };
}
export type CanopyStock = ReturnType<typeof decodeCanopy>;
export type CoverStock = ReturnType<typeof decodeCover>;
