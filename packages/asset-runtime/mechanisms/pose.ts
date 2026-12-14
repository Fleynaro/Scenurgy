import type { MechanismOutput, MechanismVector } from "@scenurgy/asset-sdk/mechanisms";

export type MechanismRotation = readonly [number, number, number, number];
export type MechanismLinear = readonly [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

export interface MechanismPose {
  readonly part: string;
  readonly translation: MechanismVector;
  readonly rotation: MechanismRotation;
  /** General model-space linear delta (row-major); when present it replaces
   * rotation, not augments it. Normals use the inverse transpose. */
  readonly linear?: MechanismLinear;
}

interface Transform {
  readonly t: MechanismVector;
  readonly q: MechanismRotation;
  readonly m: MechanismLinear;
  readonly scaled: boolean;
}

const origin: MechanismVector = [0, 0, 0];
const noRotation: MechanismRotation = [0, 0, 0, 1];
const noLinear: MechanismLinear = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const identity: Transform = {
  t: origin,
  q: noRotation,
  m: noLinear,
  scaled: false,
};

function point(m: MechanismLinear, [x, y, z]: MechanismVector): MechanismVector {
  const [a, b, c, d, e, f, g, h, i] = m;
  return [a * x + b * y + c * z, d * x + e * y + f * z, g * x + h * y + i * z];
}

function multiply(
  a: MechanismLinear,
  [b, c, d, e, f, g, h, i, j]: MechanismLinear,
): MechanismLinear {
  const [x, u, v] = point(a, [b, e, h]);
  const [y, w, r] = point(a, [c, f, i]);
  const [z, s, t] = point(a, [d, g, j]);
  return [x, y, z, u, w, s, v, r, t];
}

function add([a, b, c]: MechanismVector, [x, y, z]: MechanismVector): MechanismVector {
  return [a + x, b + y, c + z];
}

function opposite([x, y, z]: MechanismVector): MechanismVector {
  return [-x, -y, -z];
}

function compose(a: Transform, b: Transform): Transform {
  const [x, y, z, w] = a.q;
  const [r, s, t, u] = b.q;
  return {
    t: add(point(a.m, b.t), a.t),
    m: multiply(a.m, b.m),
    q: [
      w * r + x * u + y * t - z * s,
      w * s - x * t + y * u + z * r,
      w * t + x * s - y * r + z * u,
      w * u - x * r - y * s - z * t,
    ],
    scaled: a.scaled || b.scaled,
  };
}

/** Relative travel of one output. The rest pose in model space is at this
 * fraction of the output, not the unphased control fraction. Collision sweep
 * admission must use the very same basis as rendering and fixed-tick poses. */
export function mechanismOutputFraction(output: MechanismOutput, fraction: number): number {
  if (!output.phase) return fraction;
  const [start, end] = output.phase;
  return Math.max(0, Math.min(1, (fraction - start) / (end - start)));
}

/** Evaluate the same model frame at the two endpoints without deriving an
 * inverse from an already multiplied, possibly ill-conditioned matrix. */
function operation(output: MechanismOutput, fraction: number, inverse: boolean): Transform {
  fraction = mechanismOutputFraction(output, fraction);
  const sign = inverse ? -1 : 1;
  if (output.kind === "translate") {
    const [x, y, z] = output.delta;
    return {
      ...identity,
      t: [x * fraction * sign, y * fraction * sign, z * fraction * sign],
    };
  }
  const length = Math.hypot(...output.axis);
  const x = output.axis[0] / length;
  const y = output.axis[1] / length;
  const z = output.axis[2] / length;
  if (output.kind === "axialScale") {
    const scale = (1 - fraction) * output.initialScale + fraction * output.finalScale;
    const k = (inverse ? 1 / scale : scale) - 1;
    const m: MechanismLinear = [
      1 + k * x * x,
      k * x * y,
      k * x * z,
      k * y * x,
      1 + k * y * y,
      k * y * z,
      k * z * x,
      k * z * y,
      1 + k * z * z,
    ];
    return {
      t: add(output.anchor, opposite(point(m, output.anchor))),
      m,
      q: noRotation,
      scaled: true,
    };
  }
  const angle = output.radians * fraction * sign;
  const sine = Math.sin(angle);
  const cosine = Math.cos(angle);
  const k = 1 - cosine;
  const m: MechanismLinear = [
    cosine + k * x * x,
    k * x * y - sine * z,
    k * x * z + sine * y,
    k * y * x + sine * z,
    cosine + k * y * y,
    k * y * z - sine * x,
    k * z * x - sine * y,
    k * z * y + sine * x,
    cosine + k * z * z,
  ];
  const halfSine = Math.sin(angle / 2);
  return {
    t: add(output.pivot, opposite(point(m, output.pivot))),
    m,
    q: [x * halfSine, y * halfSine, z * halfSine, Math.cos(angle / 2)],
    scaled: false,
  };
}

/** Compile one exact owner once, keeping author order. The initial inverse
 * is shared by every sample, giving T(f)·inverse(T(initial)). */
export function compileMechanismPart(
  part: string,
  operations: readonly MechanismOutput[],
  initial: number,
): (fraction: number) => MechanismPose {
  // Structured cloning is setup-only and prevents mutation of vectors retained
  // by a provider or UI from changing a running object's replay.
  const frozenOperations = structuredClone(operations);
  let inverse = identity;
  for (const output of frozenOperations)
    inverse = compose(inverse, operation(output, initial, true));
  const initialPose: MechanismPose = Object.freeze({
    part,
    translation: Object.freeze([0, 0, 0] as const),
    rotation: Object.freeze([0, 0, 0, 1] as const),
  });
  let last = initial;
  let cached = initialPose;
  return (fraction) => {
    if (fraction === last) return cached;
    last = fraction;
    if (fraction === initial) {
      cached = initialPose;
    } else {
      let live = inverse;
      for (const output of frozenOperations)
        live = compose(operation(output, fraction, false), live);
      cached = Object.freeze({
        part,
        translation: Object.freeze(live.t),
        rotation: Object.freeze(live.q),
        ...(live.scaled ? { linear: Object.freeze(live.m) } : {}),
      });
    }
    return cached;
  };
}

function sameVector(left: MechanismVector, right: MechanismVector): boolean {
  return (
    Object.is(left[0], right[0]) && Object.is(left[1], right[1]) && Object.is(left[2], right[2])
  );
}

// Compare the actual values used by operation(), not references (recipes
// survive structured cloning) or rounded string keys. Keep signed zero,
// phase placement and order intact. Scales always take the original path.
function sameRigidChain(
  left: readonly MechanismOutput[],
  right: readonly MechanismOutput[],
): boolean {
  if (left.length !== right.length || left.length < 2) return false;
  return left.every((a, index) => {
    const b = right[index];
    if (!b || !Object.is(a.phase?.[0], b.phase?.[0]) || !Object.is(a.phase?.[1], b.phase?.[1]))
      return false;
    if (a.kind === "translate") return b.kind === "translate" && sameVector(a.delta, b.delta);
    return (
      a.kind === "hinge" &&
      b.kind === "hinge" &&
      sameVector(a.axis, b.axis) &&
      sameVector(a.pivot, b.pivot) &&
      Object.is(a.radians, b.radians)
    );
  });
}

type Sample = (fraction: number) => MechanismPose;

/** Compile one control in source order. Contiguous owners with identical
 * compound rigid strokes (runner segments, mounted accessories) may reuse
 * the same matrix evaluation. The leader's cached vectors are immutable;
 * each follower still has its own frozen pose, part id and bind identity.
 * Nothing crosses a control or instance boundary. Comparing only neighbours
 * keeps setup linear even if all N chains differ only at the final element.
 * @param owners - Prevalidated outputs by semantic part, in first-seen order.
 * @param initial - Bind fraction of this control, never a shared timeline.
 */
export function compileMechanismParts(
  owners: ReadonlyMap<string, readonly MechanismOutput[]>,
  initial: number,
): readonly Sample[] {
  let previous: readonly MechanismOutput[] | undefined;
  let shared: Sample | undefined;
  return Array.from(owners, ([part, operations]): Sample => {
    if (!previous || !shared || !sameRigidChain(previous, operations)) {
      previous = operations;
      shared = compileMechanismPart(part, operations, initial);
      return shared;
    }
    // Capture this group's leader rather than the mutable iteration slot.
    const leader = shared;
    const sample = (at: number): MechanismPose => Object.freeze({ ...leader(at), part });
    const bind = sample(initial);
    let last = initial;
    let cached = bind;
    return (fraction) => {
      if (last !== fraction) {
        last = fraction;
        cached = fraction === initial ? bind : sample(fraction);
      }
      return cached;
    };
  });
}
