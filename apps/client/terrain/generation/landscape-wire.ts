import { isSurfaceIndex, surfaceCellMetres } from "@scenurgy/contracts";
import { isCoverLedger } from "@scenurgy/nature-pack/landscape";
import type { SurfaceCell, WorldSeed } from "@scenurgy/contracts";
import type { TraceCarrier } from "@scenurgy/telemetry";
import { isWorkerTrace } from "../../compute/compute-protocol";
import { decodeTerrainCave } from "./landscape-cave";
import { decodeSurfaceGeometry, viewCell } from "./terrain-work";
import { checkedSoil } from "./soil-verify";
import type { SoilAuthority } from "./soil-verify";

/** A new, separate visual resource. Widening the finite survey or native-contact protocol
 * would accidentally give old authorisations meaning across the whole signed grid. */
export interface LandscapeWork {
  readonly kind: "terrain.landscape";
  readonly version: 1;
  readonly seed: WorldSeed;
  readonly catalog: string;
  /** Committed parent edition and the scoped continuation, both independently verified. */
  readonly pin: string;
  readonly recipe: string;
  /** Optional presentation protocol, independent of a persisted camera. */
  readonly soilVersion?: 1;
  readonly cell: SurfaceCell;
  readonly trace: TraceCarrier;
}

const record = (v: unknown): v is Readonly<Record<string, unknown>> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const digest = (v: unknown): v is string =>
  typeof v === "string" && v.length === 64 && /^[0-9a-f]+$/u.test(v);
const interior = (n: unknown): n is number =>
  typeof n === "number" && isSurfaceIndex(n) && isSurfaceIndex(n - 1) && isSurfaceIndex(n + 1);

/** @param value - Worker input. @returns Structural validity of the common source;
 * the worker still resolves the parent before accepting its content digest. */
export function isLandscapeSource(value: Readonly<Record<string, unknown>>): boolean {
  return (
    value.version === 1 &&
    typeof value.seed === "string" &&
    value.seed.length <= 64 &&
    /^(0|[1-9][0-9]*)$/u.test(value.seed) &&
    digest(value.pin) &&
    digest(value.catalog) &&
    digest(value.recipe) &&
    isWorkerTrace(value.trace)
  );
}

/** @param value - Detached job. @returns True only for a single interior cell with room for
 * the ecology halo. No arbitrary feature names, origin shifts or caller-defined work budgets. */
export function isLandscapeWork(value: unknown): value is LandscapeWork {
  return (
    record(value) &&
    value.kind === "terrain.landscape" &&
    isLandscapeSource(value) &&
    (value.soilVersion === undefined || value.soilVersion === 1) &&
    record(value.cell) &&
    interior(value.cell.x) &&
    interior(value.cell.z)
  );
}

/** @param job - Verified cell request. @returns The unchanged legacy cache key
 * or a separate domain. A prior v4 worker reply is never a v1 soil reply. */
export function landscapeJobKey(job: LandscapeWork): string {
  return [job.soilVersion ? "flight-soil-v1" : "flight", job.recipe, job.cell.x, job.cell.z].join(
    "/",
  );
}

/** @param value - A water surface may continue through a shared edge and vary in height,
 * unlike the original closed-lake reader. @returns Attributed local mesh and checked XZ area. */
function decodeWater(value: unknown) {
  if (
    !record(value) ||
    !(value.positions instanceof Float32Array) ||
    !(value.normals instanceof Float32Array) ||
    !(value.indices instanceof Uint16Array || value.indices instanceof Uint32Array)
  )
    throw Error("Invalid landscape water");
  const { positions: p, normals: n, indices: i } = value;
  if (
    ![p, n, i].every(
      (a) => a.buffer instanceof ArrayBuffer && a.byteLength === a.buffer.byteLength,
    ) ||
    p.byteLength + n.byteLength + i.byteLength > 192 * 1024 ||
    p.length < 9 ||
    p.length % 3 !== 0 ||
    p.length !== n.length ||
    i.length < 3 ||
    i.length % 3 !== 0
  )
    throw Error("Invalid landscape water allocation");
  for (let j = 0; j < p.length; j += 3) {
    const x = p[j] ?? NaN,
      y = p[j + 1] ?? NaN,
      z = p[j + 2] ?? NaN;
    const length = Math.hypot(n[j] ?? NaN, n[j + 1] ?? NaN, n[j + 2] ?? NaN);
    if (
      !Number.isFinite(x + y + z + length) ||
      x < 0 ||
      x > surfaceCellMetres ||
      z < 0 ||
      z > surfaceCellMetres ||
      Math.abs(y) > 4000 ||
      Math.abs(length - 1) > 0.001
    )
      throw Error("Invalid landscape water vertex");
  }
  let areaM2 = 0;
  for (let j = 0; j < i.length; j += 3) {
    const a = (i[j] ?? NaN) * 3,
      b = (i[j + 1] ?? NaN) * 3,
      c = (i[j + 2] ?? NaN) * 3;
    // Missing or foreign indices produce NaN and fail the same strict orientation check.
    const x = p[a] ?? NaN,
      z = p[a + 2] ?? NaN;
    const twice =
      ((p[b + 2] ?? NaN) - z) * ((p[c] ?? NaN) - x) - ((p[b] ?? NaN) - x) * ((p[c + 2] ?? NaN) - z);
    if (!(twice > 0)) throw Error("Invalid landscape water winding");
    areaM2 += twice / 2;
  }
  if (areaM2 > surfaceCellMetres ** 2 + 0.01) throw Error("Landscape water exceeds cell");
  return { positions: p, normals: n, indices: i, areaM2 };
}

/** @param value - Single-cell result from a worker. @param job - Original host request.
 * @param coverRecipe - Independently pinned fourth edition. Omit to reject
 * all ground-cover payloads, including unexpected additions to a v2 or v3 cell.
 * @param authority - Required for a soil job. Never deserialized from the wire.
 * @returns Checked transfer views with no retained foreign buffers. The separate tree decoder
 * must verify the forest against independently reconstructed recipe and ground digests. */
export function decodeLandscapeTile(
  value: unknown,
  job: LandscapeWork,
  coverRecipe?: string,
  authority?: SoilAuthority,
) {
  if (
    !record(value) ||
    value.kind !== "terrain.landscape-result" ||
    value.version !== 1 ||
    value.recipe !== job.recipe ||
    value.catalog !== job.catalog ||
    value.pin !== job.pin ||
    !record(value.cell) ||
    value.cell.x !== job.cell.x ||
    value.cell.z !== job.cell.z
  )
    throw Error("Retired landscape tile");
  const geometry = decodeSurfaceGeometry(value, 16, 4000);
  const colors = value.colors;
  if (
    !(colors instanceof Float32Array) ||
    !(colors.buffer instanceof ArrayBuffer) ||
    colors.byteLength !== colors.buffer.byteLength ||
    colors.length !== (geometry.positions.length / 3) * 4 ||
    !colors.every((n, i) => (i % 4 === 3 ? n === 1 : n >= 0 && n <= 1))
  )
    throw Error("Invalid landscape albedo");
  const water = value.water !== undefined ? decodeWater(value.water) : undefined;
  const growth = value.growth;
  const cover = value.cover;
  const signedCover = job.recipe === coverRecipe && !viewCell(job.cell);
  if (signedCover ? !isCoverLedger(cover) : cover !== undefined)
    throw Error("Invalid ground cover payload");
  // The unchanged v4 recipe describes owners, not shader bytes. An older
  // worker may ignore an extension: do not accept its silent omission.
  // Independent station admission runs before this attribute can be bound.
  const soil = value.soil;
  if (
    job.soilVersion !== undefined
      ? !signedCover ||
        value.soilVersion !== job.soilVersion ||
        !(soil instanceof Uint8Array) ||
        !(soil.buffer instanceof ArrayBuffer) ||
        soil.byteLength !== colors.length ||
        soil.byteLength !== soil.buffer.byteLength
      : soil !== undefined || value.soilVersion !== undefined
  )
    throw Error("Invalid landscape soil");
  if (
    growth !== undefined &&
    (!(growth instanceof Uint8Array) ||
      !(growth.buffer instanceof ArrayBuffer) ||
      growth.length > 144 ||
      growth.length % 3 !== 0 ||
      growth.byteLength !== growth.buffer.byteLength)
  )
    throw Error("Invalid landscape growth");
  const cut = decodeTerrainCave(value.cave, job.cell, geometry, water);
  if (soil instanceof Uint8Array) {
    if (!authority || authority.coverRecipe !== job.recipe || authority.landscape.seed !== job.seed)
      throw Error("Missing soil authority");
    checkedSoil(authority, { soil, positions: geometry.positions, cell: job.cell, cave: cut.cave });
  }
  return {
    ...geometry,
    ...cut,
    colors,
    ...(soil instanceof Uint8Array && { soil }),
    cell: { x: job.cell.x, z: job.cell.z },
    forest: value.forest,
    ...(growth !== undefined && { growth }),
    ...(isCoverLedger(cover) && { cover }),
    ...(water && { water }),
  };
}
export type LandscapeTile = ReturnType<typeof decodeLandscapeTile>;
