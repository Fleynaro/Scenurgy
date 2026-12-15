import { studioStock } from "../base/stock";
import { along, smooth, type Level } from "../body/frame";
import type { V } from "../mesh";
import { mid, retirements } from "./retirements";

/** @param values - Dense packed reference. @param index - Source offset.
 * @returns Verified scalar/record or a failed registration, never a fabricated point. */
export function read<T>(values: ArrayLike<T>, index: number): T {
  const found = values[index];
  if (found === undefined) throw Error("Invalid Studio offset " + String(index));
  return found;
}

/** Immutable *source* identity. Anatomical membership never follows a posed
 * vertex across the midline, or changes when a slider moves a fingertip.
 * The packed face-set labels come from the common male topology, not from
 * polygon iteration order in the female file. */
export interface Binding {
  readonly id: number;
  readonly groups: readonly number[];
  readonly region: string;
  readonly side: -1 | 1;
  readonly male: V;
  readonly female: V;
  /** Smooth reference-space editing masks, NOT joint weights. */
  readonly zones: Readonly<Record<string, number>>;
}

export const fingers = ["Little", "Ring", "Middle", "Index", "Thumb"] as const;
const toes = ["hallux", "second", "third", "fourth", "fifth"] as const;

/** @param group - Authored sculpt set, including the small nail patches.
 * @returns Digit, joint segment (1–3) and nail membership where applicable. */
export function finger(group: number) {
  if (group < 64 || group > 103) return undefined;
  const chain = group < 84 ? Math.floor((group - 64) / 4) : Math.floor((103 - group) / 4);
  const name = fingers[chain];
  if (!name) throw Error("Unknown finger");
  const segment = group % 4;
  return { name, link: Math.min(3, 1 + segment), nail: segment === 3 };
}

/** @param group - Asymmetric source numbering: the right toes were authored
 * by ring, the left by digit. @returns Distinct anatomical toe, if any. */
function toe(group: number) {
  if (group === 31 || group === 36 || group === 37 || group === 46 || group === 47) return toes[0];
  for (const first of [27, 32, 38, 42])
    if (group >= first && group < first + 4) return toes[group - first + 1];
  if (group >= 48 && group <= 63) return toes[Math.floor((group - 48) / 4) + 1];
  return undefined;
}

/** @param g - Original triangle label. @param at - Reference point, mm.
 * @returns Durable anatomical ownership before wardrobe/material partition. */
export function anatomy(g: number, [x, y, z]: V): string {
  const side = x > 0 ? "left" : "right";
  const hand = finger(g);
  if (hand) return side + hand.name;
  const digit = toe(g);
  if (digit) return side + "Foot." + digit;
  if (g === 25 || g === 26) return side + "Foot.pad";
  if (g === 13 || g === 14) return side + "Foot";
  if (g === 15 || g === 16) return side + "Shin";
  if (g === 23 || g === 24) return side + "Thigh";
  if (g === 9 || g === 10) return side + "Hand";
  if (g === 11 || g === 12) return side + "Forearm";
  if (g === 20 || g === 21) return side + "UpperArm";
  if (g === 18) return "pelvis";
  if (g === 19) return "waist";
  // Set 1 already follows the curved collar edge shared with the neck.
  // Re-cutting it with a horizontal plane leaves saw teeth on both shoulders.
  if (g === 1 && y < 1520) return "chest";
  if (g === 1 && y < 1580) return "oralCavity";
  if (g === 1) return side + "Ear";
  if (g === 2 || g === 3) return side + "Socket";
  if (g === 4 || g === 5) return side + "Ear";
  if (g === 7 || g === 8) return "oralCavity";
  if (g !== 17 && g !== 22) throw Error("Unmapped Studio set " + String(g));
  const u = Math.abs(x);
  if (y < 1515 || (y < 1554 && z < 49)) return "neck";
  if (z < 75 || y > 1685) return "skull";
  if (y < 1554) return u < 28 ? "chin" : "jaw";
  if (u < 29 && z > 142 && Math.abs(y - 1572) < 11) return y > 1571 ? "upperLip" : "lowerLip";
  if (u < 21 && z > 139 && y >= 1593 && y < 1656) return "nose";
  if (u > 13 && u < 54 && Math.abs(y - 1645) < 11) return side + "Eyelid";
  if (y > 1654) return "forehead";
  return y > 1577 ? side + "Cheek" : "jaw";
}

// The auricle is folded into itself. Simply multiplying the common elf
// mask by 124 mm reverses the upper rim. At the 23 constrained source
// IDs below, project the rise onto positive oriented areas on both bases
// (and 15%, 50%, 80% blends). Keep all original triangles and seam IDs.
// These are unit slider coefficients, not absolute positions or rig weights.
const apex: Readonly<Record<number, number>> = {
  2574: 0.01582,
  2577: 0.31028,
  2595: 0.07235,
  2597: 0.25408,
  2599: 0.66463,
  2728: 0.03532,
  2732: 0.77607,
  2737: 0.06764,
  2747: 0.0453,
  2749: 0.00643,
  4227: 0.89923,
  4246: 0.68112,
  7711: 0.33058,
  7729: 0.06671,
  7731: 0.26492,
  7733: 0.66594,
  7862: 0.04053,
  7865: 0.30251,
  7866: 0.76869,
  7881: 0.04648,
  7883: 0.00847,
  9523: 0.90617,
  9542: 0.69082,
};

/** Reference labels alone cannot distinguish a nasal tip from a cheek
 * within group 17. Compact overlapping falloffs in corresponding neutral
 * space let edits fade through shared edges. No angle depends on a pose.
 * @param at - Midpoint of the homologous positions, millimetres.
 * @param groups - All incident sculpt sets, not just an arbitrary last face.
 * @param id - Homologous source ID, stable across both references.
 * @returns Sparse unit edit weights. */
function masks([x, y, z]: V, groups: readonly number[], id: number) {
  const u = Math.abs(x);
  const weights: Record<string, number> = {};
  const assign = (key: string, w: number) => {
    if (w > 0) weights[key] = w;
  };
  const patch = (a: number, b: number, rx: number, ry: number) =>
    smooth(1, 0.24, Math.hypot((u - a) / rx, (y - b) / ry));
  const arm = groups.some((g) => (g >= 9 && g <= 12) || g === 20 || g === 21 || g >= 64);
  const leg = groups.some((g) => (g >= 13 && g <= 16) || (g >= 23 && g < 64));
  if (arm) {
    assign("arm", smooth(1445, 1230, y) * smooth(125, 223, u));
    assign("biceps", smooth(1440, 1275, y) * smooth(1040, 1230, y) * smooth(128, 227, u));
    assign("forearm", smooth(1240, 1060, y) * smooth(910, 1020, y));
    assign("hand", smooth(970, 885, y));
  }
  if (leg) {
    assign("thigh", smooth(860, 706, y) * smooth(420, 606, y));
    assign("calf", smooth(485, 336, y) * smooth(64, 247, y));
    assign("foot", smooth(160, 66, y));
  }
  if (!arm && !leg) {
    assign("hip", smooth(725, 830, y) * smooth(1115, 940, y));
    assign("abdomen", smooth(815, 1030, y) * smooth(1280, 1090, y));
    assign("chest", smooth(1060, 1240, y) * smooth(1460, 1305, y));
  }
  assign("shoulder", smooth(1160, 1360, y) * smooth(1530, 1420, y) * smooth(32, 186, u));
  if (y > 1430 && !arm && u < 111) {
    assign("head", smooth(1440, 1520, y));
    const front = smooth(73, 130, z);
    assign("ear", patch(82, 1622, 24, 48) * smooth(87, 53, z));
    // Move the outer helix, not the temple behind it. The same source
    // point has the same reach as the profile blend changes.
    if (groups.includes(4) || groups.includes(5)) {
      // Spread a fan across the outer rim instead of adding a second ear.
      assign("auricle", smooth(82, 98, u) * smooth(66, 37, z));
      const helix = smooth(79, 96, u) * smooth(1606, 1651, y) * smooth(66, 37, z);
      assign("helix", helix);
      assign("earApex", apex[id] ?? helix);
    }
    // The nose pad, upper whisker pads and the bridge-to-snout plane
    // are separate from whole-muzzle projection and the jaw masks.
    assign("whiskerPad", patch(17, 1589, 29, 23) * front);
    assign("snoutPlane", patch(0, 1605, 57, 41) * front);
    assign("muzzle", patch(0, 1563, 79, 78) * smooth(41, 127, z));
    assign("jaw", patch(43, 1558, 40, 51) * smooth(28, 93, z));
    assign("chin", patch(0, 1534, 49, 47) * front);
    assign("cheek", patch(45, 1601, 38, 49) * smooth(40, 105, z));
    assign("orbit", patch(32, 1645, 29, 26) * smooth(78, 117, z));
    assign(
      "rim",
      smooth(15, 9, Math.abs(y - 1645)) * smooth(17, 13, Math.abs(u - 34)) * smooth(105, 126, z),
    );
    // Protect the tightly folded eyelid crease when projecting a heavy brow.
    assign("brow", patch(32, 1664, 31, 18) * front * smooth(1655, 1665, y));
    assign("nose", patch(0, 1615, 26, 39) * front);
    assign("bridge", patch(0, 1632, 20, 34) * front);
    assign("mouth", patch(0, 1572, 57, 27) * front);
    // Follow the cupid’s bow, taper the corners and feather pigmentation
    // across shared cheek triangles. This is not a painted lighting effect.
    const centre = 1572 - 1.8 * (u / 26) ** 2;
    const arch = 1.9 * Math.exp(-(((u - 7) / 5) ** 2));
    const edge = y > centre ? 9.5 + arch : 12;
    assign(
      "vermilion",
      smooth(1.04, 0.61, Math.hypot(u / 28, (y - centre) / edge)) * smooth(129, 149, z),
    );
  }
  return weights;
}

/** @param stream - XYZ in source metres. @param id - Original vertex ID.
 * @returns Millimetres, with no rounding or resampling. */
function point(stream: Float32Array, id: number): V {
  const i = 3 * id;
  return [read(stream, i) * 1000, read(stream, i + 1) * 1000, read(stream, i + 2) * 1000];
}

export interface Triangle {
  readonly corners: readonly [number, number, number];
  readonly group: number;
  readonly region: string;
  readonly centre: V;
}

/** @returns Once-per-worker, read-only source-space metadata. Coordinates,
 * indices, skin and sparse morph buffers sent to the host never alias this. */
function load() {
  const a = studioStock("male"),
    b = studioStock("female");
  const members = Array.from({ length: a.positions.length / 3 }, () => new Map<number, number>());
  for (const [i, id] of a.indices.entries()) {
    const g = read(a.groups, Math.floor(i / 3)),
      incident = read(members, id);
    incident.set(g, 1 + (incident.get(g) ?? 0));
  }
  const bindings: readonly Binding[] = members.map((counts, id) => {
    const groups = [...counts.keys()].sort(
      (x, y) => (counts.get(y) ?? 0) - (counts.get(x) ?? 0) || x - y,
    );
    const male = point(a.positions, id),
      female = point(b.positions, id),
      centre = along(male, female, 0.5);
    return {
      id,
      groups,
      male,
      female,
      region: anatomy(read(groups, 0), centre),
      side: centre[0] > 0 ? 1 : -1,
      zones: masks(centre, groups, id),
    };
  });
  // Diffuse body-only edit stencils twice along actual edges. E.g. the
  // armpit is continuous without allowing a nearby wrist to pull the waist.
  for (let pass = 0; pass < 2; pass++) {
    const next = bindings.map((v) => ({ ...v.zones }));
    for (let i = 0; i < a.indices.length; i++) {
      const from = read(a.indices, i),
        to = read(a.indices, i % 3 === 2 ? i - 2 : i + 1);
      const start = read(bindings, from),
        end = read(bindings, to);
      if (start.male[1] > 1500) continue;
      const weight = 0.55 / [...read(members, from).values()].reduce((x, y) => x + y);
      const target = read(next, from);
      for (const key of [
        "arm",
        "biceps",
        "forearm",
        "thigh",
        "hip",
        "abdomen",
        "chest",
        "shoulder",
      ]) {
        const delta = (end.zones[key] ?? 0) - (start.zones[key] ?? 0);
        if (delta) target[key] = (target[key] ?? 0) + weight * delta;
      }
    }
    for (const [i, w] of next.entries()) Object.assign(read(bindings, i).zones, w);
  }
  const levels = new Map<Level, readonly Triangle[]>();
  function faces(level: Level): readonly Triangle[] {
    const cached = levels.get(level);
    if (cached) return cached;
    const ids = Uint16Array.from(bindings, (v) => v.id);
    if (level) {
      const bytes = atob(retirements);
      const u16 = (i: number) => bytes.charCodeAt(i) | (bytes.charCodeAt(i + 1) << 8);
      // Apply in reverse, so each surviving representative is known already.
      for (let i = (level === 1 ? mid * 4 : bytes.length) - 4; i >= 0; i -= 4)
        ids[u16(i)] = read(ids, u16(i + 2));
    }
    const triangles: Triangle[] = [];
    for (const [i, group] of a.groups.entries()) {
      const corner = (j: number) => read(ids, read(a.indices, i * 3 + j));
      const u = corner(0),
        v = corner(1),
        w = corner(2);
      if (u === v || u === w || v === w) continue;
      const centre = along(
        along(read(bindings, u).male, read(bindings, v).male, 0.5),
        read(bindings, w).male,
        1 / 3,
      );
      triangles.push({ corners: [u, v, w], group, region: anatomy(group, centre), centre });
    }
    levels.set(level, triangles);
    return triangles;
  }
  return { bindings, faces };
}

let cache: ReturnType<typeof load> | undefined;
/** @returns Job-independent lookup by original ID, not final GPU buffer index. */
export const atlas = () => (cache ??= load());
