import { meshLimits } from "@scenurgy/generation/routes/mesh";
import type { RouteMesh } from "@scenurgy/generation/routes/mesh";
import type { RoadBearingRequest, RoadBearingSurvey } from "./bearing";

type Land = RoadBearingSurvey["foundation"];
type Stream = "geometry" | "collision";
type Refusal = "InvalidSource" | "BudgetExceeded" | "MissingTriangles";
type Bounds = readonly [minX: number, minZ: number, maxX: number, maxZ: number];

/** A footprint query has no certified foundation height or stock identity. */
export type BearingFootprint = Pick<
  RoadBearingRequest,
  "foundationId" | "frame" | "fromMm" | "toMm" | "widthMm"
>;

export type BearingSource =
  | { readonly kind: "Patch"; readonly foundation: Land }
  | { readonly kind: "Rejected"; readonly reason: Refusal | "Scope"; readonly stream?: Stream };

/** Source data can exceed the local route verifier's mesh count. Copies stay within that
 * verifier's stricter limits. This is one bounded terrain window, not a world scan. */
const sourceLimit = 65_536;
function crop(mesh: RouteMesh, bounds: Bounds): RouteMesh | Refusal {
  if (
    !(mesh.positions instanceof Float32Array) ||
    !(mesh.indices instanceof Uint16Array || mesh.indices instanceof Uint32Array) ||
    !(mesh.positions.buffer instanceof ArrayBuffer) ||
    !(mesh.indices.buffer instanceof ArrayBuffer) ||
    !mesh.positions.length ||
    !mesh.indices.length ||
    mesh.positions.length % 3 ||
    mesh.indices.length % 3
  )
    return "InvalidSource";
  if (mesh.positions.length > sourceLimit * 3 || mesh.indices.length > sourceLimit * 3)
    return "BudgetExceeded";
  // Validate the detached source before copying: an invalid remote index cannot become
  // innocent just because a particular query happened not to select it.
  if (!mesh.positions.every(Number.isFinite)) return "InvalidSource";
  const p = mesh.positions;
  const [left, back, right, front] = bounds;
  const remap = new Map<number, number>();
  const positions: number[] = [],
    indices: number[] = [];
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const a = mesh.indices[i],
      b = mesh.indices[i + 1],
      c = mesh.indices[i + 2];
    if (a === undefined || b === undefined || c === undefined) return "InvalidSource";
    const ax = p[3 * a],
      az = p[3 * a + 2],
      bx = p[3 * b],
      bz = p[3 * b + 2],
      cx = p[3 * c],
      cz = p[3 * c + 2];
    if (
      ax === undefined ||
      az === undefined ||
      bx === undefined ||
      bz === undefined ||
      cx === undefined ||
      cz === undefined
    )
      return "InvalidSource";
    // Keep entire triangles, including on-edge neighbours. Clipping at the footprint
    // would construct new vertices and could hide a physically important side face.
    if (
      Math.max(ax, bx, cx) < left ||
      Math.min(ax, bx, cx) > right ||
      Math.max(az, bz, cz) < back ||
      Math.min(az, bz, cz) > front
    )
      continue;
    if (indices.length === meshLimits.faces * 3) return "BudgetExceeded";
    for (const old of [a, b, c]) {
      let index = remap.get(old);
      if (index === undefined) {
        index = remap.size;
        if (index >= meshLimits.vertices) return "BudgetExceeded";
        remap.set(old, index);
        const x = p[3 * old],
          y = p[3 * old + 1],
          z = p[3 * old + 2];
        if (x === undefined || y === undefined || z === undefined) return "InvalidSource";
        positions.push(x, y, z);
      }
      indices.push(index);
    }
  }
  if (!indices.length) return "MissingTriangles";
  return { positions: Float32Array.from(positions), indices: Uint16Array.from(indices) };
}

/**
 * Supply indexed triangles around the **claimed** footing from the exact registered land
 * owner in the road frame. No resampling, affine fitting, generated ground plate or reused
 * visual buffer is allowed. `Patch` means only that source triangles were found; the
 * independent bearing verifier must still check precise render and collision contact.
 * The host, not this function, authenticates the source mesh and author's land rights.
 */
export function extractBearingSource(request: BearingFootprint, source: Land): BearingSource {
  if (
    source.id !== request.foundationId ||
    source.frame !== request.frame ||
    !["soil", "foundation"].includes(source.kind)
  )
    return { kind: "Rejected", reason: "Scope" };
  const {
    fromMm: [x0, , z0],
    toMm: [x1, , z1],
    widthMm,
  } = request;
  if (
    ![x0, z0, x1, z1, widthMm].every((n) => Number.isSafeInteger(n) && Math.abs(n) <= 64000) ||
    widthMm <= 0 ||
    widthMm % 250 ||
    (x0 !== x1) === (z0 !== z1)
  )
    return { kind: "Rejected", reason: "Scope" };
  const half = widthMm / 2,
    alongX = x0 !== x1;
  const bounds: Bounds = [
    (Math.min(x0, x1) - (alongX ? 0 : half)) / 1000,
    (Math.min(z0, z1) - (alongX ? half : 0)) / 1000,
    (Math.max(x0, x1) + (alongX ? 0 : half)) / 1000,
    (Math.max(z0, z1) + (alongX ? half : 0)) / 1000,
  ];
  const geometry = crop(source.geometry, bounds);
  if (typeof geometry === "string")
    return { kind: "Rejected", reason: geometry, stream: "geometry" };
  const collision = crop(source.collision, bounds);
  if (typeof collision === "string")
    return { kind: "Rejected", reason: collision, stream: "collision" };
  return {
    kind: "Patch",
    foundation: { id: source.id, frame: source.frame, kind: source.kind, geometry, collision },
  };
}
