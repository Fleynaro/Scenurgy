import { hashAssetRecipe } from "./recipe";
import { validateBuiltAsset } from "./validation";
import type { AssetBounds, LocalPose } from "./construction";
import type { BuiltAsset } from "./geometry";
import type { PreparedAsset } from "./provider";
import { ContractFault } from "@scenurgy/contracts";
import type { LocalId, QualifiedSymbol, Vec2, Vec3 } from "@scenurgy/contracts";
import { covers, maxCoverFaces } from "./geometry-evidence/coverage";
import { obstructs, type Face, type Point } from "./geometry-evidence/mesh";

/** A host-chosen local seat, not a grant issued by the renderer or by a
 * piece of furniture. Offsets and clearance are metres in the datum frame. */
export interface HorizontalDatumDemand {
  readonly datum: LocalId;
  readonly contract: QualifiedSymbol;
  readonly version: number;
  readonly surfaces: readonly LocalId[];
  readonly min: Vec2;
  readonly max: Vec2;
  readonly clearance: number;
}

export type HorizontalDatumRead =
  | {
      readonly kind: "Witness";
      readonly recipe: string;
      readonly datum: LocalId;
      /** One conservative full-width window in the asset-local frame. */
      readonly prism: AssetBounds;
    }
  | {
      readonly kind: "Refused";
      readonly reason:
        | "ForeignRecipe"
        | "MissingSurface"
        | "Obstructed"
        | "BudgetExceeded"
        | "Unsupported";
    };

type Refusal = Extract<HorizontalDatumRead, { kind: "Refused" }>["reason"];
const refuse = (reason: Refusal): HorizontalDatumRead => ({ kind: "Refused", reason });
const axes = [0, 1, 2] as const;
const local = 8;
// Furniture coordinates are Float32. A common exact local dyadic chart
// allows the existing continuous strip verifier to inspect their original
// edges; geometry off this chart fails closed instead of snapping shut a gap.
const ticks = 2 ** 40;
const limits = { maxBytes: 2_500_000, maxTriangles: 4096, maxRecords: 512 };

function axial(p: LocalPose) {
  return p.rotation.every((n, i) => n === (i === 3 ? 1 : 0));
}

function boxes(construction: PreparedAsset["construction"]) {
  const parts = new Map(construction.parts.map((p) => [p.id, p]));
  const solid = new Map<LocalId, AssetBounds>();
  for (const collider of construction.colliders) {
    if (collider.response !== "solid") continue;
    if (collider.shape.kind !== "box" || solid.has(collider.part) || !axial(collider.pose)) return;
    let current = parts.get(collider.part);
    const centre = [...collider.pose.position] as [number, number, number];
    let depth = 0;
    while (current) {
      if (!axial(current.pose) || ++depth > 8) return;
      const p = current.pose.position;
      for (const i of axes) centre[i] += p[i];
      current = current.parent === undefined ? undefined : parts.get(current.parent);
    }
    const { size } = collider.shape;
    solid.set(collider.part, {
      min: [centre[0] - size[0] / 2, centre[1] - size[1] / 2, centre[2] - size[2] / 2],
      max: [centre[0] + size[0] / 2, centre[1] + size[1] / 2, centre[2] + size[2] / 2],
    });
  }
  return { parts, solid };
}

function asExact(v: number): number | undefined {
  const count = v * ticks;
  return Math.abs(v) <= local && Number.isSafeInteger(count) ? count : undefined;
}

function decode([x, y, z]: Vec3): Point | undefined {
  const a = asExact(x),
    b = asExact(y),
    c = asExact(z);
  return a === undefined || b === undefined || c === undefined ? undefined : [a, b, c];
}

function crossSection(a: Point, b: Point, c: Point): Face {
  const min: Point = [
    Math.min(a[0], b[0], c[0]),
    Math.min(a[1], b[1], c[1]),
    Math.min(a[2], b[2], c[2]),
  ];
  const max: Point = [
    Math.max(a[0], b[0], c[0]),
    Math.max(a[1], b[1], c[1]),
    Math.max(a[2], b[2], c[2]),
  ];
  // The shared planar reader uses only the normal's sign. Products of the
  // finer ticks are not exact binary64 integers, so retain exact winding.
  const y = BigInt(b[2] - a[2]) * BigInt(c[0] - a[0]) - BigInt(b[0] - a[0]) * BigInt(c[2] - a[2]);
  return { points: [a, b, c], min, max, normal: [0, y > 0n ? 1 : y < 0n ? -1 : 0, 0] };
}

function intersectsXZ(min: Vec3, max: Vec3, a: Vec3, b: Vec3) {
  return max[0] >= a[0] && min[0] <= b[0] && max[2] >= a[2] && min[2] <= b[2];
}

/** Match a stable root datum, real rigid stock, full continuous upward
 * coverage, and empty required volume in two independent emitted tiers.
 * @param prepared - Pinned provider recipe for the actual asset, not a bounds proxy.
 * @param outputs - Native LOD 1 followed by native LOD 2 of this same recipe.
 * @param demand - Receiver's exact part membership and full metric window.
 * @returns Read-only geometric evidence. This does not certify weight,
 * support beneath the donor, world placement, or authority to add an object. */
export async function readHorizontalDatum(
  prepared: PreparedAsset,
  outputs: readonly [BuiltAsset, BuiltAsset],
  demand: HorizontalDatumDemand,
): Promise<HorizontalDatumRead> {
  const { digest, ...recipe } = prepared;
  if (
    outputs[0].level !== 1 ||
    outputs[1].level !== 2 ||
    outputs[0].recipe !== digest ||
    outputs[1].recipe !== digest
  )
    return refuse("ForeignRecipe");
  const wanted = new Set(demand.surfaces);
  if (
    wanted.size < 1 ||
    wanted.size > 8 ||
    wanted.size !== demand.surfaces.length ||
    ![...demand.min, ...demand.max].every((v) => Number.isFinite(v) && Math.abs(v) <= 2) ||
    !(
      demand.min[0] < demand.max[0] &&
      demand.min[1] < demand.max[1] &&
      demand.min[0] <= 0 &&
      demand.max[0] >= 0 &&
      demand.min[1] <= 0 &&
      demand.max[1] >= 0 &&
      demand.clearance > 0 &&
      demand.clearance <= 2
    )
  )
    return refuse("Unsupported");
  try {
    if ((await hashAssetRecipe(recipe)) !== digest) return refuse("ForeignRecipe");
    for (const output of outputs) validateBuiltAsset(prepared, output, limits);
  } catch (error) {
    if (error instanceof ContractFault)
      return refuse(error.code === "BudgetExceeded" ? "BudgetExceeded" : "Unsupported");
    throw error;
  }
  const { construction } = prepared,
    datum = construction.attachments.find(({ id }) => id === demand.datum),
    body = boxes(construction);
  if (
    !body ||
    !datum ||
    construction.body.kind !== "static" ||
    datum.version !== demand.version ||
    datum.contract !== demand.contract ||
    !axial(datum.pose)
  )
    return refuse("Unsupported");
  const root = body.parts.get(datum.part);
  if (
    !root ||
    root.parent !== undefined ||
    !axial(root.pose) ||
    root.pose.position.some((v) => v !== 0) ||
    outputs.some(({ level }) => {
      const lod = construction.lods[level];
      return (
        !lod?.ports.includes(datum.id) || [...wanted].some((part) => !lod.exactParts.includes(part))
      );
    })
  )
    return refuse("Unsupported");
  const [x, y, z] = datum.pose.position;
  // The nominated measured plane must equal the datum's emitted Float32
  // coordinate. Attachment tolerance is not license to leave an air gap.
  const floor = Math.fround(y),
    plane = asExact(floor);
  if (plane === undefined || Math.abs(x) > local - 2 || Math.abs(z) > local - 2)
    return refuse("Unsupported");
  const low: Point = [
    Math.floor((x + demand.min[0]) * ticks),
    plane,
    Math.floor((z + demand.min[1]) * ticks),
  ];
  const high: Point = [
    Math.ceil((x + demand.max[0]) * ticks),
    Math.ceil((floor + demand.clearance) * ticks),
    Math.ceil((z + demand.max[1]) * ticks),
  ];
  if (axes.some((i) => low[i] >= high[i] || high[i] > local * ticks)) return refuse("Unsupported");
  const metres = ([a, b, c]: Point): Vec3 => [a / ticks, b / ticks, c / ticks];
  const min = metres(low),
    max = metres(high);
  for (const part of wanted) {
    const box = body.solid.get(part);
    if (!box || Math.fround(box.max[1]) !== floor || box.min[1] >= box.max[1])
      return refuse("MissingSurface");
  }
  for (const [part, box] of body.solid) {
    // A second body completely enclosing this window has no necessary
    // triangle inside it. Check the actual SDK static collider as well as
    // the indexed optical obstruction test below; only the seated top is exempt.
    if (
      !wanted.has(part) &&
      intersectsXZ(box.min, box.max, min, max) &&
      box.max[1] > min[1] &&
      box.min[1] < max[1]
    )
      return refuse("Obstructed");
  }
  const slots = new Map(construction.slots.map((s) => [s.id, s.part]));
  const rect = {
    normal: 1,
    sign: 1,
    plane,
    u: 0,
    v: 2,
    u0: low[0],
    u1: high[0],
    v0: low[2],
    v1: high[2],
  } as const;
  for (const { geometry } of outputs) {
    const tally: Face[] = [];
    for (const { positions, indices, surfaces } of geometry) {
      const point = (i: number): Vec3 => {
        // Index/vertex cardinality and finiteness were validated above.
        const k = Number(indices[i]) * 3;
        return [Number(positions[k]), Number(positions[k + 1]), Number(positions[k + 2])];
      };
      for (const { firstIndex, indexCount, slot } of surfaces) {
        const part = slots.get(slot);
        const bearing = part !== undefined && wanted.has(part) ? body.solid.get(part) : undefined;
        for (let i = firstIndex; i < firstIndex + indexCount; i += 3) {
          const a = point(i),
            b = point(i + 1),
            c = point(i + 2),
            bottom = Math.min(a[1], b[1], c[1]),
            top = Math.max(a[1], b[1], c[1]);
          const base = bearing && bottom === floor && top === floor;
          if (
            !(base || (top > min[1] && bottom < max[1])) ||
            Math.max(a[0], b[0], c[0]) < min[0] ||
            Math.min(a[0], b[0], c[0]) > max[0] ||
            Math.max(a[2], b[2], c[2]) < min[2] ||
            Math.min(a[2], b[2], c[2]) > max[2]
          )
            continue;
          const p = decode(a),
            q = decode(b),
            r = decode(c);
          if (!p || !q || !r) return refuse("Unsupported");
          const face = crossSection(p, q, r);
          if (base && face.normal[1] > 0) {
            // The selected emitted top may not hang beyond the rigid body's
            // actual conservative section. A slot name alone is not support.
            for (const axis of [0, 2] as const)
              if (
                Math.min(a[axis], b[axis], c[axis]) < Math.fround(bearing.min[axis]) ||
                Math.max(a[axis], b[axis], c[axis]) > Math.fround(bearing.max[axis])
              )
                return refuse("MissingSurface");
            if (tally.length >= maxCoverFaces) return refuse("BudgetExceeded");
            tally.push(face);
          } else if (obstructs(face, { min: low, max: high, omitUpperX: false }))
            return refuse("Obstructed");
        }
      }
    }
    const coverage = covers(tally, rect);
    if (coverage !== "Covered")
      return refuse(coverage === "Budget" ? "BudgetExceeded" : "MissingSurface");
  }
  return { kind: "Witness", datum: datum.id, recipe: digest, prism: { min, max } };
}
