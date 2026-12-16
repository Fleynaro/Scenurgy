import { along, mix, pair, prefix, smooth } from "../body/frame";
import { atlas, type Binding } from "./atlas";
import type { Draft, Skin, V } from "../mesh";
import type { Sculpt } from "./sculpt";

/** @param d - Assembled figure. @param f - Joint and garment dimensions.
 * @param lining - Dressed surface from the Studio body.
 * Cut a two-piece sleeve on the actual elbow and wrist axes. The cloth
 * bridges the biceps and the forearm rather than contracting at each tendon.
 * Cuffs follow the local forearm slope, even as arm length is edited. */
export function sleeves(d: Draft, f: Sculpt, lining: (f: Sculpt, v: Binding) => V) {
  const { p, w } = f,
    suit = p.top === "suit",
    bomber = p.top === "bomber";
  const length = 1 + f.reach;
  const shoulder = f.shoulder,
    elbow = along(shoulder, f.elbow, length),
    wrist = along(shoulder, f.wrist, length);
  // Measure normal to each edited segment. The maximum in a sleeve
  // band catches local muscle changes without baking the sculpt formula
  // into a second system. Keep a minimum ease even on a very narrow arm.
  let wristRadius = 27,
    foreRadius = 37,
    upperRadius = 44;
  const shift = f.span(),
    lift = f.length(shoulder[1]);
  for (const v of atlas().bindings) {
    if (v.region !== "leftUpperArm" && v.region !== "leftForearm") continue;
    const [x, y, z] = lining(f, v);
    const fore = y / f.scale - lift < elbow[1];
    const a = fore ? wrist : elbow,
      b = fore ? elbow : shoulder;
    const u = b[0] - a[0],
      vY = b[1] - a[1],
      wZ = b[2] - a[2];
    const dx = x / f.scale - shift - a[0],
      dy = y / f.scale - lift - a[1],
      dz = z / f.scale - a[2];
    const t = (dx * u + dy * vY + dz * wZ) / (u * u + vY * vY + wZ * wZ);
    const radius = Math.hypot(dx - t * u, dy - t * vY, dz - t * wZ);
    if (fore) {
      if (t < 0.18) wristRadius = Math.max(wristRadius, radius);
      else foreRadius = Math.max(foreRadius, radius);
    } else if (t < 0.5) upperRadius = Math.max(upperRadius, radius);
  }
  const ease = 5 * p.fit + (bomber ? 8 : suit ? 1 : 3);
  const cuff = wristRadius + 10 + 3 * p.fit;
  const forearm = foreRadius + 3 + ease;
  const arm = Math.max(forearm + 2, upperRadius * 0.94 + ease);
  const cap = Math.max(85 - 14 * w + ease, arm + 3);
  const cuffEnd = suit ? 0.08 : bomber ? 0.035 : 0.045;
  const cuffTop = cuffEnd + (bomber ? 0.18 : 0.045);
  // Ordinate is zero at wrist, one at elbow and two at the shoulder.
  // An extra ease fold above a knit cuff is specific to the gathered cut.
  const rings: readonly (readonly [number, number])[] = [
    [cuffTop, cuff + (bomber ? 6 : 2)],
    [cuffTop + 0.065, cuff + (bomber ? 25 : 4)],
    [0.51, mix(cuff, forearm, 0.69) + (bomber ? 12 : 0)],
    [0.78, forearm],
    [0.89, forearm - 2],
    [1, mix(forearm, arm, 0.28)],
    [1.11, mix(forearm, arm, 0.65)],
    [1.4, arm],
    [1.7, mix(arm, cap, 0.52)],
    [1.92, cap],
    [2.08, cap * 0.96],
    [2.25, cap * 0.77],
    [2.29, cap * 0.47],
    [2.29, cap * 0.21],
  ];
  for (const side of [-1, 1] as const) {
    const name = prefix(side),
      id = "top." + name + "Sleeve";
    const at = (u: number, t: number, r: number): readonly [V, Skin] => {
      const [x, y, z] = t <= 1 ? along(wrist, elbow, t) : along(elbow, shoulder, t - 1);
      const theta = 2 * Math.PI * u,
        dx = Math.sin(theta) * r,
        dz = Math.cos(theta) * r;
      // The outside of a sloping sleeve sits higher. Relax that tilt near
      // the crown, where the seam beds into the shoulder pad instead.
      const slope = (wrist[0] - elbow[0]) / (elbow[1] - wrist[1]);
      const bend = (wrist[2] - elbow[2]) / (elbow[1] - wrist[1]);
      const tilt = mix(slope, 0.4, smooth(0.5, 1.4, t)) * dx + bend * dz * smooth(1.2, 0.6, t);
      const yOffset = tilt * smooth(2.09, 1.35, t) - smooth(2, 2.3, t) * 12 * w;
      const ax = x + f.span() + dx,
        ay = y + f.length(shoulder[1]) + yOffset;
      const skin =
        t < 1.42
          ? pair(name + "Forearm", name + "UpperArm", smooth(0.78, 1.22, t + yOffset / 235))
          : pair(
              name + "UpperArm",
              name + "Shoulder",
              smooth(1.53, 2.19, t) * smooth(63, -45, ax - shoulder[0] - f.span()),
            );
      return [
        f.metres(side * ax, ay, z + dz - 11 * smooth(1, 1.55, t) * smooth(1.98, 1.55, t)),
        skin,
      ];
    };
    const n = [20, 14, 9] as const;
    d.part(id, "Sleeve", "top", at(0, 1, 0)[0], "shirt", 2, (m, l) => {
      m.grid(
        n[l],
        rings.length - 1,
        (u, v) => {
          const ring = rings[Math.round(v * (rings.length - 1))];
          if (!ring) throw Error("Incomplete sleeve pattern");
          return m.vertex(...at(u, ring[0], ring[1]));
        },
        true,
        side < 0,
      );
    });
    const band = (part: string, paint: string, from: number, to: number, a: number, b: number) => {
      d.part(part, "Cuff", id, at(0, from, 0)[0], paint, 2, (m, l) => {
        m.grid(
          n[l],
          2,
          (u, v) => m.vertex(...at(u, v === 1 ? to : from, v === 0 ? 0.68 * a : v === 0.5 ? a : b)),
          true,
          side < 0,
        );
      });
    };
    band(id + ".cuff", "shirtTrim", cuffEnd, cuffTop, cuff, cuff + (bomber ? 6 : 2));
    if (suit) {
      band(id + ".linen", "dressShirt", 0.026, cuffEnd + 0.016, cuff - 6, cuff - 5);
      // Three dark buttons follow the sleeve vent. Measure
      // their centres off the same sloping cuff rather than world Y.
      for (let i = 0; i < 3; i++) {
        const t = 0.16 + 0.06 * i;
        const radius =
          t < 0.19
            ? cuff + 2 + (2 * (t - 0.125)) / 0.065
            : mix(cuff + 4, mix(cuff, forearm, 0.69), (t - 0.19) / 0.32);
        const [centre, skin] = at(0.21, t, radius + 1);
        d.part(id + ".button" + String(i + 1), "Button", id, centre, "button", 1, (m, l) => {
          m.ellipsoid(centre, f.metres(3, 5.5, 5.5), l === 0 ? 8 : 6, 4, skin);
        });
      }
    }
  }
}
