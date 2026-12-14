import type { V } from "@scenurgy/asset-sdk/skinned-mesh";
import { Anatomy, add, fade, mix, mul, rgb, sides } from "./shape";
import { pigment, slider, dye, type Values } from "./controls";
import { legs, tail } from "./legs";
import { eyes, mouth } from "./face";
const frame = "Skeleton",
  face = "Face",
  coat = "Coat";
/** Only quantities which have the same anatomical meaning in both
 * families live here. Antlers are not a property of a feline; a mane or
 * a whisker pad is not an obscure switch on a deer. */
export const mammalControls = {
  ...pigment,
  height: slider(frame, "Withers (m)", 0.78, 0.16, 2.2),
  back: slider(frame, "Hip to shoulder", 0.81, 0.61, 1.22),
  chest: slider(frame, "Chest breadth", 0.48),
  barrel: slider(frame, "Rib depth", 0.52),
  waist: slider(frame, "Abdominal tuck", 0.47),
  neck: slider(frame, "Neck length", 0.29),
  pitch: slider(frame, "Neck elevation", 0.41),
  limb: slider(frame, "Leg thickness", 0.5),
  foot: slider(frame, "Foot size", 0.54),
  tailLength: slider(frame, "Tail length", 0.71),
  tailLift: slider(frame, "Tail elevation", 0.46),
  tip: dye("Tail tip", 0x221e1b),
  headSize: slider(face, "Skull size", 1, 0.71, 1.27),
  breadth: slider(face, "Face breadth", 0.49),
  muzzle: slider(face, "Muzzle length", 0.38),
  earSize: slider(face, "Ear size", 0.46),
  earAngle: slider(face, "Ear splay", 0.49),
  nose: dye("Nose", 0x332421),
  socks: slider(coat, "Sock height", 0.18),
  throat: slider(coat, "Pale throat", 0.62),
  undercoat: slider(coat, "Undercoat", 0.43),
};
export type Mammal = Values<typeof mammalControls>;
/** Axial centre, en-face station helper, skull radius and rostrum length.
 * The caller owns independent cranial extensions such as a rack. */
export interface Cranium {
  d: Anatomy;
  head: V;
  at: (x: number, y: number, z: number) => V;
  R: number;
  span: number;
}
/** @param p - A complete mammal recipe. @param foot - Weight-bearing limb
 * type. @param paint - Family coat pigment in trunk coordinates.
 * @returns A body and attachment geometry for the family-specific pass.
 * Shoulder height is normalized to one; only then convert to metres. */
export function mammal(
  p: Mammal,
  foot: "paw" | "cloven",
  paint: (t: number, x: number, y: number) => V,
): Cranium {
  const H = p.height,
    cat = foot === "paw",
    r = H * (0.125 + p.chest * 0.104),
    v = H * (0.145 + 0.123 * p.barrel);
  const h = H - v,
    z = H * p.back * 0.5;
  const atBody = (rise: number, length: number): V => [0, h + rise * v, z * length];
  const fore = atBody(0, 1),
    hind = atBody(0.03, -1);
  const d = new Anatomy(
    [0, h, 0],
    [1.77 * r, 1.74 * v, 1.97 * z],
    H,
    1.82 * r * 1.81 * v * 2 * z * 610,
  );
  const base = rgb(p.base),
    light = rgb(p.light),
    dark = rgb(p.dark);
  // A tucked waist lifts the belly without moving the dorsal silhouette
  // or leg roots. The coat remains attached in normalized bind coordinates.
  d.loft(
    "trunk",
    "trunk",
    "body",
    "fur",
    (t, x, y) => mix(paint(t, x, y), light, p.undercoat * fade((-y - 0.25) * 1.63)),
    [
      // A single straight taper to the pole produced a pointed chest on
      // long-backed animals. Round each end with quarter-ellipse sections
      // in rib radii rather than stretching the tip with the back length.
      [add(hind, [0, 0, -1.02 * r]), 0, 0, "root"],
      [add(hind, [0, 0, -0.91 * r]), r * 0.45, v * 0.46, "root"],
      [add(hind, [0, 0, -0.65 * r]), r * 0.78, v * 0.82, "root"],
      [hind, r * 0.96, v, "root"],
      [atBody(0.21 * p.waist, -0.46), r * (1 - 0.29 * p.waist), v * (1 - 0.28 * p.waist), "root"],
      [atBody(-0.055, 0.31), r * 1.03, v * 1.05, "root"],
      [fore, r * 0.91, v, "root"],
      [add(fore, [0, -0.071 * v, 0.59 * r]), 0.75 * r, 0.85 * v, "root"],
      [add(fore, [0, -0.09 * v, 0.88 * r]), 0.42 * r, 0.49 * v, "root"],
      [add(fore, [0, -0.12 * v, 0.96 * r]), 0, 0, "root"],
    ],
    { sides: [38, 20, 9], steps: [12, 5, 2], axis: [0, 0, 1] },
  );
  const limb = H * ((cat ? 0.077 : 0.045) + 0.047 * p.limb);
  legs(d, {
    fore,
    hind,
    lane: r * 0.66,
    radius: limb,
    pad: H * ((cat ? 0.045 : 0.03) + p.foot * 0.033),
    stance: 0.14,
    bend: cat ? 0.171 : 0.11,
    foot,
    // Map the same field along the two leg pairs. Proximal bars give
    // way to plain socks, rather than cutting off at the shoulder.
    ...(cat
      ? {
          pattern: (t: number, x: number, y: number, front: boolean) =>
            mix(paint((front ? 0.62 : 0.19) + 0.48 * t, x, 0.6 * y), base, fade(t * 2 - 0.51)),
        }
      : {}),
    upper: base,
    lower: mix(base, dark, p.socks),
    toes: cat ? mix(base, light, p.socks) : dark,
  });
  const reach = H * (0.158 + 0.69 * p.tailLength);
  const points = Array.from({ length: 8 }, (_, i): V => {
    const f = i / 7;
    // Quadratic lift permits a short raised flag or a hanging tail. Clamp
    // the low endpoint so it cannot start under the floor on a deep ribcage.
    const vertical = reach * ((1.78 * p.tailLift - 1.05) * f - 0.29 * Math.sin(Math.PI * f));
    return [0, Math.max(H * 0.082, h + v * 0.48 + vertical), -1.16 * z - f * reach * 0.88];
  });
  tail(d, points, H * (cat ? 0.049 : 0.056), [base, rgb(p.tip)], cat ? paint : undefined);
  const neck = atBody(0.22, 0.83),
    length = H * (0.244 + p.neck * 0.59),
    angle = 0.31 + p.pitch * 0.94;
  const head = add(neck, [0, length * Math.sin(angle), length * Math.cos(angle)]);
  d.joint("neck", "root", neck);
  d.joint("head", "neck", head);
  const R = H * (cat ? 0.168 : 0.121) * p.headSize,
    W = R * (0.81 + 0.37 * p.breadth);
  d.loft(
    "neck",
    "neck",
    "trunk",
    "fur",
    (t, x, y) =>
      mix(
        cat ? paint(0.72 + 0.39 * t, x, y) : base,
        light,
        p.throat * fade(-2 * y - 0.31 - 0.36 * x * x),
      ),
    [
      [atBody(0.02, 0.36), 0, 0, "root"],
      [neck, 0.81 * r, v, "neck"],
      [mix(neck, head, 0.55), 0.83 * W, R * 1.02, "neck"],
      [head, W * 0.75, R * 0.85, "head"],
      [add(head, [0, R * 0.39, R * 0.44]), 0, 0, "head"],
    ],
  );
  const at = (x: number, y: number, z: number) => add(head, [x * W, y * R, z * R]);
  d.oval(
    "head",
    "head",
    "neck",
    "fur",
    (t, x, y, point) => {
      // Centre the pattern on the sagittal plane. The snout is pale,
      // leaving the bright pads and the eyes readable through a head turn.
      const mask = cat ? paint(t * 0.49 + 0.11 * Math.abs(x), Math.abs(x), y) : base;
      const brow = fade(((point[1] - head[1]) / R) * 4) + fade(0.84 - t);
      return mix(mix(base, mask, Math.min(1, brow)), light, fade(-y - 0.12) * p.throat);
    },
    head,
    [W, R, 1.13 * R],
    "head",
    { sides: [36, 16, 8], steps: [8, 3, 1] },
  );
  const span = R * ((cat ? 0.73 : 1.07) + p.muzzle * 0.83),
    width = W * (cat ? 0.52 : 0.47);
  const along = (y: number, z: number) => add(at(0, y, 0.46), [0, 0, span * z]);
  d.loft("muzzle", "muzzle", "head", "fur", (t, _, y) => mix(base, light, fade(t - y - 0.21)), [
    [along(0, -0.29), 0, 0, "head"],
    [along(-0.04, 0.13), W * 0.75, 0.62 * R, "head"],
    [along(-0.21, 0.68), width, 0.36 * R, "head"],
    [along(-0.27, 0.91), width * 0.89, R * 0.28, "head"],
    [along(-0.27, 1.05), 0, 0, "head"],
  ]);
  d.oval(
    "nose",
    "nose",
    "muzzle",
    "nose",
    rgb(p.nose),
    along(-0.18, 0.957),
    [width * 0.68, 0.16 * R, 0.19 * R],
    "head",
  );
  for (const [s, side] of sides) {
    d.oval(
      side + "Naris",
      "nostril",
      "nose",
      "nose",
      rgb(0x19110d),
      add(along(-0.18, 0.957), [s * width * 0.31, 0, 0.15 * R]),
      [width * 0.16, 0.059 * R, 0.052 * R],
      "head",
      { last: 1 },
    );
    const root = at(s * 0.54, 0.62, -0.13),
      id = side + "Ear",
      size = R * (0.58 + 0.69 * p.earSize);
    const end = add(
      root,
      mul([s * (0.39 + p.earAngle * 0.69), 1.1 - 0.64 * p.earAngle, -0.24], size),
    );
    d.joint(id, "head", root);
    d.loft(
      id,
      "ear",
      "head",
      "fur",
      (_, x, y) => mix(dark, base, fade(-y + 0.22 * x)),
      [
        [at(s * 0.29, 0.39, -0.16), 0, 0, "head"],
        [root, size * 0.21, size * 0.39, id],
        [mix(root, end, 0.67), size * 0.15, size * (cat ? 0.31 : 0.27), id],
        [end, 0, 0, id],
      ],
      { width: [0, 0, 1], steps: [4, 2, 1] },
    );
    d.oval(
      id + ".inside",
      "pinna",
      id,
      "fur",
      mix(light, rgb(0x844e43), 0.48),
      add(mix(root, end, 0.49), [0, 0, 0.15 * size]),
      mul([0.22, 0.26, 0.105], size),
      id,
      { last: 1 },
    );
  }
  const eye = cat ? 0.64 : 1.09;
  eyes(
    d,
    at(0.958 * p.eyeSpacing * Math.sin(eye), 0.142, 1.06 * Math.cos(eye)),
    R * (cat ? 0.155 : 0.148) * p.eyeSize,
    rgb(p.iris),
    dark,
    "fur",
    (eye * 2) / Math.PI,
  );
  mouth(d, along(-0.478, 0), span, width * 0.93, light, rgb(p.tongue), "fur", cat);
  return { d, head, at, R, span };
}
