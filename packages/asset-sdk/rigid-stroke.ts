import type { MechanismOutput, MechanismVector } from "./mechanisms";

type V = MechanismVector;
type Mutable = [number, number, number];
type Extent = { min: Mutable; max: Mutable };
type Rigid = Exclude<MechanismOutput, { kind: "axialScale" }>;
const dimensions = [0, 1, 2] as const;
const turn = Math.PI * 2;

/** Maps a point in the *authored bind pose* to its complete travel envelope
 * in the same frame. No output mesh, renderer, tick rate or pose cache needed. */
export type RigidStroke = (point: V) => { readonly min: V; readonly max: V };

interface Step {
  /** Undo just the portion already present in the manufactured geometry. */
  readonly undo: (point: Mutable) => void;
  /** Apply the entire step, retaining interior extrema as well as endpoints. */
  readonly sweep: (point: Mutable, bounds: Extent) => void;
}

/** A signed arc visits a stationary angle if one of its 2π translates
 * lands inside that arc. This handles reversed hinges and multiple turns. */
function crosses(a: number, lo: number, hi: number) {
  return a + turn * Math.ceil((lo - a) / turn) <= hi;
}

function segment(operation: Rigid, initial: number): Step {
  const [start, end] = operation.phase ?? [0, 1];
  const fraction = Math.max(0, Math.min(1, (initial - start) / (end - start)));
  if (operation.kind === "translate") {
    const delta: V = [...operation.delta];
    return {
      undo(point) {
        for (const i of dimensions) point[i] -= delta[i] * fraction;
      },
      sweep(point, bounds) {
        // A straight segment has no interior coordinate extrema.
        for (const i of dimensions) {
          point[i] += delta[i];
          bounds.min[i] = Math.min(bounds.min[i], point[i]);
          bounds.max[i] = Math.max(bounds.max[i], point[i]);
        }
      },
    };
  }
  // The scalar length of a hinge axis is not physical. Normalise the
  // provider's vector exactly as the pose evaluator does, not once per vertex.
  const length = Math.hypot(...operation.axis);
  const unit: V = [
    operation.axis[0] / length,
    operation.axis[1] / length,
    operation.axis[2] / length,
  ];
  const [u, v, w] = unit;
  const [px, py, pz] = operation.pivot;
  const angle = operation.radians;
  const lo = Math.min(0, angle),
    hi = Math.max(0, angle);
  const cos = Math.cos(angle),
    sin = Math.sin(angle);
  const undoCos = Math.cos(-angle * fraction),
    undoSin = Math.sin(-angle * fraction);
  function rotate(p: Mutable, c: number, s: number, bounds?: Extent) {
    const x = p[0] - px,
      y = p[1] - py,
      z = p[2] - pz;
    const dot = u * x + v * y + w * z;
    // Rodrigues: each coordinate traces origin + r cos(t) + b sin(t).
    // Only the two stationary angles and the two ends can be extrema.
    const radial: V = [x - u * dot, y - v * dot, z - w * dot];
    const tangent: V = [v * z - w * y, w * x - u * z, u * y - v * x];
    for (const i of dimensions) {
      const r = radial[i],
        b = tangent[i],
        origin = p[i] - r;
      p[i] = origin + r * c + b * s;
      if (!bounds) continue;
      const peak = Math.atan2(b, r),
        radius = Math.hypot(r, b);
      bounds.min[i] = Math.min(
        bounds.min[i],
        p[i],
        crosses(peak + Math.PI, lo, hi) ? origin - radius : Infinity,
      );
      bounds.max[i] = Math.max(
        bounds.max[i],
        p[i],
        crosses(peak, lo, hi) ? origin + radius : -Infinity,
      );
    }
  }
  return {
    undo(point) {
      if (fraction > 0) rotate(point, undoCos, undoSin);
    },
    sweep(point, bounds) {
      rotate(point, cos, sin, bounds);
    },
  };
}

/**
 * Compile one validated owner's ordered rigid stroke. Adjacent phases may
 * share an endpoint or have a dwell between them. Overlapping operations are
 * not piecewise rigid arcs: reject rather than using a sampled approximation.
 * @param outputs - One semantic part in the order authored by its controller.
 * @param initial - Normalized fraction already present in the source vertices.
 * @returns Reusable exact-in-real-arithmetic point envelope; undefined for
 * non-rigid, unordered or mixed-owner input, never a false clearance claim.
 */
export function compileRigidStroke(
  outputs: readonly MechanismOutput[],
  initial: number,
): RigidStroke | undefined {
  const first = outputs[0];
  if (!first || outputs.length > 8 || !Number.isFinite(initial) || initial < 0 || initial > 1)
    return;
  let previous = 0;
  const steps: Step[] = [];
  for (const output of outputs) {
    const [start, end] = output.phase ?? [0, 1];
    if (
      output.part !== first.part ||
      output.kind === "axialScale" ||
      !(start >= previous && start < end && end <= 1)
    )
      return;
    if (
      output.kind === "hinge"
        ? !Number.isFinite(output.radians) ||
          !output.pivot.every(Number.isFinite) ||
          !output.axis.every(Number.isFinite) ||
          !(Math.hypot(...output.axis) > 1e-10)
        : !output.delta.every(Number.isFinite)
    )
      return;
    previous = end;
    steps.push(segment(output, initial));
  }
  const reverse = [...steps].reverse();
  return (point) => {
    const p: Mutable = [...point];
    // The rendered point already includes T(initial). Undo the composed
    // prefix in reverse order before traversing each phase in forward order.
    for (const step of reverse) step.undo(p);
    const bounds: Extent = { min: [...p], max: [...p] };
    for (const step of steps) step.sweep(p, bounds);
    return bounds;
  };
}
