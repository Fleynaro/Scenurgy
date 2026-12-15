import { bodyPigment } from "../../species/body";
import { Draft, type Mesh, type Skin, type V } from "../mesh";
import { smooth, type Level } from "../body/frame";
import type { Human } from "../parameters";
import { atlas, finger, read, type Triangle } from "./atlas";
import { growth } from "./growth";
import { bottomCut, sleeveCut } from "../body/parameters";
import { drape, fashion } from "./fashion";
import { glove, wardrobe } from "./wear";
import { Sculpt } from "./sculpt";
import { bind, skin } from "./rig";
import { Portrait, portrait } from "./portrait";

/** Classify by persistent face set, not by the final pose. Clothing is
 * the fitted outer skin in this comparison: no duplicate body beneath it.
 * @param id - Anatomical range. @param p - Independent wardrobe choices.
 * @returns One supported finish for that anatomical occurrence. */
function paint(id: string, p: Human) {
  if (
    id === "chest" ||
    id === "waist" ||
    (id.endsWith("UpperArm") && p.top !== "tank") ||
    (id.endsWith("Forearm") && sleeveCut(p) === "long")
  )
    return "shirt";
  if (id === "pelvis" || id.endsWith("Thigh") || (id.endsWith("Shin") && bottomCut(p) === "long"))
    return "pants";

  if (id === "oralCavity") return "recess";
  return "skin";
}

/** @param id - Independently pickable anatomical owner.
 * @returns Shared Human vocabulary term and attachment parent. */
function owner(id: string): readonly [string, string] {
  if (id === "neck") return ["Neck", "torso"];
  if (id === "pelvis") return ["Pelvis", "body"];
  if (id === "waist") return ["Abdomen", "torso"];
  if (id === "chest") return ["Chest", "torso"];
  if (id === "nose") return ["nose", "head"];
  if (id === "oralCavity") return ["mouth", "head"];
  if (id.endsWith("Lip")) return ["lip", "head"];
  if (id.endsWith("Ear")) return ["ear", "head"];
  if (id.endsWith("Socket") || id.endsWith("Eyelid")) return ["eyelid", "head"];
  for (const side of ["left", "right"]) {
    if (!id.startsWith(side)) continue;
    const name = id.slice(side.length);
    if (name.startsWith("Foot.")) return [name.endsWith("pad") ? "Instep" : "Toe", side + "Foot"];
    if (["Thumb", "Index", "Middle", "Ring", "Little"].includes(name))
      return [name === "Thumb" ? "Thumb" : "Finger", side + "Hand"];
    if (name === "Hand") return ["Hand", side + "Forearm"];
    if (name === "Forearm") return ["Forearm", side + "UpperArm"];
    if (name === "Foot") return ["Foot", side + "Shin"];
    if (name === "Shin") return ["Shin", side + "Thigh"];
    if (name === "Thigh" || name === "UpperArm") return [name, "body"];
  }
  return ["head", "head"];
}

type Regions = ReadonlyMap<string, readonly Triangle[]>;
const partition = new Map<Level, Regions>();
/** @param level - Requested representation. @returns Stable paint-independent
 * triangle partition. A crease or garment never changes anatomical identity. */
function regions(level: Level) {
  const existing = partition.get(level);
  if (existing) return existing;
  const result = new Map<string, Triangle[]>();
  for (const face of atlas().faces(level)) {
    const triangles = result.get(face.region) ?? [];
    triangles.push(face);
    result.set(face.region, triangles);
  }
  partition.set(level, result);
  return result;
}

/** @param p - Admitted Studio proportions, shared by declaration and render.
 * @returns A single native skin on Scenurgy's hierarchy. The physical bind
 * ports and joint order are the same for all three render budgets. */
export function nativeDraft(p: Human) {
  const f = new Sculpt(p),
    d = new Draft(["hair", "brows"], f.traits ? bodyPigment(p, f.traits) : undefined),
    face = new Portrait(f);
  const { bindings } = atlas(),
    joints = bind(d, f);
  const at = (id: string): V => {
    const pos = joints.get(id);
    if (!pos) throw Error("Missing native joint " + id);
    return pos;
  };
  d.group("body", "Body", null, at("hips"));
  d.group("torso", "Torso", "body", at("chest"));
  d.group("head", "head", "neck", at("head"));
  let weights: readonly Skin[] | undefined;
  const batches = new Map<Mesh, Map<number, number>>();
  const mapped = new Map<number, { pos: V; offsets: Readonly<Record<string, V>> }>();
  function vertex(m: Mesh, id: number): number {
    let indices = batches.get(m);
    if (!indices) {
      indices = new Map();
      batches.set(m, indices);
    }
    const found = indices.get(id);
    if (found !== undefined) return found;
    const v = read(bindings, id);
    let record = mapped.get(id);
    if (!record) {
      record = { pos: drape(f, v), offsets: face.actions(v) };
      mapped.set(id, record);
    }
    const blush = p.complexion * ((v.zones.cheek ?? 0) + 0.55 * (v.zones.nose ?? 0));
    // Pigment follows IDs rather than camera or animation time. The dark
    // lash root is only the existing junction between socket and upper lid.
    const lash =
      v.groups.includes(17) && (v.groups.includes(2) || v.groups.includes(3)) && v.male[1] > 1643;
    const freckles =
      (f.traits?.spots ?? 0) * (v.zones.cheek ?? 0) * Math.max(0, Math.sin(id * 34.705)) ** 15;
    // Pigment bands follow the undeformed cheek, not the screen or
    // the moving face normal. Suppress them outside the facial zones.
    const [x, y, z] = v.male;
    const stripes = f.traits?.stripes ?? 0;
    const cheekBand = smooth(18, 42, Math.abs(x)) * smooth(1555, 1596, y) * smooth(1630, 1616, y);
    const foreheadBand = smooth(1665, 1688, y) * smooth(1745, 1714, y);
    const band =
      stripes *
      smooth(68, 118, z) *
      (cheekBand * smooth(0.1, 0.9, Math.cos(0.19 * (y - 0.48 * Math.abs(x)) - 1.7)) +
        foreheadBand * smooth(0.05, 0.87, Math.cos(0.205 * Math.abs(x) - 0.073 * y)));
    // A pale, forked pattern on the upper face contrasts with the darker
    // bands on the body. Keep the mouth, jaw and eye rims clear.
    // Distinguish the sensory pad from the broader bridge. Pigment here
    // follows the edited tip; the actual relief lives in Sculpt.position.
    const pad =
      (f.traits?.feline ?? 0) *
      (v.zones.nose ?? 0) *
      smooth(1619, 1606, y) *
      smooth(1592, 1601, y) *
      smooth(143, 155, z);
    const dye = (lash ? 0.54 : 1) * (1 - 0.82 * freckles) * (1 - 0.85 * pad);
    const tint: V = [
      dye * (1 + 0.13 * blush + 0.41 * band),
      dye * (1 - 0.14 * blush + 1.21 * band),
      dye * (1 - 0.12 * blush + 1.61 * band),
    ];
    const lip = (v.zones.vermilion ?? 0) * 0.6;
    const stain = (shift: number) => {
      const base = (p.skinColor >> shift) & 255;
      const pigment = (p.lipColor >> shift) & 255;
      return Math.min(2.7, ((12 + base + lip * (pigment - base)) / (12 + base)) ** 2.2);
    };
    const index = m.vertex(
      record.pos,
      read((weights ??= skin(f)), id),
      record.offsets,
      lip ? [stain(16), stain(8), stain(0)] : y < 1485 ? undefined : tint,
    );
    indices.set(id, index);
    return index;
  }
  for (const [id, faces] of regions(0)) {
    // The real shaft takes over below the source ankle loop. Never
    // leave a second foot or pickable toe inside a closed shoe.
    if (p.shoes !== "none" && id.includes("Foot")) continue;
    const leather = glove(id, p);
    const [type, parent] = owner(id);
    const last = regions(2).has(id) ? 2 : regions(1).has(id) ? 1 : 0;
    const datum = joints.get(id) ?? f.position(read(bindings, read(faces, 0).corners[0]));
    // Cut the short glove along the actual first phalanx edge loops.
    // Both sides keep the same joint array and source position. The
    // covered band is separately selectable without a hidden finger.
    const short = p.gloves === "fingerless" && finger(read(faces, 0).group) !== undefined;
    const draw = (m: Mesh, level: Level, band = false) => {
      const triangles = regions(level).get(id);
      if (!triangles) throw Error("Incomplete native surface " + id);
      for (const {
        corners: [a, b, c],
        group,
      } of triangles) {
        if (short && (finger(group)?.link === 1) !== band) continue;
        m.tri(vertex(m, a), vertex(m, b), vertex(m, c));
      }
    };
    d.part(id, leather ?? type, parent, datum, leather ? "glove" : paint(id, p), last, draw);
    if (short)
      d.part(
        id + ".wrap",
        type === "Thumb" ? "GloveThumb" : "GloveFinger",
        id,
        datum,
        "glove",
        last,
        (m, l) => {
          draw(m, l, true);
        },
      );
  }
  wardrobe(d, f, at);
  fashion(d, f, () => (weights ??= skin(f)));
  portrait(d, face);
  if (f.traits) growth(d, f, f.traits, at, () => (weights ??= skin(f)));
  return d;
}
