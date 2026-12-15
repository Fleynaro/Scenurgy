import { along, mix, smooth, prefix } from "../body/frame";
import type { Draft, Skin, V } from "../mesh";
import { draft } from "../construction";
import { atlas, finger, read, type Binding } from "./atlas";
import type { Sculpt } from "./sculpt";

/** @returns Vertex loops between adjacent Studio finger sets. Native IDs
 * on the web, PIP and DIP rings identify the pivots, even for the thumb. */
function digits() {
  const rings = new Map<string, number[]>();
  for (const v of atlas().bindings) {
    for (const group of v.groups) {
      const digit = finger(group);
      if (!digit || digit.nail) continue;
      const key = prefix(v.side) + digit.name + String(digit.link);
      const seam = digit.link === 1 ? (v.side === 1 ? 9 : 10) : group - 1;
      if (!v.groups.includes(seam)) continue;
      const ring = rings.get(key) ?? [];
      ring.push(v.id);
      rings.set(key, ring);
    }
  }
  if (rings.size !== 30) throw Error("Incomplete Studio digit registration");
  return rings;
}
let anchors: ReturnType<typeof digits> | undefined;

/** Reuse Scenurgy's exact parent order and twist chain but place its
 * pivots *inside this sculpt*, not at the older procedural elbow/wrist.
 * @param d - Deferred surface writer. @param f - Current proportion field.
 * @returns Absolute bind datums in metres, shared by labels and skin. */
export function bind(d: Draft, f: Sculpt) {
  const points = new Map<string, V>();
  const { p, w } = f;
  const axis = (x: number, y: number, z: number) => f.metres(x, y + f.length(y), z);
  points.set("hips", axis(0, f.hip[1], f.hip[2]));
  points.set("spine", axis(0, 1015, 7));
  points.set("lumbar", axis(0, 1100, 9));
  points.set("chest", axis(0, 1200, 9));
  points.set("neck", f.metres(0, 1440, 9));
  points.set("cervical", f.head([0, 1505, 20], 0.85));
  points.set("head", f.head([0, 1586, 36]));
  for (const side of [1, -1] as const) {
    const name = prefix(side);
    const arm = (v: V): V => {
      const [x, y, z] = along(f.shoulder, v, 1 + 0.2 * (p.armLength - 0.5));
      return f.metres(side * (x + f.span()), y + f.length(f.shoulder[1]), z);
    };
    const leg = ([x, y, z]: V) => axis(side * x, y, z);
    const size = 1 + 0.24 * (p.footSize - 0.5);
    const foot = f.metres(side * f.ankle[0], size * f.ankle[1] + f.length(f.ankle[1]), f.ankle[2]);
    points.set(name + "Shoulder", axis(side * 36, 1380, -3));
    points.set(name + "UpperArm", arm(f.shoulder));
    points.set(name + "Forearm", arm(f.elbow));
    points.set(name + "Hand", arm(f.wrist));
    points.set(name + "Thigh", leg(f.hip));
    points.set(name + "Shin", leg(f.knee));
    points.set(name + "Foot", foot);
    points.set(
      name + "Toes",
      f.metres(side * (f.ankle[0] + mix(51, 34, w) * size), size * 26, f.ankle[2] + size * 131),
    );
    for (const [bone, root, tip] of [
      ["UpperArm", arm(f.shoulder), arm(f.elbow)],
      ["Forearm", arm(f.elbow), arm(f.wrist)],
      ["Thigh", leg(f.hip), leg(f.knee)],
      ["Shin", leg(f.knee), foot],
    ] as const)
      points.set(name + bone + "Roll", along(root, tip, 0.5));
  }
  for (const [name, ring] of (anchors ??= digits())) {
    let mean: V = [0, 0, 0];
    for (const [i, id] of ring.entries())
      mean = along(mean, f.position(read(atlas().bindings, id)), 1 / (i + 1));
    points.set(name, mean);
  }
  // Borrow only the parent order; Draft declarations do not build any of
  // the old skin, attachments, cloth or tessellated mannequin.
  const palette = draft(p).joints;
  for (const joint of palette) {
    const pos = points.get(joint.id);
    if (!pos) throw Error("Missing native pivot " + joint.id);
    d.joint(joint.id, joint.parent < 0 ? null : read(palette, joint.parent).id, pos);
  }
  return points;
}

type MapWeights = Map<string, number>;
/** @param v - One source point. @param f - Paired anatomical references.
 * @returns Independent articulation coefficients, prior to surface diffusion. */
function raw(v: Binding, f: Sculpt): MapWeights {
  const [x, y, z] = f.reference(v),
    u = Math.abs(x),
    name = prefix(v.side);
  const result: MapWeights = new Map();
  const add = (key: string, value: number) => {
    if (value > 0) result.set(key, (result.get(key) ?? 0) + value);
  };
  const share = 1 / v.groups.length;
  const split = (bone: string, weight: number, t: number) => {
    const roll = 0.78 * smooth(0.02, 0.62, t) * smooth(1, 0.77, t);
    add(name + bone, share * weight * (1 - roll));
    add(name + bone + "Roll", share * weight * roll);
  };
  for (const g of v.groups) {
    const digit = finger(g);
    if (digit) {
      add(name + digit.name + String(digit.link), share);
    } else if ((g >= 9 && g <= 12) || g === 20 || g === 21) {
      const root = smooth(f.shoulder[0] - 48, f.shoulder[0] + 62, u);
      const elbow = smooth(f.elbow[1] + 52, f.elbow[1] - 47, y);
      const hand = smooth(f.wrist[1] + 30, f.wrist[1] - 30, y);
      add(name + "Shoulder", share * (1 - root));
      split("UpperArm", root * (1 - elbow), (f.shoulder[1] - y) / (f.shoulder[1] - f.elbow[1]));
      split("Forearm", elbow * (1 - hand), (f.elbow[1] - y) / (f.elbow[1] - f.wrist[1]));
      add(name + "Hand", share * hand);
    } else if ((g >= 13 && g <= 16) || g >= 23) {
      const leg = smooth(910, 745, y);
      const knee = smooth(f.knee[1] + 59, f.knee[1] - 61, y);
      const foot = smooth(f.ankle[1] + 52, f.ankle[1] - 28, y);
      const toes = smooth(90, 166, z - f.ankle[2]);
      add("hips", share * (1 - leg));
      split("Thigh", leg * (1 - knee), (f.hip[1] - y) / (f.hip[1] - f.knee[1]));
      split("Shin", knee * (1 - foot), (f.knee[1] - y) / (f.knee[1] - f.ankle[1]));
      add(name + "Foot", share * foot * (1 - toes));
      add(name + "Toes", share * foot * toes);
    } else if (y > 1400) {
      // The under-chin and throat occupy the same Y range. Depth shifts
      // the blend so the jaw follows the head, not the opposite clavicle.
      const neck = smooth(1400, 1470, y);
      const cervical = smooth(1465, 1520, y);
      const head = smooth(1495, 1570, y + 55 * smooth(43, 104, z));
      add("chest", share * (1 - neck));
      add("neck", share * neck * (1 - cervical));
      add("cervical", share * neck * cervical * (1 - head));
      add("head", share * neck * cervical * head);
    } else {
      const low = smooth(919, 1022, y),
        mid = smooth(1015, 1110, y),
        high = smooth(1100, 1200, y);
      const collar = smooth(1290, 1390, y) * smooth(41, 180, u);
      add("hips", share * (1 - low));
      add("spine", share * low * (1 - mid));
      add("lumbar", share * mid * (1 - high));
      add("chest", share * high * (1 - collar));
      add(name + "Shoulder", share * collar);
    }
  }
  return result;
}

/** @param f - Current source frame. @returns Normalized top-four weights
 * at *source IDs*, before LOD retirement, UV splits or paint duplication.
 * One mesh-neighbour pass softens face-set boundaries without welding
 * contacts between fingers or crossing to an adjacent limb. */
export function skin(f: Sculpt): readonly Skin[] {
  const { bindings, faces } = atlas();
  const weights = bindings.map((v) => raw(v, f));
  const next = weights.map((w) => new Map(w));
  for (const { corners } of faces(0)) {
    for (const [i, a] of corners.entries()) {
      const b = read(corners, (i + 1) % 3);
      const output = read(next, a);
      for (const [bone, k] of read(weights, b))
        output.set(bone, (output.get(bone) ?? 0) + 0.09 * k);
    }
  }
  return next.map((w) => {
    const sorted = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const total = sorted.reduce((v, [, k]) => v + k, 0);
    if (!(total > 0)) throw Error("Unbound Studio sample");
    return sorted.map(([id, k]) => [id, k / total] as const);
  });
}
