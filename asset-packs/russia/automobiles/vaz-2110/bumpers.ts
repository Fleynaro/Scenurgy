import {
  curveSamples,
  numberPlate,
  type Car,
  type V,
  type Paint,
} from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import type { TenParameters } from "./parameters";
import { bumperDepth } from "./survey";

/** @param car - Surveyed body. @param p - Moulding options.
 * @param end - Nose +1, tail -1. @returns Nothing.
 * Moulded bumpers carry a real recessed plate and wrap to the wheel houses.
 * Eighteen control stations define the angle of the return, not a generic cuboid.
 * The middle of each cheek, not the plate or tuning strip, sets overall length. */
export function bumper(car: Car, p: TenParameters, end: number) {
  const { d } = car,
    f = end === 1,
    root = f ? "front" : "rear",
    tip = d.nose + bumperDepth;
  const skin: Paint =
    p.bumperTrim === "painted" ? "body" : p.bumperTrim === "black" ? "plastic" : "accent";
  const lowerSkin: Paint =
    p.apron === "matching"
      ? skin
      : p.apron === "contrast"
        ? "accent"
        : p.apron === "carbon"
          ? "carbon"
          : "body";
  const stop = Math.abs(f ? d.front : d.rear) + d.r + d.gap + 0.009;
  const height = f ? 0.359 : 0.357;
  const drop = p.apronDrop / 1000;
  const recess = f ? 0.018 : 0.042 + (d.survey?.rearRake ?? 0) * 0.17;
  // The registration boss must lie INSIDE a shallow bowl, not on a
  // vertical notch cut through the entire crown. Use the same datum as
  // numberPlate. Account for the rear panel's rake on long fifth doors.
  const plateRow = d.survey?.plateFractions?.[f ? 0 : 1] ?? 0.3;
  const centre = d.end(end, 0, plateRow)[1] - d.floor;
  const perimeter = [
    [0, tip],
    [0.231, tip],
    [0.244, tip],
    [0.257, tip],
    [0.278, tip],
    [0.301, tip],
    [0.326, tip],
    [0.354, tip],
    [0.467, tip - 0.002],
    [0.56, tip - 0.007],
    [0.644, tip - 0.014],
    [0.719, tip - 0.032],
    [0.769, tip - 0.054],
    [0.804, tip - 0.085],
    [0.828, tip - 0.13],
    [0.838, tip - 0.19],
    [0.841, tip - 0.244],
    [0.843, (tip - 0.233 + stop) * 0.5],
    [0.844, stop],
  ] as const;
  // Small valley between the lower cladding and the smooth main beam.
  // The upper return overlaps the actual steel, including the swept tail.
  const sections = [
    [-0.008 - drop, 0.068],
    [0.012 - drop, 0.051],
    [0.043 - drop * 0.7, 0.039],
    [0.083 - drop * 0.4, 0.024],
    [0.125, 0.011],
    [0.134, 0.012],
    [0.138, 0.017],
    [0.142, 0.008],
    [0.151, 0.004],
    [0.163, 0.003],
    [0.181, 0.001],
    [0.205, 0],
    [0.233, 0],
    [0.258, 0.001],
    [0.279, 0.002],
    [0.294, 0.004],
    [0.307, 0.006],
    [0.318, 0.009],
    [0.329, 0.013],
    [0.34, 0.02],
    [height - 0.007, 0.033],
    [height, 0.054],
    [height - 0.014, 0.19],
  ] as const;
  const cove = (x: number, y: number) => {
    if (x > 0.355) return 0;
    const offset = Math.max(0, Math.abs(y - centre) - 0.051);
    const edge = (f ? 0.246 : 0.254) + p.plateCove * 0.018 - 0.52 * offset;
    const distance = Math.hypot(Math.max(0, x - edge), offset * 1.62);
    const t = Math.min(1, distance / (0.035 + p.plateCove * 0.023));
    return recess * (1 - t * t * (3 - 2 * t));
  };
  car.add(
    root,
    "Bumper",
    [0, d.floor + 0.19, end * tip],
    [...new Set<Paint>([skin, lowerSkin, "rubber"])],
    (m) => {
      // Keep the lip, peak length and pocket at every LOD. Distance
      // changes only the number of intermediate samples.
      const arc =
        m.level === 2
          ? perimeter.filter((_, i) => [0, 1, 6, 7, 10, 12, 14, 15, 18].includes(i))
          : m.level === 1
            ? perimeter.filter((_, i) => ![2, 4, 8, 13, 17].includes(i))
            : perimeter;
      const levels =
        m.level === 2
          ? sections.filter((_, i) => [0, 4, 6, 8, 11, 14, 18, 21, 22].includes(i))
          : m.level === 1
            ? sections.filter((_, i) => ![1, 3, 5, 7, 9, 12, 15, 17, 19].includes(i))
            : sections;
      for (const s of [-1, 1])
        for (let i = 1; i < arc.length; i++) {
          const a = arc[i - 1],
            b = arc[i];
          if (!a || !b) continue;
          const point = ([x, z]: typeof a, [y, t]: (typeof levels)[number]): V => {
            const r = Math.min(1, Math.max(0, (x - 0.657) / 0.18));
            const roll = Math.max(0, Math.min(1, (z - stop) / 0.205));
            // Inset must be constant down the nearly parallel flanks.
            // Coupling it to roll folds the last quadrilateral over its
            // diagonal. The lateral derivative is at least 1 - 0.19*0.54/0.18,
            // the axial one at least 1 - 0.19/0.205, both strictly positive.
            const lipPull = 0.54 * t;
            return [s * (x - r * lipPull), d.floor + y, end * (z - t * roll - cove(x, y))];
          };
          for (let j = 1; j < levels.length; j++) {
            const lo = levels[j - 1],
              hi = levels[j];
            if (!lo || !hi) continue;
            const n: V =
              j === levels.length - 1 ? [0, 1, 0] : [s * (a[1] - b[1]), 0, end * (b[0] - a[0])];
            const a0 = point(a, lo),
              b0 = point(b, lo),
              a1 = point(a, hi),
              b1 = point(b, hi);
            // Average tangents of the measured stations, not the faces. A
            // glossy moulding should roll around the wing, but still break
            // cleanly at the inward return and the plate recess.
            const normal = (v: V): V => {
              const k = v === a0 || v === a1 ? i - 1 : i;
              const l = v === a0 || v === b0 ? j - 1 : j;
              const left = arc[Math.max(0, k - 1)],
                right = arc[Math.min(k + 1, arc.length - 1)];
              const below = levels[Math.max(0, l - 1)],
                above = levels[Math.min(l + 1, levels.length - 1)];
              const r = arc[k],
                t = levels[l];
              if (!left || !right || !below || !above || !r || !t) return n;
              const [x0, , z0] = point(left, t),
                [x1, , z1] = point(right, t);
              const [u0, h0, w0] = point(r, below),
                [u1, h1, w1] = point(r, above);
              const dx = x1 - x0,
                dz = z1 - z0,
                dy = h1 - h0,
                dir = s * end;
              return [-dir * dz * dy, dir * (dz * (u1 - u0) - dx * (w1 - w0)), dir * dx * dy];
            };
            m.face(
              hi[0] <= 0.138 ? lowerSkin : skin,
              n,
              a0,
              b0,
              b1,
              a1,
              j === levels.length - 1 ? undefined : normal,
            );
          }
          const low = sections[0];
          const lower = (v: typeof a): V => [
            s * v[0] * 0.886,
            d.floor + 0.005,
            end * (v[1] - 0.15),
          ];
          m.face("rubber", [0, -1, 0], point(a, low), point(b, low), lower(b), lower(a));
        }
    },
  );
  if (p.plate) numberPlate(car, end, root);
  if (!f) return;
  const pt = (x: number, y: number, depth: number): V => [x, d.floor + y, tip - depth];
  car.add("front.inlet", "RadiatorGrille", pt(0, 0.088, 0.026), ["void", "gunmetal", skin], (m) => {
    m.face(
      "void",
      [0, 0, 1],
      pt(-0.284, 0.038 - drop * 0.7, 0.038),
      pt(0.284, 0.038 - drop * 0.7, 0.038),
      pt(0.307, 0.136, 0.002),
      pt(-0.307, 0.136, 0.002),
    );
    if (!m.level)
      for (let i = 1; i < 4; i++)
        m.box("gunmetal", pt(0, 0.039 + 0.023 * i, 0.038 - i * 0.009), [0.565, 0.005, 0.009]);
    for (let i = 0; i < p.intakeDividers; i++)
      m.box(
        skin,
        pt(((i + 1) / (p.intakeDividers + 1) - 0.5) * 0.59, 0.088 - drop * 0.35, 0.034),
        [0.029, 0.11 + drop * 0.7, 0.049],
        0.26,
      );
  });
  if (p.splitter)
    car.add("front.splitter", "Splitter", pt(0, -0.022 - drop, 0.035), ["carbon"], (m) => {
      m.box("carbon", pt(0, -0.014 - drop, 0.091), [1.47, 0.032, 0.174]);
    });
  for (const s of [-1, 1]) {
    const which = car.isLeft(s) ? "left" : "right";
    const x = s * 0.509;
    car.add(
      "front." + which + "Duct",
      "RadiatorGrille",
      pt(x, 0.096, 0.021),
      ["void", "plastic"],
      (m) => {
        if (p.fogLights) {
          m.box("plastic", pt(x, 0.087, 0.035), [0.168, 0.103, 0.033], 0.269);
          m.box("void", pt(x, 0.087, 0.019), [0.139, 0.082, 0.009], 0.269);
        } else {
          const n = curveSamples(m, [8, 10, 14, 20], [6, 8, 8, 10], 6);
          m.rod("plastic", pt(x, 0.094, 0.047), pt(x, 0.094, 0.018), 0.033, n);
          m.rod("void", pt(x, 0.094, 0.019), pt(x, 0.094, 0.013), 0.024, n);
        }
      },
    );
    if (p.fogLights)
      car.add(
        "front." + which + "Fog",
        "FogLamp",
        pt(x, 0.094, 0.009),
        ["fog", "reflector"],
        (m) => {
          m.box("reflector", pt(x, 0.094, 0.016), [0.121, 0.068, 0.012], 0.24);
          m.box("fog", pt(x, 0.094, 0.011), [0.109, 0.056, 0.009], 0.24);
        },
      );
  }
}
