import { channels, expressions, speechKeys } from "./face";
/** Source bind pivots are in glTF mesh coordinates. Preserve every positive soft-skin influence
 * while translating the 53 source joint IDs to the installed Scenurgy humanoid skeleton.
 * Shoulder adduction is an animation delta only, never a change to the original mesh. */
import type { AssetRig, RigJoint } from "@scenurgy/asset-sdk";
import { neutralHumanoidJoints } from "@scenurgy/characters-pack/native";
import { defaults } from "@scenurgy/characters-pack/parameters";
import { previewClips } from "@scenurgy/animations-pack/clips";
import type { Point, StockRow, Survey, Weight } from "./types";
const X = ["left", "right"] as const;
const starts = ["l", "r"] as const;
const add = ([x, y, z]: Point, [u, v, w]: Point): Point => [x + u, y + v, z + w];
const sub = ([x, y, z]: Point, [u, v, w]: Point): Point => [x - u, y - v, z - w];
const scale = ([x, y, z]: Point, a: number): Point => [x * a, y * a, z * a];
const mix = (a: Point, b: Point, t: number): Point => add(a, scale(sub(b, a), t));

const required = <T>(items: readonly T[], i: number): T => {
  const value = items[i];
  if (value === undefined) throw Error("A stock index escaped its pinned stream");
  return value;
};
/** Source nodes only determine landmark positions and bone influence semantics.
 * The source's mix of two-joint and fused gloves cannot gain independent middle
 * and ring skin purely by renaming bones. Canonical unused joints still exist. */
const axis = {
  model_root: "hips",
  Motion: "hips",
  pelvis: "hips",
  lower_lumbar: "spine",
  upper_lumbar: "lumbar",
  thoracic: "chest",
  cervical: "cervical",
  cranium: "head",
  face: "head",
  ceyebrow: "head",
  jaw: "head",
  lblip2: "head",
  leye: "head",
  rblip2: "head",
  ltlip2: "head",
  rtlip2: "head",
  reye: "head",
  ltail: "hips",
  rtail: "hips",
} as const;
const sideAxis = {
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
  _d4_j1: "Little1",
  _d4_j2: "Little2",
  hang_tag_bone: "Hand",
} as const;
export function bind(survey: Survey, stature: number, armAngle: number) {
  const template = neutralHumanoidJoints();
  const palette = new Map(template.map(({ id }, i) => [id, i]));
  const targets = new Map<string, string>(Object.entries(axis));
  const original = new Map<string, string>([
    ["hips", "pelvis"],
    ["spine", "lower_lumbar"],
    ["lumbar", "upper_lumbar"],
    ["chest", "thoracic"],
    ["cervical", "cervical"],
    ["head", "cranium"],
  ]);
  for (let i = 0; i < 2; i++) {
    const [side, prefix] = [required(X, i), required(starts, i)];
    for (const [tail, tag] of Object.entries(sideAxis)) {
      const from = prefix + tail,
        to = side + tag;
      targets.set(from, to);
      if (tail !== "hang_tag_bone") original.set(to, from);
    }
  }
  const binding = (k: string): Point => {
    const p = survey.binds[k];
    if (!p) throw Error("Missing source rest landmark " + k);
    return p;
  };

  /** @param row - Source component and per-vertex stock influences.
   * @param i - Original vertex index. @returns Source node/weight pairs
   * admitted with no zero entries, independently of rigidity choices. */
  const sourceWeights = (row: StockRow, i: number): readonly Weight[] =>
    required(row.joints, i).flatMap((j, k) => {
      const w = required(required(row.weights, i), k);
      const name = targets.get(required(survey.joints, j));
      if (w === 0) return [];
      if (!name) throw Error("Undeclared positive weight " + required(survey.joints, j));
      return [[name, w] as const];
    });

  const raw = survey.stock.map((row) => {
    const crest = new Set<number>(
      row.id === "head" ? row.sections.find((i) => Math.min(...i) === 18) : [],
    );
    const weights = row.positions.map((p, i) => {
      const original = sourceWeights(row, i);
      if (!crest.has(i)) return original;
      // The lower lekku rest on the costume: a rigid head turn should not
      // drag their ends with the skull. Transfer only the nodding influence
      // near or below the skull base into the upper neck chain. A smooth release
      // above the skull base preserves the rigidity of the two montrals.
      const h = binding("cranium")[1],
        t = Math.max(0, Math.min(1, (p[1] - h) / 0.35)),
        keep = t * t * (3 - 2 * t);
      const fused = new Map<string, number>();
      for (const [id, w] of original) {
        const moved = id === "head" ? w * (1 - keep) : 0;
        if (w - moved > 1e-8) fused.set(id, (fused.get(id) ?? 0) + w - moved);
        if (moved > 1e-8) fused.set("cervical", (fused.get("cervical") ?? 0) + moved);
      }
      return [...fused].sort((a, b) => b[1] - a[1]).slice(0, 4);
    });
    return { row, weights, points: row.positions, normals: row.normals };
  });
  const floor = Math.min(...raw.flatMap((s) => s.points.map(([, y]) => y)));
  const top = Math.max(...raw.flatMap((s) => s.points.map(([, y]) => y)));
  const metre = stature / (top - floor);
  const coord = ([x, y, z]: Point): Point => [x * metre, (y - floor) * metre, z * metre];
  const reference = new Map<string, Point>();
  for (const [to, from] of original) reference.set(to, coord(binding(from)));
  const center = (k: string): Point => {
    const p = reference.get(k);
    if (!p) throw Error("No canonical centre " + k);
    return p;
  };
  reference.set("neck", mix(center("chest"), center("cervical"), 0.74));
  for (const side of X) {
    const ang = side === "left" ? 1 : -1;
    reference.set(side + "Toes", add(center(side + "Foot"), [0.007 * ang, -0.075, 0.128]));
    for (const [id, start, end] of [
      ["ShinRoll", "Shin", "Foot"],
      ["UpperArmRoll", "UpperArm", "Forearm"],
      ["ThighRoll", "Thigh", "Shin"],
      ["ForearmRoll", "Forearm", "Hand"],
    ])
      reference.set(side + id, mix(center(side + start), center(side + end), 0.5));
  }
  // Use the exact current hierarchy. The unweighted canonical-only finger
  // pivots (third segment and middle/ring) keep plausible hand-relative
  // offsets for shared clip binding, but do not invent extra stock fingers.
  const joints: RigJoint[] = template.map(({ id, parent, at }) => {
    let point = reference.get(id);
    if (!point) {
      const side = id.startsWith("left") ? "left" : "right";
      if (!id.match(/^(left|right)(Thumb|Index|Middle|Ring|Little)[123]$/))
        throw Error("Unsupported missing canonical joint " + id);
      const base = required(template, palette.get(side + "Hand") ?? -1).at;
      point = add(center(side + "Hand"), scale(sub(at, base), stature / defaults.height));
    }
    return { id, parent, at: point };
  });
  const head = palette.get("head");
  if (head === undefined) throw Error("Canonical skeleton omitted its head");
  const clips = previewClips(
    joints,
    false,
    Math.abs(center("leftThigh")[0] - center("rightThigh")[0]),
  ).map((clip) => {
    // Motion deltas are authored for relaxed upper arms, whereas the source
    // bind spreads its arms into an A. Apply the remaining shoulder roll
    // before sagittal swing, never change the inspectable neutral surface.
    if (clip.id !== "run" && clip.id !== "walk") return clip;
    return {
      ...clip,
      tracks: clip.tracks.map((track) => {
        const bone = joints[track.joint]?.id;
        if (bone !== "leftUpperArm" && bone !== "rightUpperArm") return track;
        const sign = bone === "leftUpperArm" ? -1 : 1;
        const half = (sign * armAngle * Math.PI) / 360;
        const c = Math.cos(half),
          s = Math.sin(half),
          r = new Float32Array(track.rotations.length);
        for (let i = 0; i < r.length; i += 4) {
          const x = Number(track.rotations[i]),
            y = Number(track.rotations[i + 1]),
            z = Number(track.rotations[i + 2]),
            w = Number(track.rotations[i + 3]);
          r.set([x * c + y * s, y * c - x * s, z * c + w * s, w * c - z * s], i);
        }
        return { ...track, rotations: r };
      }),
    };
  });
  const rig: AssetRig = {
    stature,
    joints,
    clips: [
      ...clips,
      {
        id: "speech",
        label: "Speech: M-A-E-O-U",
        duration: 2.8,
        // Small skull motion shares the clip clock; it never replaces the jaw/lip morphs.
        tracks: [
          {
            joint: head,
            rotations: new Float32Array([
              0,
              0,
              0,
              1,
              0.026,
              0,
              0,
              Math.sqrt(1 - 0.026 ** 2),
              0,
              0,
              0,
              1,
            ]),
          },
        ],
        faceKeys: speechKeys,
      },
    ],
    channelSet: "ARKit",
    channels,
    expressions,
    focus: { joint: head, at: [0, stature - 0.13, 0], radius: 0.2 },
  };
  return { rig, palette, raw, coord, metre };
}
