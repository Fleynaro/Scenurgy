import { contactCalibration, type SoleProfile } from "./sole";
import type { AssetRig, MotionClip } from "@scenurgy/asset-sdk";
import { clipCatalog, donors } from "./catalog.generated";
import {
  arc,
  identity,
  inverse,
  minus,
  mul,
  unit,
  yaw,
  rotate,
  type XYZ,
  type XYZW,
} from "./rotation";

export type Clip = (typeof clipCatalog)[number];
export type ClipId = Clip["id"];
export { clipCatalog as importedClips };

export interface RetargetOptions {
  /** Apply captured travel only in a dedicated preview, never on a simulation body. */
  readonly travel?: "in-place" | "preview";
  /** External yaw can be driven by game steering; then remove captured heading from the palette. */
  readonly facing?: "authored" | "controller";
  /** Optional character-local, baked stance calibration using this actual model skin. */
  readonly ground?: SoleProfile;
}

export interface ImportedMotion {
  readonly descriptor: Clip;
  /** Immutable palette identity; do not mix poses built from different sculpts. */
  readonly palette: AssetRig["joints"];
  readonly clip: MotionClip;
  /** Donor contact hint, never a target-side collision/IK result. */
  readonly donorContact: (time: number) => readonly ("left" | "right")[];
  /** Root displacement in retargeted metres, as data only. Not added to an actor. */
  readonly trajectory: (time: number) => XYZ;
  readonly donorSupport: (time: number) => readonly [number, number];
  /** Added only by optional local stance calibration, never movement authority. */
  readonly calibratedLift: (time: number) => number;
}

const lookups = new Map<string, Clip>(clipCatalog.map((clip) => [clip.id, clip]));
type Packed = Readonly<Record<string, string>>;
type Staging = {
  readonly data: DataView;
  readonly m: number;
  readonly n: number;
};
const cache = new Map<ClipId, Promise<Staging>>();
const pack: Readonly<Record<Clip["source"], () => Promise<{ default: Packed }>>> = {
  accad: () => import("./accad.generated"),
  quaternius: () => import("./quaternius.generated"),
};

/** Load the exact selected offline sample stream. The short catalog never loads
 * either source array. A rejected load is not retained in the cache. */
function load(meta: Clip): Promise<Staging> {
  let pending = cache.get(meta.id);
  if (!pending) {
    pending = pack[meta.source]().then(({ default: data }) => {
      const encoded = data[meta.id];
      if (!encoded) throw new RangeError("Missing frozen motion samples: " + meta.id);
      const binary = globalThis.atob(encoded);
      const m = donors[meta.source].roles.length;
      const n = meta.frames;
      if (binary.length !== n * (m * 8 + 11))
        throw new RangeError("Misaligned frozen motion: " + meta.id);
      const buffer = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) buffer[i] = binary.charCodeAt(i);
      return { data: new DataView(buffer.buffer), n, m };
    });
    cache.set(meta.id, pending);
    void pending.catch(() => cache.delete(meta.id));
  }
  return pending;
}

const aim = new Map<string, string>([
  ["hips", "spine"],
  ["spine", "lumbar"],
  ["lumbar", "chest"],
  ["chest", "neck"],
  ["neck", "head"],
]);
for (const side of ["left", "right"]) {
  for (const [a, b] of [
    ["Shoulder", "UpperArm"],
    ["UpperArm", "Forearm"],
    ["Forearm", "Hand"],
    ["Hand", "Middle1"],
    ["Thigh", "Shin"],
    ["Shin", "Foot"],
    ["Foot", "Toes"],
  ] as const) {
    aim.set(side + a, side + b);
  }
  for (const digit of ["Thumb", "Index", "Middle", "Ring", "Little"])
    for (const [a, b] of [
      ["1", "2"],
      ["2", "3"],
    ] as const)
      aim.set(side + digit + a, side + digit + b);
}

/** Existing mounts retain meter-scale offsets. Every actor gets a correction
 * computed from its actual sculpted joints; no donor body sizes or vertices
 * overwrite the target. Unmapped twist/finger helpers inherit their parent. */
export async function retargetImported(
  rig: AssetRig,
  id: string,
  { travel = "in-place", facing = "authored", ground }: RetargetOptions = {},
): Promise<ImportedMotion> {
  const descriptor = lookups.get(id);
  if (!descriptor) throw new RangeError("Unknown imported motion: " + id);
  const donor = donors[descriptor.source];
  const byRole = new Map<string, number>(donor.roles.map((name, i) => [name, i]));
  const byJoint = new Map(rig.joints.map((joint, i) => [joint.id, i]));
  if (
    byJoint.size !== rig.joints.length ||
    donor.roles.slice(0, 22).some((role) => !byJoint.has(role)) ||
    rig.joints[0]?.id !== "hips" ||
    rig.joints[0].parent !== -1
  )
    throw new RangeError("Imported motion needs the full Scenurgy humanoid palette");
  if (ground && ground.palette !== rig.joints) throw new RangeError("Foreign sole profile");
  const { data, n, m } = await load(descriptor);
  const stature = rig.stature ?? (rig.joints[byJoint.get("head") ?? -1]?.at[1] ?? 0) + 0.14;
  if (!Number.isFinite(stature) || stature <= 0)
    throw new RangeError("Imported motion needs a finite stature");
  const scale = stature / donor.stature;
  const bind: XYZW[] = [];
  const indices: (number | undefined)[] = [];
  // The desired global deformation is donor animated × inverse donor
  // neutral × target-to-donor minimal arc. The inverse of the actual
  // retargeted parent converts it back to a deformation in local space.
  for (const [i, joint] of rig.joints.entries()) {
    if (joint.parent >= i || joint.parent < (i === 0 ? -1 : 0))
      throw new RangeError("Motion palette is not parent first");
    const role = byRole.get(joint.id);
    indices.push(role);
    const axis = role === undefined ? undefined : donor.axes[role];
    const child = rig.joints[byJoint.get(aim.get(joint.id) ?? "") ?? -1];
    const ownAxis = child
      ? minus(child.at, joint.at)
      : joint.id.endsWith("Toes")
        ? ([0, 0, 1] as const)
        : undefined;
    bind.push(axis && ownAxis ? arc(ownAxis, axis) : (bind[joint.parent] ?? identity));
  }
  const qBytes = n * m * 8;
  const rootYaw = qBytes + n * 6;
  const contactStart = rootYaw + n * 2;
  const supportStart = contactStart + n;
  const support: [number, number][] = Array.from({ length: n }, (_, i) => [
    data.getUint8(supportStart + i * 2) / 255,
    data.getUint8(supportStart + i * 2 + 1) / 255,
  ]);
  const errors: [number, number][] = [];
  const rootAt = (i: number): XYZ => {
    const k = qBytes + i * 6;
    const m = 0.001 * scale;
    return [
      data.getInt16(k, true) * m,
      data.getInt16(k + 2, true) * m,
      data.getInt16(k + 4, true) * m,
    ];
  };
  const rootInitial = rootAt(0);
  const translations = new Float32Array(n * 3);
  const streams = rig.joints.map(() => new Float32Array(n * 4));
  const world: XYZW[] = Array.from({ length: rig.joints.length }, () => identity);
  const centres: XYZ[] = [];
  for (let i = 0; i < n; i++) {
    const path = rootAt(i);
    translations.set(
      [travel === "preview" ? path[0] : 0, path[1], travel === "preview" ? path[2] : 0],
      i * 3,
    );
    const heading =
      facing === "controller" ? yaw(-data.getInt16(rootYaw + i * 2, true) / 4096) : identity;
    for (const [j, joint] of rig.joints.entries()) {
      const p = world[joint.parent] ?? identity;
      const source = indices[j];
      let local = identity;
      if (source !== undefined) {
        const at = (i * m + source) * 8;
        const delta = unit([
          data.getInt16(at, true),
          data.getInt16(at + 2, true),
          data.getInt16(at + 4, true),
          data.getInt16(at + 6, true),
        ]);
        world[j] = mul(heading, mul(delta, bind[j] ?? identity));
        local = unit(mul(inverse(p), world[j] ?? identity));
      } else {
        world[j] = p;
      }
      streams[j]?.set(local, i * 4);
      if (ground) {
        const parent = rig.joints[joint.parent];
        if (!parent) centres[j] = [joint.at[0], joint.at[1] + path[1], joint.at[2]];
        else {
          const prior = centres[joint.parent];
          if (!prior) throw new RangeError("Missing sole witness parent");
          const [x, y, z] = rotate(p, minus(joint.at, parent.at));
          centres[j] = [prior[0] + x, prior[1] + y, prior[2] + z];
        }
      }
    }
    if (ground) {
      const y = ground.measure(world, centres);
      errors.push([ground.floor[0] - y[0], ground.floor[1] - y[1]]);
    }
  }
  const lift = ground ? contactCalibration(errors, support, descriptor.mode === "loop") : undefined;
  if (lift) {
    for (let i = 0; i < n; i++)
      translations[i * 3 + 1] = (translations[i * 3 + 1] ?? 0) + (lift[i] ?? 0);
  }
  const frame = (t: number) => {
    if (!Number.isFinite(t)) throw new RangeError("Invalid motion time");
    return Math.min(n - 1, Math.max(0, (t / descriptor.seconds) * (n - 1)));
  };
  return {
    descriptor,
    palette: rig.joints,
    clip: {
      id: descriptor.id,
      label: descriptor.label,
      duration: descriptor.seconds,
      tracks: streams.map((rotations, joint) => ({
        joint,
        rotations,
        ...(joint === 0 ? { translations } : {}),
      })),
    },
    donorContact(time) {
      const bits = data.getUint8(contactStart + Math.round(frame(time)));
      return [...(bits & 1 ? ["left" as const] : []), ...(bits & 2 ? ["right" as const] : [])];
    },
    donorSupport(time) {
      return support[Math.round(frame(time))] ?? [0, 0];
    },
    calibratedLift(time) {
      const i = frame(time);
      const a = lift?.[Math.floor(i)] ?? 0,
        b = lift?.[Math.ceil(i)] ?? 0;
      return a + (b - a) * (i % 1);
    },
    trajectory(time) {
      const i = frame(time);
      const a = rootAt(Math.floor(i)),
        b = rootAt(Math.ceil(i)),
        w = i % 1;
      return [
        a[0] + (b[0] - a[0]) * w - rootInitial[0],
        a[1] + (b[1] - a[1]) * w - rootInitial[1],
        a[2] + (b[2] - a[2]) * w - rootInitial[2],
      ];
    },
  };
}
