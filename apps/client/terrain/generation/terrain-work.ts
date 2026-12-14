import { parseWorldSeed, surfaceCellMetres } from "@scenurgy/contracts";
import type { SurfaceCell, WorldSeed } from "@scenurgy/contracts";
import type { Telemetry, TraceCarrier } from "@scenurgy/telemetry";
import { decodeLakeLayer } from "../rendering/terrain-lake-layer";
import type { LakeLayer } from "../rendering/terrain-lake-layer";
import { isWorkerTrace } from "../../compute/compute-protocol";

/** Two useful production levels keep the host output and worst-case work small. */
export type ViewDetail = 8 | 16;
export interface TerrainWork {
  readonly kind: "terrain.tile";
  readonly version: 1;
  readonly seed: WorldSeed;
  readonly catalog: string;
  readonly pin: string;
  readonly cell: SurfaceCell;
  readonly detail: ViewDetail;
  /** Only a fixed independent contact request may carry this discriminator. */
  readonly resource?: "contact-v1" | "scenery-v1";
  readonly trace: TraceCarrier;
}
export interface ViewTile {
  readonly cell: SurfaceCell;
  readonly detail: ViewDetail;
  readonly lake?: LakeLayer;
  /** Detached candidate transport, decoded by the renderer against independently prepared pins. */
  readonly forest?: unknown;
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly indices: Uint16Array;
}
const record = (v: unknown): v is Readonly<Record<string, unknown>> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const digest = (v: unknown): v is string =>
  typeof v === "string" && v.length === 64 && /^[0-9a-f]+$/.test(v);
/** Restrict this entry to the three admitted cells. It must not serve an unbounded data extraction path. */
export function viewCell(v: unknown): v is SurfaceCell {
  return (
    record(v) &&
    typeof v.x === "number" &&
    Number.isInteger(v.x) &&
    v.x >= -1 &&
    v.x <= 1 &&
    v.z === 0
  );
}
/** Reject unexpected seed types before invoking the arbitrary-precision normalization machinery. */
export function isTerrainWork(v: unknown): v is TerrainWork {
  return (
    record(v) &&
    v.kind === "terrain.tile" &&
    v.version === 1 &&
    typeof v.seed === "string" &&
    v.seed.length <= 64 &&
    /^(0|[1-9][0-9]*)$/.test(v.seed) &&
    digest(v.pin) &&
    digest(v.catalog) &&
    viewCell(v.cell) &&
    (v.detail === 8 || v.detail === 16) &&
    (v.resource === undefined ||
      v.resource === "scenery-v1" ||
      (v.resource === "contact-v1" && v.detail === 8)) &&
    isWorkerTrace(v.trace)
  );
}
/** Build only one cell on the existing shared worker; previous/next cells never share mutable noise state. */
export async function runTerrainWork(
  input: TerrainWork,
  telemetry: Telemetry,
  signal: AbortSignal,
) {
  const [{ terrainSampler }, { TerrainTileBuilder }] = await Promise.all([
    import("@scenurgy/nature-pack/elevation/terrain-design"),
    import("@scenurgy/nature-pack"),
  ]);
  const sampler = await terrainSampler(parseWorldSeed(input.seed), input.catalog, input.pin);
  signal.throwIfAborted();
  const tile = new TerrainTileBuilder(sampler).build(input.cell, input.detail, {
    maxOutputBytes: 64 * 1024,
    maxBandEvaluations: 20000,
    observe: (n) => telemetry.observe(n, telemetry.extract(input.trace)),
  });
  if (input.resource === "contact-v1") {
    const [{ encodeTerrainContact }, { contactLimits }] = await Promise.all([
      import("@scenurgy/asset-sdk"),
      import("../physics/terrain-contact-profile"),
    ]);
    const { bytes } = await encodeTerrainContact(tile.geometry, contactLimits);
    if (!(bytes.buffer instanceof ArrayBuffer)) throw new Error("Non-transferable contact");
    // The trusted host already holds an expected digest. No worker-supplied pin is accepted.
    return {
      output: {
        kind: "terrain.contact-result",
        version: 1,
        pin: input.pin,
        catalog: input.catalog,
        cell: tile.cell,
        bytes,
      },
      transfer: [bytes.buffer],
    };
  }
  const { positions, normals, indices } = tile.geometry;
  if (!(indices instanceof Uint16Array)) throw new Error("Unexpected terrain index width");
  const transfer = [positions.buffer, normals.buffer, indices.buffer].map((b) => {
    if (!(b instanceof ArrayBuffer)) throw new Error("Non-transferable terrain output");
    return b;
  });
  // The hydrology clip uses exactly the emitted bank, not a second sampler
  // or a guessed plane. Only the opt-in visual path pays for its result.
  const lake =
    input.resource === "scenery-v1"
      ? (await import("../physics/terrain-water-profile")).composeTerrainWater(
          sampler,
          {
            cell: tile.cell,
            frame: tile.frame,
            samplerDigest: tile.samplerDigest,
            positions,
            indices,
          },
          (n) => telemetry.observe(n, telemetry.extract(input.trace)),
        )
      : undefined;
  if (lake?.kind === "WaterMesh")
    for (const a of [lake.positions, lake.normals, lake.indices]) {
      if (!(a.buffer instanceof ArrayBuffer)) throw new Error("Non-transferable lake output");
      transfer.push(a.buffer);
    }
  let forest: unknown;
  if (input.resource === "scenery-v1") {
    const { prepareUplandEcology } = await import("./terrain-ecology");
    const projection = await prepareUplandEcology(input, (n) =>
      telemetry.observe(n, telemetry.extract(input.trace)),
    );
    signal.throwIfAborted();
    forest =
      projection?.build(input.cell, {
        observe: (n) => telemetry.observe(n, telemetry.extract(input.trace)),
      }) ?? null;
  }
  signal.throwIfAborted();
  return {
    output: {
      ...(forest === undefined ? {} : { forest }),
      ...(lake === undefined ? {} : { lake }),
      kind: "terrain.result",
      version: 1,
      pin: sampler.digest,
      catalog: input.catalog,
      cell: tile.cell,
      detail: tile.detail,
      positions,
      normals,
      indices,
    },
    transfer,
  };
}
/** Verify fences, allocation, analytic coordinate domain and triangle indices before any graphics API sees the data. */
export function decodeTerrainTile(v: unknown, request: TerrainWork): ViewTile {
  if (
    !record(v) ||
    v.kind !== "terrain.result" ||
    v.version !== 1 ||
    v.pin !== request.pin ||
    v.catalog !== request.catalog ||
    !viewCell(v.cell) ||
    v.cell.x !== request.cell.x ||
    v.cell.z !== request.cell.z ||
    v.detail !== request.detail ||
    !(v.positions instanceof Float32Array) ||
    !(v.normals instanceof Float32Array) ||
    !(v.indices instanceof Uint16Array)
  )
    throw new Error("Stale or malformed terrain reply");
  const layers =
    request.resource === "scenery-v1"
      ? { lake: decodeLakeLayer(v.lake, request.cell), forest: v.forest }
      : {};
  return {
    ...layers,
    cell: { ...v.cell },
    detail: request.detail,
    ...decodeSurfaceGeometry(v, request.detail, 23),
  };
}

/** @param v - Untrusted worker result. @param detail - Exact requested interior resolution.
 * @param ceilingM - Maximum absolute height from this edition, not a worker-supplied limit.
 * @returns Tight, transferable surface arrays after domain and topology checks. */
export function decodeSurfaceGeometry(v: unknown, detail: ViewDetail, ceilingM: number) {
  if (
    !record(v) ||
    !(v.positions instanceof Float32Array) ||
    !(v.normals instanceof Float32Array) ||
    !(v.indices instanceof Uint16Array)
  )
    throw Error("Invalid terrain geometry");
  const { positions: p, normals: n, indices: i } = v;
  // Match the registered tessellation exactly; a short or all-empty mesh is never ready.
  const d = detail,
    extra = 4 * (64 - d),
    fans = 4 * d - 4,
    vertices = (d + 1) ** 2 + extra + fans;
  if (
    ![p, n, i].every(
      (a) => a.buffer instanceof ArrayBuffer && a.byteLength === a.buffer.byteLength,
    ) ||
    p.length !== 3 * vertices ||
    n.length !== p.length ||
    i.length !== 3 * (2 * d * d + extra + 2 * fans) ||
    p.byteLength + n.byteLength + i.byteLength > 64 * 1024
  )
    throw new Error("Invalid terrain allocation");
  for (let j = 0; j < p.length; j += 3) {
    const x = p[j] ?? NaN,
      y = p[j + 1] ?? NaN,
      z = p[j + 2] ?? NaN,
      length = Math.hypot(n[j] ?? NaN, n[j + 1] ?? NaN, n[j + 2] ?? NaN);
    if (
      !Number.isFinite(x + y + z + length) ||
      x < 0 ||
      x > surfaceCellMetres ||
      z < 0 ||
      z > surfaceCellMetres ||
      Math.abs(y) > ceilingM ||
      Math.abs(length - 1) > 0.001
    )
      throw new Error("Invalid terrain vertex");
  }
  for (const k of i) if (k >= vertices) throw new Error("Invalid terrain triangle");
  return { positions: p, normals: n, indices: i };
}

/** Check transport identity and a tight allocation bound; SHA and topology are checked at native installation. */
export function decodeTerrainContactBytes(v: unknown, request: TerrainWork): Uint8Array {
  if (
    request.resource !== "contact-v1" ||
    request.detail !== 8 ||
    !record(v) ||
    v.kind !== "terrain.contact-result" ||
    v.version !== 1 ||
    v.pin !== request.pin ||
    v.catalog !== request.catalog ||
    !viewCell(v.cell) ||
    v.cell.x !== request.cell.x ||
    v.cell.z !== request.cell.z ||
    !(v.bytes instanceof Uint8Array) ||
    v.bytes.byteLength < 12 ||
    v.bytes.byteLength > 32 * 1024 ||
    v.bytes.byteLength !== v.bytes.buffer.byteLength
  )
    throw new Error("Stale or malformed terrain contact resource");
  return v.bytes;
}
