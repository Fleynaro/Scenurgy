import {
  hashAssetRecipe,
  validateBuiltAsset,
  type AssetBounds,
  type BuiltAsset,
  type LocalPose,
  type VerticalMountCandidate,
  type VerticalPatch,
  verticalBearing,
  verticalBearingRecipeField,
} from "@scenurgy/asset-sdk";
import {
  canonicalJson,
  ContractFault,
  type DurableId,
  type LocalId,
  type Vec3,
} from "@scenurgy/contracts";
import { covers, maxCoverFaces } from "./routes/coverage";
import type { Face } from "./routes/mesh";
import { checkPrimitivePlacement } from "./primitive-placement";

/** Exact three corners of one attributed emitter triangle. */
export type NativeFaceTriangle = readonly [Vec3, Vec3, Vec3];

const ticks = 2 ** 40;
const axes = [0, 1, 2] as const;
const finiteExtent = 32;
function exact(v: number) {
  const n = v * ticks;
  return Math.abs(v) <= finiteExtent && Number.isSafeInteger(n) ? n : undefined;
}

/** Certify continuous XY coverage in one exact local Float32 plane. The
 * same shared exact strip kernel used by road and tabletop contact rejects
 * holes even when opposite sides have coincident bounds.
 * @param triangles - Already attributed native triangles in a single local frame.
 * @param planeM - The observed local Z plane in emitted metres.
 * @param facing - Required sign of the native winding along Z.
 * @param window - Positive rectangle, never sampled or shrunk to pass.
 * @returns The bounded classification without inferring support from a proxy. */
export function coverVerticalPatch(
  triangles: readonly NativeFaceTriangle[],
  planeM: number,
  facing: 1 | -1,
  window: VerticalPatch,
): "Covered" | "Missing" | "Budget" | "Unsupported" {
  if (triangles.length > maxCoverFaces) return "Budget";
  const plane = exact(planeM);
  if (
    plane === undefined ||
    ![...window.min, ...window.max].every(
      (n) => Number.isFinite(n) && Math.abs(n) <= finiteExtent,
    ) ||
    window.min[0] >= window.max[0] ||
    window.min[1] >= window.max[1]
  )
    return "Unsupported";
  const faces: Face[] = [];
  for (const vertices of triangles) {
    if (!vertices.every((p) => p[2] === planeM)) continue;
    const [a, b, c] = vertices;
    if (
      Math.max(a[0], b[0], c[0]) <= window.min[0] ||
      Math.min(a[0], b[0], c[0]) >= window.max[0] ||
      Math.max(a[1], b[1], c[1]) <= window.min[1] ||
      Math.min(a[1], b[1], c[1]) >= window.max[1]
    )
      continue;
    const ax = exact(a[0]),
      ay = exact(a[1]),
      bx = exact(b[0]),
      by = exact(b[1]);
    const cx = exact(c[0]),
      cy = exact(c[1]);
    if (
      ax === undefined ||
      ay === undefined ||
      bx === undefined ||
      by === undefined ||
      cx === undefined ||
      cy === undefined
    )
      return "Unsupported";
    const winding = BigInt(bx - ax) * BigInt(cy - ay) - BigInt(by - ay) * BigInt(cx - ax);
    faces.push({
      points: [
        [ax, ay, plane],
        [bx, by, plane],
        [cx, cy, plane],
      ],
      min: [Math.min(ax, bx, cx), Math.min(ay, by, cy), plane],
      max: [Math.max(ax, bx, cx), Math.max(ay, by, cy), plane],
      normal: [0, 0, winding > 0n ? 1 : winding < 0n ? -1 : 0],
    });
  }
  return covers(faces, {
    normal: 2,
    u: 0,
    v: 1,
    sign: facing,
    plane,
    u0: Math.floor(window.min[0] * ticks),
    u1: Math.ceil(window.max[0] * ticks),
    v0: Math.floor(window.min[1] * ticks),
    v1: Math.ceil(window.max[1] * ticks),
  });
}

type Refusal = "ForeignRecipe" | "Unsupported" | "MissingContact" | "BudgetExceeded";

export type VerticalMountRead =
  | {
      readonly kind: "Witness";
      readonly recipe: string;
      readonly centre: Vec3;
      readonly part: LocalId;
      readonly window: VerticalPatch;
      /** Full native body bounds in the normalised port frame. Local Z=0 touches the wall. */
      readonly body: AssetBounds;
    }
  | { readonly kind: "Refused"; readonly reason: Refusal };

const refuse = (reason: Refusal): VerticalMountRead => ({ kind: "Refused", reason });
const axial = (pose: LocalPose) => pose.rotation.every((v, i) => v === (i === 3 ? 1 : 0));
const limits = { maxRecords: 512, maxTriangles: 12_000, maxBytes: 2_500_000 };

/** @param candidate - Exact native output and nominated rear frame.
 * @param signal - Lifetime of the physical measurement.
 * @param placement - Optional exact reference transfer and real placement frame.
 * In this stronger mode also checks every solid primitive in the whole body,
 * not just the required backing plate. It does not declare any floor.
 * @returns A real mount patch in both tiers, not a measured load or World authority.
 * An envelope collider is insufficient: the exact same leaf must provide the
 * rear face, its own positive backing, and a stable normalised datum. */
export async function measureVerticalMount(
  candidate: VerticalMountCandidate,
  signal?: AbortSignal,
  placement?: { readonly frame: DurableId; readonly reference: BuiltAsset },
): Promise<VerticalMountRead> {
  signal?.throwIfAborted();
  const { recipe, near, far, port, bearing } = candidate;
  const { digest, ...wire } = recipe;
  try {
    if (
      near.level !== 1 ||
      far.level !== 2 ||
      near.recipe !== digest ||
      far.recipe !== digest ||
      (placement && (placement.reference.level !== 0 || placement.reference.recipe !== digest)) ||
      !Object.hasOwn(wire, verticalBearingRecipeField) ||
      canonicalJson(Object.entries(wire).find(([k]) => k === verticalBearingRecipeField)?.[1]) !==
        canonicalJson({ port, bearing })
    )
      return refuse("ForeignRecipe");
    const outputs = placement ? [near, far, placement.reference] : [near, far];
    let bytes = limits.maxBytes,
      triangles = limits.maxTriangles;
    const bounds: AssetBounds[] = [];
    for (const output of outputs) {
      signal?.throwIfAborted();
      const validated = validateBuiltAsset(
        recipe,
        output,
        placement ? { ...limits, maxBytes: bytes, maxTriangles: triangles } : limits,
      );
      if (!validated.bounds) return refuse("MissingContact");
      bounds.push(validated.bounds);
      bytes -= validated.bytes;
      triangles -= validated.triangles;
    }
    const { construction } = recipe;
    const datum = construction.attachments.find((p) => p.id === port);
    if (
      !datum ||
      !datum.required ||
      datum.contract !== verticalBearing ||
      datum.version !== 1 ||
      datum.tolerance > 0.001 ||
      !axial(datum.pose) ||
      construction.body.kind !== "static" ||
      outputs.some(
        ({ level: tier }) =>
          !construction.lods[tier]?.ports.includes(port) ||
          !construction.lods[tier]?.exactParts.includes(datum.part),
      )
    )
      return refuse("Unsupported");
    const parts = new Map(construction.parts.map((p) => [p.id, p]));
    const centreOfPart: [number, number, number] = [0, 0, 0];
    let part = parts.get(datum.part);
    if (!part?.parent) return refuse("Unsupported");
    let ancestors = 0;
    while (part) {
      if (++ancestors > 8 || !axial(part.pose)) return refuse("Unsupported");
      for (const i of axes) centreOfPart[i] += part.pose.position[i];
      part = part.parent ? parts.get(part.parent) : undefined;
    }
    const centre: Vec3 = [
      centreOfPart[0] + datum.pose.position[0],
      centreOfPart[1] + datum.pose.position[1],
      Math.fround(centreOfPart[2] + datum.pose.position[2]),
    ];
    const samePart = construction.colliders.filter(
      (c) => c.part === datum.part && c.response === "solid",
    );
    const solid = samePart[0];
    if (
      samePart.length !== 1 ||
      solid?.response !== "solid" ||
      solid.shape.kind !== "box" ||
      !axial(solid.pose)
    )
      return refuse("MissingContact");
    const slabSize = solid.shape.size;
    const plateCentre = axes.map((i) => centreOfPart[i] + solid.pose.position[i]);
    const face: VerticalPatch = {
      min: [centre[0] + bearing.min[0], centre[1] + bearing.min[1]],
      max: [centre[0] + bearing.max[0], centre[1] + bearing.max[1]],
    };
    const back = Number(plateCentre[2]) - slabSize[2] / 2;
    const front = Number(plateCentre[2]) + slabSize[2] / 2;
    if (
      Math.fround(back) !== centre[2] ||
      slabSize[2] < 0.001 ||
      ([0, 1] as const).some(
        (i) =>
          face.min[i] < Number(plateCentre[i]) - slabSize[i] / 2 ||
          face.max[i] > Number(plateCentre[i]) + slabSize[i] / 2,
      )
    )
      return refuse("MissingContact");

    const related = new Set(
      construction.slots
        .filter((s) => s.part === datum.part && s.optical.kind === "opaque")
        .map((s) => s.id),
    );
    const proxy: VerticalPatch = {
      min: [Number(plateCentre[0]) - slabSize[0] / 2, Number(plateCentre[1]) - slabSize[1] / 2],
      max: [Number(plateCentre[0]) + slabSize[0] / 2, Number(plateCentre[1]) + slabSize[1] / 2],
    };
    const skins: Set<number>[] = [];
    for (const output of outputs) {
      const frontFaces = new Set<number>();
      const cap = new Map<number, NativeFaceTriangle[]>();
      for (const { indices, positions, surfaces } of output.geometry) {
        signal?.throwIfAborted();
        const point = (i: number): Vec3 => {
          const k = 3 * Number(indices[i]);
          return [Number(positions[k]), Number(positions[k + 1]), Number(positions[k + 2])];
        };
        for (const { slot, firstIndex, indexCount } of surfaces) {
          if (!related.has(slot)) continue;
          for (let i = firstIndex; i < firstIndex + indexCount; i += 3) {
            const a = point(i),
              b = point(i + 1),
              c = point(i + 2);
            if (a[2] !== b[2] || a[2] !== c[2] || (a[2] !== centre[2] && a[2] < front)) continue;
            const faces = cap.get(a[2]) ?? [];
            if (faces.length >= maxCoverFaces || cap.size > 8) return refuse("BudgetExceeded");
            faces.push([a, b, c]);
            cap.set(a[2], faces);
          }
        }
      }
      const coverage = coverVerticalPatch(cap.get(centre[2]) ?? [], centre[2], -1, proxy);
      if (coverage === "Budget") return refuse("BudgetExceeded");
      if (coverage !== "Covered") return refuse("MissingContact");
      for (const [z, faces] of cap) {
        if (z < front) continue;
        const cover = coverVerticalPatch(faces, z, 1, proxy);
        if (cover === "Budget") return refuse("BudgetExceeded");
        if (cover === "Covered") frontFaces.add(z);
      }
      skins.push(frontFaces);
    }
    // A loose box extending behind a thin disc is not a physical plate.
    // Require the independently measured *same part* on both sides.
    const first = skins[0];
    if (!first || ![...first].some((z) => skins.every((tier) => tier.has(z))))
      return refuse("MissingContact");
    const min: [number, number, number] = [Infinity, Infinity, Infinity];
    const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
    for (const envelope of bounds)
      for (const i of axes) {
        min[i] = Math.min(min[i], envelope.min[i]);
        max[i] = Math.max(max[i], envelope.max[i]);
      }
    if (min[2] !== centre[2]) return refuse("MissingContact");
    // Some exact solids (and the old conservative whole-article collider)
    // go beyond tessellated radial extrema. Reserve the declared envelope as
    // well at the stronger gate; no relief is allowed behind the actual seat.
    const box = placement ? construction.bounds : { min, max };
    const body: AssetBounds = {
      min: [Math.min(min[0], box.min[0]) - centre[0], Math.min(min[1], box.min[1]) - centre[1], 0],
      max: [
        Math.max(max[0], box.max[0]) - centre[0],
        Math.max(max[1], box.max[1]) - centre[1],
        Math.max(max[2], box.max[2]) - centre[2],
      ],
    };
    if (placement) {
      // In the actual seat basis the whole emitted body is the surveyed
      // convex envelope. A nonbacking proxy cannot protrude behind the rear
      // seat or outside this clearance even when the reference mesh fits.
      let remaining = 4096;
      const solid = checkPrimitivePlacement(
        parts,
        construction.colliders,
        {
          frame: placement.frame,
          scope: body,
          pose: { position: [-centre[0], -centre[1], -centre[2]], rotation: [0, 0, 0, 1] },
        },
        // Covers the native Float32/analytic construction comparison only.
        1e-7,
        () => {
          if ((remaining & 63) === 0) signal?.throwIfAborted();
          return remaining-- > 0;
        },
      );
      if (solid) {
        if (solid.kind === "RejectedAssignment") return refuse("MissingContact");
        return refuse(solid.reason === "BudgetExceeded" ? "BudgetExceeded" : "Unsupported");
      }
    }
    const witness: VerticalMountRead = {
      kind: "Witness",
      recipe: digest,
      centre,
      part: datum.part,
      window: { min: [...bearing.min], max: [...bearing.max] },
      body,
    };
    // Measure and capture both transfers before yielding for the digest. A
    // mutable caller buffer cannot change the evidence after this point.
    const actualDigest = await hashAssetRecipe(wire);
    signal?.throwIfAborted();
    return actualDigest === digest ? witness : refuse("ForeignRecipe");
  } catch (error) {
    if (error instanceof ContractFault)
      return refuse(error.code === "BudgetExceeded" ? "BudgetExceeded" : "Unsupported");
    throw error;
  }
}
