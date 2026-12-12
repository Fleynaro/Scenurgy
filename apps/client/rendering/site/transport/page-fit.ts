import type { DurableId, Vec3 } from "@scenurgy/contracts";
import { covers } from "@scenurgy/generation/routes/coverage";
import { meshLimits, readFaces, type Face, type RouteMesh } from "@scenurgy/generation/routes/mesh";
import type { Cell, SitePlan } from "@scenurgy/settlement-pack";
import { frontierSide } from "@scenurgy/settlement-pack/frontier";
import type { FrontierBasis } from "../frontier-basis";

interface Address {
  readonly owner: DurableId;
  readonly frame: DurableId;
  readonly cell: Cell;
}
type Footprint = Address & Pick<SitePlan, "size" | "cellSize">;
interface Section {
  /** Signed stations in the original centred Site frame, never viewport offsets. */
  readonly fromMm: Vec3;
  readonly toMm: Vec3;
  readonly thicknessMm: number;
  readonly widthMm: number;
  readonly gradePermille: number;
}
interface Observation extends Address {
  readonly basis: FrontierBasis;
  /** Entire independently indexed, placed page-local streams of this owner.
   * The caller must resolve the optical slots and actual native participation. */
  readonly opaque: RouteMesh | undefined;
  readonly native: RouteMesh | undefined;
}
const keys = ["opaque", "native"] as const;
type Stream = (typeof keys)[number];
type Fit =
  | { readonly kind: "FitsGeometry"; readonly runMm: number; readonly riseMm: number }
  | {
      readonly kind: "Unknown";
      readonly reason: "Incomplete" | "Phase" | "BudgetExceeded" | "Unsupported";
    }
  | {
      readonly kind: "Rejected";
      readonly reason: "Basis" | "OutsidePage" | "Grade" | "Section" | "InvalidMesh";
      readonly stream?: Stream;
    };

const axes = [0, 1, 2] as const;
// Tuple cardinality is erased on transfer, even for typed host inputs.
const hasArity = (tuple: readonly number[], count: number) => tuple.length === count;
const complete = (v: Vec3) =>
  hasArity(v, 3) && axes.every((k) => Number.isSafeInteger(2 * v[k]) && Math.abs(v[k]) <= 2 ** 49);

/** @param page - Separately established nominal footprint, not a worker claim.
 * @param section - The required cut-to-cut span, also independent of the mesh.
 * @param centre - Page origin in Site half-mm ticks. Localize once, BEFORE
 * any cross-products. Do not add a distant origin to a Float32 vertex. */
function profile(page: Footprint, section: Section, centre: Cell) {
  const { fromMm, toMm, widthMm, thicknessMm, gradePermille } = section;
  if (
    !complete(fromMm) ||
    !complete(toMm) ||
    !Number.isSafeInteger(widthMm) ||
    widthMm <= 0 ||
    widthMm > 16000 ||
    !Number.isSafeInteger(thicknessMm) ||
    thicknessMm <= 0 ||
    thicknessMm > 4000 ||
    !Number.isSafeInteger(gradePermille) ||
    gradePermille < 1 ||
    gradePermille > 1000
  )
    return;
  const local = ([x, y, z]: Vec3): Vec3 => [2 * x - centre[0], 2 * y, 2 * z - centre[1]];
  const a = local(fromMm),
    b = local(toMm);
  const along = a[0] !== b[0] && a[2] === b[2] ? 0 : a[2] !== b[2] && a[0] === b[0] ? 2 : undefined;
  if (along === undefined) return;
  const radius = frontierSide * page.cellSize * 1000;
  const x = along === 2 ? widthMm : 0,
    z = along === 0 ? widthMm : 0;
  const delta = b[along] - a[along],
    run = Math.abs(delta),
    rise = b[1] - a[1];
  const lo: Vec3 = [Math.min(a[0], b[0]) - x, -2 * thicknessMm, Math.min(a[2], b[2]) - z];
  const hi: Vec3 = [Math.max(a[0], b[0]) + x, 0, Math.max(a[2], b[2]) + z];
  // Shear a linear grade to a level surface, retaining its rational height
  // with a positive vertical scale. For an in-page profile the operands
  // are ≤160,000 ticks in XZ and ≤256,000 in Y. All products are exact.
  const flatten = (p: Vec3): Vec3 => [
    p[0],
    run * (p[1] - a[1]) - Math.sign(delta) * rise * (p[along] - a[along]),
    p[2],
  ];
  return { a, b, lo, hi, run, rise, radius, flatten };
}
type Profile = NonNullable<ReturnType<typeof profile>>;

/** Verify the *entire* six outward rectangles, not a union across streams,
 * a few edge samples, or a matching axis-aligned box. Different triangulations
 * are expected. Reject interior sheets or slanted cuts even if hidden behind
 * another complete slab. No snapped point contributes to coverage. */
function envelope(faces: readonly Face[], { lo: bottom, hi, flatten, run }: Profile) {
  const lo: Vec3 = [bottom[0], bottom[1] * run, bottom[2]];
  const flat: Face[] = [];
  for (const face of faces) {
    const [a, b, c] = face.points;
    const points = [flatten(a), flatten(b), flatten(c)] as const;
    const heights = points.map((p) => p[1]);
    const min: Vec3 = [face.min[0], Math.min(...heights), face.min[2]];
    const max: Vec3 = [face.max[0], Math.max(...heights), face.max[2]];
    // For a boundary facet the normal component on its flattened axis
    // keeps its sign: Y uses the original XZ determinant; a vertical
    // X/Z wall only receives a positive scale in its own plane.
    if (
      axes.some((k) => min[k] < lo[k] || max[k] > hi[k]) ||
      !axes.some(
        (k) =>
          min[k] === max[k] &&
          ((min[k] === lo[k] && face.normal[k] < 0) || (max[k] === hi[k] && face.normal[k] > 0)),
      )
    )
      return "Missing";
    flat.push({ points, min, max, normal: face.normal });
  }
  for (const [normal, u, v] of [
    [0, 1, 2],
    [1, 0, 2],
    [2, 0, 1],
  ] as const)
    for (const sign of [-1, 1] as const) {
      const result = covers(flat, {
        normal,
        sign,
        plane: sign < 0 ? lo[normal] : hi[normal],
        u,
        v,
        u0: lo[u],
        u1: hi[u],
        v0: lo[v],
        v1: hi[v],
      });
      if (result !== "Covered") return result;
    }
  return "Covered";
}

/** Pure geometric preflight for a cardinal, constant-width planar slab.
 * @param page - Independent full footprint. Omit when the host lacks its
 * own issued scope or has only sparse observations. No receipt is created.
 * @param section - Requested dimensions and exact Site-space endpoints.
 * @param observed - Measured basis and both privately held indexed sheets.
 * @returns At most geometric fit. Never authorization, publication, clearance
 * against others, material certification, foundation or route evidence. */
export function inspectRoadPageFit(
  page: Footprint | undefined,
  section: Section,
  observed: Observation,
): Fit {
  if (!page || !observed.opaque || !observed.native)
    return { kind: "Unknown", reason: "Incomplete" };
  const { size, cellSize, cell } = page;
  if (
    !Number.isSafeInteger(size) ||
    size < 5 ||
    size > 48 ||
    cellSize < 1 ||
    cellSize > 10 ||
    !Number.isSafeInteger(cellSize * 8)
  )
    return { kind: "Unknown", reason: "Phase" };
  if (
    !page.owner ||
    !page.frame ||
    observed.owner !== page.owner ||
    observed.frame !== page.frame ||
    !hasArity(cell, 2) ||
    !hasArity(observed.cell, 2) ||
    !([0, 1] as const).every(
      (i) =>
        Number.isSafeInteger(cell[i]) &&
        Math.abs(cell[i]) < 2 ** 31 &&
        cell[i] === observed.cell[i],
    )
  )
    return { kind: "Rejected", reason: "Basis" };
  // Integral 125 mm pitches retain every origin bit at the signed address
  // bound. Compute half-mm centre directly from the ORIGINAL survey size.
  const axis = (i: number) => ((2 * i + 1) * frontierSide - size) * (cellSize * 1000);
  const centre: Cell = [axis(cell[0]), axis(cell[1])];
  const { origin, shift } = observed.basis;
  const phased = shift[0] !== 0 || shift[1] !== 0;
  for (const i of [0, 1] as const) {
    const nominal = centre[i] / 2000;
    if (origin[i] !== (phased ? Math.round(nominal) : nominal) || shift[i] !== nominal - origin[i])
      return { kind: "Rejected", reason: "Basis" };
  }
  // An integral-metre feeder cook is valid, but proving its displaced
  // native and visual transforms needs a different adapter.
  if (phased) return { kind: "Unknown", reason: "Phase" };
  const p = profile(page, section, centre);
  if (!p) return { kind: "Unknown", reason: "Unsupported" };
  const { lo, hi, radius, run, rise, a, b } = p;
  if (lo[0] < -radius || hi[0] > radius || lo[2] < -radius || hi[2] > radius)
    return { kind: "Rejected", reason: "OutsidePage" };
  if (
    Math.min(a[1], b[1]) - 2 * section.thicknessMm < -meshLimits.maxLocalTicks ||
    Math.max(a[1], b[1]) > meshLimits.maxLocalTicks
  )
    return { kind: "Unknown", reason: "Unsupported" };
  if (Math.abs(rise) * 1000 > run * section.gradePermille)
    return { kind: "Rejected", reason: "Grade" };
  for (const stream of keys) {
    const mesh = observed[stream];
    if (!mesh?.positions.length || !mesh.indices.length)
      return { kind: "Unknown", reason: "Incomplete" };
    if (
      mesh.positions.length > 3 * meshLimits.vertices ||
      mesh.indices.length > 3 * meshLimits.faces
    )
      return { kind: "Unknown", reason: "BudgetExceeded" };
    // Inspect even unreferenced corners, as the native placement path
    // would. A single outward Float32 ULP at a boundary cannot disappear.
    if (
      mesh.positions.some((v, i) =>
        i % 3 === 1 ? v < -64 || v > 256 : Math.abs(v) > radius / 2000,
      )
    )
      return { kind: "Rejected", reason: "OutsidePage", stream };
    const faces = readFaces(mesh, [0, 0, 0]);
    if (faces === "BudgetExceeded") return { kind: "Unknown", reason: "BudgetExceeded" };
    if (faces === "InvalidMesh") return { kind: "Rejected", reason: "InvalidMesh", stream };
    const proof = envelope(faces, p);
    if (proof === "Budget") return { kind: "Unknown", reason: "BudgetExceeded" };
    if (proof === "Missing") return { kind: "Rejected", reason: "Section", stream };
  }
  return { kind: "FitsGeometry", runMm: run / 2, riseMm: rise / 2 };
}
