import {
  curveSamples,
  deck,
  doorBays,
  glasshouse,
  side,
  type Car,
  type Paint,
  type V,
} from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import type { VazParameters } from "./parameters";

/** @param car - Shared shell and attachment diagrams.
 * @param p - Owner options, not a saloon-series discriminator.
 * @returns Nothing. Register on existing moving owners rather than on one
 * long static strip. In particular every grille on the hood moves with it. */
export function classicFittings(car: Car, p: VazParameters) {
  const { d } = car,
    at = glasshouse(car);
  const bays = doorBays(car);
  for (const s of [-1, 1]) {
    const key = car.isLeft(s) ? "left" : "right";
    if (p.cowlVents) {
      const x = 0.412 * s;
      car.add(
        "bonnet." + key + "Cowl",
        "HoodVent",
        deck(car, 1, x, 0.117),
        ["rubber", "plastic"],
        (m) => {
          // Both ends sit inside the actual hinge cut (0.046 .. 0.965).
          // Project the blades onto the lid instead of floating above its crown.
          const pt = (u: number, t: number, h: number) => deck(car, 1, x + u, t, h);
          m.face(
            "rubber",
            [0, 1, 0],
            pt(-0.132, 0.072, 0.006),
            pt(0.132, 0.072, 0.006),
            pt(0.132, 0.166, 0.006),
            pt(-0.132, 0.166, 0.006),
          );
          const n = m.level ? 5 : 13;
          for (let i = 0; i < n; i++) {
            const u = ((i + 0.5) / n - 0.5) * 0.259;
            m.rod("plastic", pt(u, 0.073, 0.008), pt(u, 0.165, 0.008), 0.004, 5);
          }
        },
        1,
      );
    }
    if (p.quarterBars) {
      for (const front of [false, true]) {
        // Keep the two dividers vertical despite rake. Solve the side patch
        // at each row for the same longitudinal station (bounded bisection).
        const low = front ? 0.787 : d.survey?.quarter ? 0.35 : 0.217,
          z = at(s, low, 0.068)[2];
        const pt = (h: number, offset: number): V => {
          let a = front ? 0.535 : d.survey?.quarter ? 0.298 : 0.138,
            b = front ? 0.91 : 0.459;
          for (let j = 0; j < 12; j++) {
            const m = (a + b) * 0.5;
            if (at(s, m, h)[2] < z) a = m;
            else b = m;
          }
          const [x, y, f] = at(s, (a + b) / 2, h);
          return [x + s * offset, y, f];
        };
        const id = "cabin." + key + (front ? ".front" : ".rear") + ".divider";
        car.add(id, "WindowMoulding", pt(0.5, 0), ["rubber", "trim"], (m) => {
          const rows = m.level === 0 ? 4 : 2;
          for (let i = 0; i < rows; i++) {
            const a = 0.054 + (i * 0.857) / rows,
              b = a + 0.857 / rows;
            m.rod("rubber", pt(a, 0), pt(b, 0), 0.013, 6);
            m.rod("trim", pt(a, 0.012), pt(b, 0.012), 0.007, 6);
          }
        });
      }
    }
    if (p.waistStrip !== "pressed") {
      const stock: Paint = p.waistStrip === "polished" ? "trim" : "plastic";
      const first = bays[0],
        last = bays[bays.length - 1];
      if (!first || !last) throw Error("A moulding must have a door aperture");
      const rails: readonly [string, number, number][] = [
        [key + "Quarter", -1.868, first.from],
        ...bays.map((b): [string, number, number] => [
          key + (b.front ? "FrontDoor" : "RearDoor"),
          b.from,
          b.to,
        ]),
        [key + "Fender", last.to, 1.763],
      ];
      for (const [owner, from, to] of rails) {
        // The stainless strip passes above the arch crown. At a door seam
        // recess each end by 4 mm so the hinge does not span its neighbour.
        const point = (u: number) =>
          side(car, s, from + 0.004 + u * (to - from - 0.008), 0.804, 0.011);
        car.add(owner + ".bright", "BumperMoulding", point(0.5), [stock], (m) => {
          const n = m.level === 2 ? 2 : m.level === 1 ? 4 : 8;
          for (let i = 0; i < n; i++)
            m.rod(stock, point(i / n), point((i + 1) / n), 0.009, m.level ? 4 : 7);
        });
      }
    }
    if (p.capSize > 0)
      for (const [axle, z] of [
        ["front", d.front],
        ["rear", d.rear],
      ] as const) {
        // This is a bolt-on shell, hence a child of the real wheel hub. Each
        // dish follows roll, suspension travel, steering and damage together.
        const id = axle + (car.isLeft(s) ? "Left" : "Right") + ".hub.cover";
        const radius = d.rim * (0.18 + 0.0079 * p.capSize);
        const face = (angle: number, scale: number, h: number): V => [
          s * (d.track + d.tyre * 0.476 + h),
          d.r + Math.cos(angle) * radius * scale,
          z + Math.sin(angle) * radius * scale,
        ];
        car.add(id, "HubCap", face(0, 0, 0), ["rim", "chrome"], (m) => {
          const n = curveSamples(m, [12, 20, 36, 48], [10, 12, 14, 18], 8);
          for (let j = 0; j < n; j++) {
            const a = (2 * Math.PI * j) / n,
              b = (2 * Math.PI * (j + 1)) / n;
            const normal: V = [s, 0, 0];
            m.face("rim", normal, face(0, 0, 0.021), face(a, 0.8, 0.015), face(b, 0.8, 0.015));
            m.face(
              "rim",
              normal,
              face(a, 0.8, 0.015),
              face(b, 0.8, 0.015),
              face(b, 1, 0.002),
              face(a, 1, 0.002),
            );
            m.face(
              "chrome",
              normal,
              face(a, 1, 0.002),
              face(b, 1, 0.002),
              face(b, 0.988, -0.014),
              face(a, 0.988, -0.014),
            );
          }
        });
      }
  }
}
