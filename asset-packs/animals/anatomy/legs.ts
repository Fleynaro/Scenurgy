import type { V } from "@scenurgy/asset-sdk/skinned-mesh";
import { add, type Anatomy, fade, mix, rgb, type Ring, sides } from "./shape";
export interface Frame {
  /** Optional coat field at longitudinal and two radial coordinates; last argument identifies forelimbs. */
  pattern?: (t: number, x: number, y: number, fore: boolean) => V;
  /** Before mirroring. */ fore: V;
  hind: V;
  /** Joint lanes, leg thickness, terminal volume (m). */ lane: number;
  radius: number;
  pad: number;
  /** Relative pastern and front elbow offsets. */ stance: number;
  bend: number;
  /** Linear pigments. */ upper: V;
  lower: V;
  toes: V;
  /** Terminal support anatomy. */ foot: "paw" | "hoof" | "cloven";
}
/** @param d - Construction. @param f - Limb proportions. Both ungulates and
 * digitigrade mammals carry weight through an elevated wrist/hock; one
 * reusable four-bone chain can have different terminal anatomy. */
export function legs(d: Anatomy, f: Frame) {
  for (const [s, side] of sides)
    for (const fore of [true, false]) {
      const id = side + (fore ? "Fore" : "Hind");
      const root = add(fore ? f.fore : f.hind, [s * f.lane, 0, 0]),
        [x, h, z] = root;
      const paw = f.foot === "paw",
        r = f.radius * (fore ? 0.91 : 1.06),
        pad = f.pad;
      const bend: V = [x, h * 0.61, z + (fore ? -1 : 1) * f.bend * h];
      const hock: V = [x, h * (fore ? 0.26 : 0.32), z + (fore ? 0.005 : -f.stance) * h];
      const foot: V = [x, pad * (paw ? 0.64 : 1.16), hock[2] + h * (fore ? 0.035 : 0.083)];
      d.joint(id, "root", root);
      d.joint(id + "Bend", id, bend);
      d.joint(id + "Hock", id + "Bend", hock);
      d.joint(id + "Foot", id + "Hock", foot);
      d.group(id, fore ? "foreleg" : "hindleg", "body", root);
      const rings: Ring[] = [
        [add(root, [0, 1.42 * r, 0]), 0, 0, "root"],
        [root, 1.06 * r, 1.44 * r, id],
        [mix(root, bend, 0.47), 0.87 * r, 1.35 * r, id],
        [bend, 0.65 * r, 0.91 * r, id + "Bend"],
        [mix(bend, hock, 0.45), r * 0.47, r * 0.56, id + "Bend"],
        [hock, 0.41 * r, 0.52 * r, id + "Hock"],
        [mix(hock, foot, 0.67), r * 0.32, r * 0.38, id + "Hock"],
        [foot, pad * 0.66, pad * 0.73, id + "Foot"],
        [add(foot, [0, -0.48 * pad, 0]), 0, 0, id + "Foot"],
      ];
      for (const [type, a, b] of [
        ["upper", 0, 3],
        ["lower", 3, 5],
        ["ankle", 5, 8],
      ] as const) {
        d.loft(
          id + "." + type,
          type,
          id,
          "fur",
          (t, x, y) => mix(f.pattern?.(t, x, y, fore) ?? f.upper, f.lower, fade((t - 0.3) * 3.1)),
          rings,
          { segment: [a, b], axis: [0, -1, 0] },
        );
      }
      const base = id + "Foot";
      d.soles.set(base, [x, 0, foot[2]]);
      const center = add(foot, [0, 0, pad * (paw ? 0.37 : 0.14)]);
      if (paw) {
        d.oval(base, "paw", id, "fur", f.toes, center, [pad, pad * 0.64, pad * 1.2], base);
        for (let n = 0; n < 4; n++) {
          const u = (n - 1.5) * 0.452,
            tip = add(center, [u * pad, -0.215 * pad, (1 - u * u * 0.75) * pad]);
          d.oval(
            base + ".toe" + String(n),
            "digit",
            base,
            "fur",
            f.toes,
            tip,
            [0.32 * pad, 0.42 * pad, 0.59 * pad],
            base,
            { last: 1, sides: [9, 6, 4], steps: [1, 1, 1] },
          );
          d.oval(
            base + ".claw" + String(n),
            "claw",
            base + ".toe" + String(n),
            "horn",
            rgb(0x493b38),
            add(tip, [0, -0.1 * pad, pad * 0.5]),
            [0.093 * pad, 0.11 * pad, 0.21 * pad],
            base,
            { last: 0, sides: [6, 5, 4], steps: [1, 1, 1] },
          );
        }
      } else {
        d.group(base, "paw", id, foot);
        for (const t of f.foot === "cloven" ? [-1, 1] : [0]) {
          const width = pad * (t ? 0.49 : 1),
            at = (y: number, z: number) => add(center, [0.51 * t * pad, (y - 1.16) * pad, z * pad]);
          d.loft(
            base + ".hoof" + String(t + 1),
            "digit",
            base,
            "horn",
            f.toes,
            [
              [at(1.64, 0), 0, 0, base],
              [at(1.28, 0), width * 0.67, pad * 0.81, base],
              [at(0.15, 0.24), width, pad * 1.19, base],
              [at(0, 0.24), 0, 0, base],
            ],
            { axis: [0, -1, 0] },
          );
        }
      }
    }
}
/** @param d - Body. @param points - Neutral centreline. @param radius - Half
 * width. @param color - Proximal and tip pigments. @param pattern - Optional
 * coat in bind space. A delayed wave can use the
 * same palette whether the neutral curve hangs straight down or curls up. */
export function tail(
  d: Anatomy,
  points: V[],
  radius: number,
  color: [V, V],
  pattern?: (t: number, x: number, y: number) => V,
) {
  const rings: Ring[] = points.map((p, i) => {
    const k = i / (points.length - 1),
      joint = "tail" + String(i);
    d.joint(joint, i ? "tail" + String(i - 1) : "root", p);
    const r = radius * (i === 0 || i === points.length - 1 ? 0 : Math.sin(k * Math.PI) ** 0.53);
    return [p, r, r * 1.17, joint];
  });
  d.loft(
    "tail",
    "tail",
    "body",
    "fur",
    (t, x, y) =>
      mix(pattern?.(t * 0.63, x, y) ?? color[0], color[1], fade(t * 3 - 1.94 + y * 0.44)),
    rings,
    { sides: [18, 10, 6], steps: pattern ? [8, 4, 2] : [3, 2, 1] },
  );
}
