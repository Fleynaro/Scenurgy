import { bindHumanoidSkeleton } from "@scenurgy/characters-pack/skeleton";
import { previewClips } from "@scenurgy/animations-pack/clips";
import {
  euler,
  inverse,
  multiply,
  compileGait,
  Kinematics,
} from "@scenurgy/animations-pack/kinematics";
import {
  rotateVector,
  type RigJoint,
  type MotionQuat as Q,
  type MotionVec as V,
  type MotionClip,
  type JointTrack,
} from "@scenurgy/asset-sdk";
import { binds, boneNames } from "./geometry";
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const minus = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: V, n: number): V => [a[0] * n, a[1] * n, a[2] * n];
const mix = (a: V, b: V, w: number): V => add(a, mul(minus(b, a), w));
const base: Record<string, string> = {
  model_root: "hips",
  Motion: "hips",
  pelvis: "hips",
  lower_lumbar: "spine",
  upper_lumbar: "lumbar",
  thoracic: "chest",
  cervical: "neck",
  cranium: "head",
};
const suffix: Record<string, string> = {
  clavical: "Shoulder",
  humerus: "UpperArm",
  humerusX: "UpperArmRoll",
  radius: "Forearm",
  radiusX: "ForearmRoll",
  hand: "Hand",
  femurYZ: "Thigh",
  femurX: "ThighRoll",
  tibia: "Shin",
  talus: "Foot",
  _d1_j1: "Thumb1",
  _d1_j2: "Thumb2",
  _d2_j1: "Index1",
  _d2_j2: "Index2",
  _d4_j1: "Ring1",
  _d4_j2: "Ring2",
  hang_tag_bone: "Hand",
  tail: "Thigh",
};
/** Original bone identifiers are translated only at this source-data boundary.
 * The renderer and animation library see exactly the public native palette. */
export function jointName(id: string): string {
  if (base[id]) return base[id]!;
  const side = id[0] === "l" ? "left" : id[0] === "r" ? "right" : "",
    rest = id.slice(1);
  if (side && suffix[rest]) return side + suffix[rest];
  if (
    ["face", "ceyebrow", "jaw", "lblip2", "leye", "rblip2", "ltlip2", "rtlip2", "reye"].includes(id)
  )
    return "head";
  throw Error("Unknown input bone " + id);
}
/** A turning-in-place preview using the engine's *existing* gait path and IK
 * solver. Two alternating sole anchors describe the turn, not a spin attached
 * to the root. Sample the middle cycle to keep both bookend plants well-defined. */
function turnCycle(joints: readonly RigJoint[], scale: number): MotionClip {
  const duration = 4,
    steps = 64,
    solver = new Kinematics({ joints, channels: [] });
  const path = compileGait(3 * duration, (time) => ({
    speed: 0,
    cadence: 2,
    width: 0.26 * scale,
    lift: 0.065 * scale,
    stance: 0.62,
    swing: 0.06,
    heading: 0.83 * Math.sin((time / duration) * Math.PI * 2),
  }));
  const frames = Array.from({ length: steps }, (_, i) => {
    const t = duration * (1 + i / steps);
    return solver.solve({ time: t, tracks: [{ kind: "gait", id: "turning", gait: path(t) }] });
  });
  const tracks: JointTrack[] = [];
  for (const [i, j] of joints.entries()) {
    if (
      j.parent >= 0 &&
      !frames.some((f) => f.rotations[i]!.slice(0, 3).some((k) => Math.abs(k) > 1e-8))
    )
      continue;
    const rotations = new Float32Array(4 * (steps + 1)),
      translations = j.parent < 0 ? new Float32Array(3 * (steps + 1)) : undefined;
    for (let k = 0; k <= steps; k++) {
      const frame = frames[k % steps]!;
      rotations.set(frame.rotations[i]!, k * 4);
      translations?.set(frame.translations[i]!, k * 3);
    }
    tracks.push({ joint: i, rotations, ...(translations ? { translations } : {}) });
  }
  return { id: "turn", label: "Step turn", duration, tracks };
}

/** Construct fit and clips once per generated actor height.
 * @param scale - Positive stature ratio relative to the 1.82 m authored source.
 * @returns The native joint order, retargeted clips and source influence lookup. */
export function fittedRig(scale: number) {
  const anchors = new Map<string, V>();
  for (const [name, v] of Object.entries(binds))
    if (!anchors.has(jointName(name))) anchors.set(jointName(name), v);
  // Several display-only helpers share a semantic role; the actual structural
  // pivot, not the first helper encountered, always establishes the bind.
  for (const [n, b] of Object.entries(base))
    if (!["model_root", "Motion"].includes(n)) anchors.set(b, binds[n]!);
  anchors.set("cervical", mix(binds.cervical!, binds.cranium!, 0.59));
  for (const [prefix, s, sign] of [
    ["l", "left", 1],
    ["r", "right", -1],
  ] as const) {
    for (const [from, to] of Object.entries(suffix))
      if (!["hang_tag_bone", "tail"].includes(from) && binds[prefix + from])
        anchors.set(s + to, binds[prefix + from]!);
    const get = (id: string) => anchors.get(s + id)!;
    anchors.set(s + "ShinRoll", mix(get("Shin"), get("Foot"), 0.5));
    anchors.set(s + "Toes", add(get("Foot"), [sign * 0.012, -0.066, 0.127]));
    for (const step of [1, 2]) {
      anchors.set(s + "Middle" + step, mix(get("Index" + step), get("Ring" + step), 0.5));
      anchors.set(s + "Little" + step, add(get("Ring" + step), [0, 0.007, -0.017]));
    }
    for (const finger of ["Thumb", "Index", "Middle", "Ring", "Little"])
      anchors.set(s + finger + "3", mix(get(finger + "1"), get(finger + "2"), 1.57));
  }
  const joints = bindHumanoidSkeleton((id) => {
    const p = anchors.get(id);
    if (!p) throw Error("No datum " + id);
    return mul(p, scale);
  });
  const iy = new Map(joints.map((j, i) => [j.id, i]));
  const pos = (s: string) => joints[iy.get(s)!]!.at;
  const identity: Q = [0, 0, 0, 1],
    restore: Q[] = joints.map(() => identity);
  for (const [s, sign] of [
    ["left", 1],
    ["right", -1],
  ] as const) {
    const cran = (from: string, to: string, want: number) => {
      const a = pos(s + from),
        b = pos(s + to);
      return sign * (want - Math.atan2(Math.abs(a[0] - b[0]), a[1] - b[1]));
    };
    const upper = cran("UpperArm", "Forearm", 0.22),
      fore = cran("Forearm", "Hand", 0.16),
      thigh = cran("Thigh", "Shin", 0.075),
      shin = cran("Shin", "Foot", 0.045);
    for (const [i, j] of joints.entries())
      if (j.id.startsWith(s)) {
        const role = j.id.slice(s.length);
        let z = 0;
        if (role.startsWith("UpperArm")) z = upper;
        else if (
          role.startsWith("Forearm") ||
          role === "Hand" ||
          /^(Thumb|Index|Middle|Ring|Little)/.test(role)
        )
          z = fore;
        else if (role.startsWith("Thigh")) z = thigh;
        else if (role.startsWith("Shin")) z = shin;
        else if (role === "Foot" || role === "Toes") z = shin;
        restore[i] = euler([0, 0, z]);
      }
  }
  const relaxed: RigJoint[] = [];
  for (const j of joints) {
    const same =
      j.parent < 0
        ? j.at
        : add(
            relaxed[j.parent]!.at,
            rotateVector(minus(j.at, joints[j.parent]!.at), restore[j.parent]!),
          );
    relaxed.push({ ...j, at: same });
  }
  // The reference A stance is the actual default bind. Retarget shared clips in
  // quaternion space: qLocal'=Fparent^-1 · qLocal · Fchild. This preserves the
  // regular gait without a second mesh, static arm splay or foreign animation.
  // The structural ankle pivot is not the bottom of the curved sole. The independently posed boots stand 7.5 mm above this datum after relaxation.
  const heel = pos("leftFoot")[1] - relaxed[iy.get("leftFoot")!]!.at[1] - 0.0075 * scale;
  const clips = [...previewClips(relaxed, false, 0.245 * scale), turnCycle(relaxed, scale)].map(
    (clip): MotionClip => {
      const prev = new Map(clip.tracks.map((t) => [t.joint, t])),
        tracks: JointTrack[] = [];
      for (const [i, j] of joints.entries()) {
        const p = j.parent < 0 ? identity : restore[j.parent]!,
          c = restore[i]!,
          t = prev.get(i);
        if (!t && p.every((e, k) => e === c[k]) && j.parent >= 0) continue;
        const count = t ? t.rotations.length / 4 : 2,
          r = new Float32Array(count * 4),
          trans = j.parent < 0 ? new Float32Array(count * 3) : t?.translations;
        for (let k = 0; k < count; k++) {
          let q: Q = t
            ? [
                t.rotations[4 * k]!,
                t.rotations[4 * k + 1]!,
                t.rotations[4 * k + 2]!,
                t.rotations[4 * k + 3]!,
              ]
            : identity;
          // The closed bicep and gauntlet have a smaller mechanical elbow envelope than a shirt.
          // Retain the timing and flex modulation of the common runner; do not freeze the joint at a limit.
          if (clip.id === "run" && j.id.endsWith("Forearm")) {
            const half = Math.acos(Math.max(-1, Math.min(1, q[3]))),
              sine = Math.sin(half);
            if (sine > 1e-6) {
              const bounded = half * 0.62,
                ratio = Math.sin(bounded) / sine;
              q = [q[0] * ratio, q[1] * ratio, q[2] * ratio, Math.cos(bounded)];
            }
          }
          r.set(multiply(multiply(inverse(p), q), c), k * 4);
          if (j.parent < 0 && trans)
            for (let ax = 0; ax < 3; ax++)
              trans[k * 3 + ax] = (t?.translations?.[k * 3 + ax] ?? 0) + (ax === 1 ? heel : 0);
        }
        tracks.push({ joint: i, rotations: r, ...(trans ? { translations: trans } : {}) });
      }
      return { ...clip, tracks };
    },
  );
  const lut = boneNames.map((n) => iy.get(jointName(n))!);
  return { joints, clips, lut, names: iy };
}
