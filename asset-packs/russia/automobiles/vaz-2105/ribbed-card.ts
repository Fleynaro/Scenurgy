import { curveSamples, type Car, type V } from "@scenurgy/vehicles-pack/automobiles/coachbuilder";

/** @param car - Door owner and glasshouse dimensions.
 * @param id - The stock card path inside the door's existing hinge domain.
 * @param s - Outboard X sign. @param y - Card centre above road (metres).
 * @param z - Door centre along the body. @param width - Clear seam-to-seam interval.
 * @returns Nothing. Fit padded ribs to the inner surface of the real liner.
 * The pull, manual winder and door release are separate pickable pieces.
 * All offsets below are measured inwards from the same moving liner plane. */
export function ribbedCard(car: Car, id: string, s: number, y: number, z: number, width: number) {
  const pt = (depth: number, up: number, along: number): V => [
    s * (car.d.glassWidth - 0.022 - depth),
    y + up,
    z + along,
  ];
  car.add(
    id,
    "DoorCard",
    pt(0.009, 0, 0),
    ["dash", "black"],
    (m) => {
      m.box("dash", pt(0.007, 0, 0), [0.018, 0.392, width]);
      m.box("black", pt(0.012, 0.174, 0), [0.03, 0.052, width]);
      if (m.level) return;
      const n = curveSamples(m, [2, 4, 6, 8], [2, 2, 2, 2], 2);
      for (let j = 0; j < 5; j++) {
        const cy = 0.11 - j * 0.067;
        // Sewn channels have a shallow convex cross-section. Stop them short
        // of the outer seams so the edge of the backing remains visible.
        const row = (i: number, side: number): V => {
          const u = (2 * i) / n - 1;
          return pt(0.016 + 0.008 * (1 - u * u), cy + 0.03 * u, side * width * 0.476);
        };
        for (let i = 0; i < n; i++)
          m.face("black", [-s, 0, 0], row(i, -1), row(i, 1), row(i + 1, 1), row(i + 1, -1));
      }
    },
    1,
  );
  car.add(
    id + ".pull",
    "Armrest",
    pt(0.052, -0.039, 0),
    ["black", "plastic"],
    (m) => {
      const low = pt(0.06, -0.038, width * 0.067);
      const high = pt(0.044, 0.101, width * 0.193);
      m.box("black", pt(0.04, -0.039, -width * 0.092), [0.064, 0.043, width * 0.354]);
      m.rod("black", low, high, 0.018, curveSamples(m, [6, 8, 10, 14], [5, 6, 6, 8], 5));
      m.box("plastic", pt(0.028, 0.102, width * 0.193), [0.048, 0.041, 0.049]);
    },
    1,
  );
  const crank = width * 0.316;
  car.add(
    id + ".winder",
    "WindowCrank",
    pt(0.032, 0.021, crank),
    ["black", "trim"],
    (m) => {
      m.rod("trim", pt(0.014, 0.021, crank), pt(0.032, 0.021, crank), 0.023, 12);
      m.rod("black", pt(0.034, 0.021, crank), pt(0.041, -0.051, crank + 0.04), 0.011);
      m.rod("black", pt(0.041, -0.051, crank + 0.04), pt(0.069, -0.051, crank + 0.04), 0.016);
    },
    0,
  );
  car.add(
    id + ".latch",
    "InteriorDoorRelease",
    pt(0.027, 0.092, -0.036),
    ["black", "plastic"],
    (m) => {
      m.box("black", pt(0.023, 0.092, -0.036), [0.018, 0.051, 0.122]);
      m.box("plastic", pt(0.035, 0.096, -0.036), [0.011, 0.015, 0.094]);
    },
    0,
  );
}
