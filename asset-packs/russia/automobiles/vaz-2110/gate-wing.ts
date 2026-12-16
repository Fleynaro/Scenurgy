import {
  curveSamples,
  deck,
  glasshouse,
  type Car,
  type Paint,
  type V,
} from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import type { TenParameters } from "./parameters";

/** @param car - Short, partially glazed fifth door.
 * @param p - Editable profile and standoff.
 * @returns Nothing. The production 112 wing sits at the *bottom* of the
 * rear screen. The shared short-deck heuristic puts a wing on the roof.
 * Derive this bearing surface from the same cap and glass stations as the
 * fabricated liftgate and keep every foot and end under the moving owner. */
export function gateWing(car: Car, p: TenParameters) {
  if (p.spoiler === "none" || p.bodyStyle === "wagon") return;
  const pane = glasshouse(car),
    low = p.spoiler === "lip",
    tall = p.spoiler === "track";
  const finish: Paint = tall ? "carbon" : "body";
  const mount = (s: number): V => {
    if (p.bodyStyle === "sedan") {
      if (p.sideDoors === "two") return deck(car, -1, s * 0.729, 0.819);
      // Beyond z=-1.94 the new stamped lid starts to fold into its
      // vertical face. Place both feet on the horizontal crown instead of
      // letting the outer tongue pierce the script on the rolled return.
      const x = s * 0.532;
      return [x, 0.996 + p.ride / 1000 - 0.043 * x * x, -1.891 + 0.021 * s * s];
    }
    const a = pane(s, 0, 0),
      b = car.d.end(-1, s * 0.743, 1);
    return [a[0] * 0.52 + b[0] * 0.48, a[1] * 0.52 + b[1] * 0.48, a[2] * 0.52 + b[2] * 0.48];
  };
  const [, h, z] = mount(0);
  const span = tall ? 0.714 : 0.649,
    rise = p.spoilerHeight / 100;
  const y = h + (low ? 0.022 + 0.016 * rise : tall ? 0.117 + 0.146 * rise : 0.05 + 0.08 * rise);
  const chord = tall ? 0.18 : low ? 0.067 : 0.115;
  const pt = (u: number, v: number, upper: boolean): V => {
    const y0 = low && !upper ? h - 0.018 : y + (tall ? 0.045 : 0.025) * (v - 0.34) + 0.013 * u * u;
    const thick = upper ? 0.011 + 0.078 * v * (1 - v) : 0;
    return [span * u, y0 + thick, z + chord * (0.21 - v) + 0.019 * u * u];
  };
  car.add("boot.wing", "RearSpoiler", pt(0, 0.5, true), [finish], (m) => {
    const n = curveSamples(m, [4, 8, 12, 16], [4, 4, 6, 8], 4),
      rows = m.level ? 2 : 5;
    for (let i = 0; i < n; i++) {
      const a = (2 * i) / n - 1,
        b = (2 * (i + 1)) / n - 1;
      for (const v of [0, 1])
        m.face(
          finish,
          [0, 0, v === 0 ? 1 : -1],
          pt(a, v, true),
          pt(a, v, false),
          pt(b, v, false),
          pt(b, v, true),
        );
      for (let j = 0; j < rows; j++) {
        const l = j / rows,
          r = (j + 1) / rows;
        for (const up of [true, false])
          m.face(
            finish,
            [0, up ? 1 : -1, 0],
            pt(a, l, up),
            pt(b, l, up),
            pt(b, r, up),
            pt(a, r, up),
          );
        if (i === 0)
          for (const s of [-1, 1])
            m.face(
              finish,
              [s, 0, 0],
              pt(s, l, true),
              pt(s, r, true),
              pt(s, r, false),
              pt(s, l, false),
            );
      }
    }
  });
  if (low) return;
  if (!tall)
    car.add(
      "boot.wing.stop",
      "TailLamp",
      pt(0, 1, true),
      ["rubber", "red"],
      (m) => {
        const [x, b, z] = pt(0, 1, true);
        m.box("rubber", [x, b - 0.004, z], [0.25, 0.02, 0.016]);
        m.box("red", [x, b - 0.004, z - 0.009], [0.232, 0.014, 0.008]);
      },
      1,
    );
  for (const s of [-1, 1]) {
    const [x, floor, foot] = mount(s * (tall ? 0.64 : 0.88));
    const tongue = (u: number, v: number): V => [
      x + u * (tall ? 0.022 : 0.045),
      floor - 0.018,
      foot + v * (tall ? 0.032 : 0.049),
    ];
    const top = (u: number, v: number): V => {
      const [a, b, c] = pt((x + u * 0.013) / span, 0.49 - v * 0.285, false);
      return [a, b + 0.005, c];
    };
    car.add(
      "boot.wing." + (car.isLeft(s) ? "left" : "right"),
      "SpoilerBracket",
      [x, floor, foot],
      [finish],
      (m) => {
        for (const e of [-1, 1]) {
          m.face(finish, [e, 0, 0], tongue(e, -1), tongue(e, 1), top(e, 1), top(e, -1));
          m.face(finish, [0, 0, e], tongue(-1, e), tongue(1, e), top(1, e), top(-1, e));
        }
      },
    );
  }
}
