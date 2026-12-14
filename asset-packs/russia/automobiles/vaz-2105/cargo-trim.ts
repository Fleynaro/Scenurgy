import {
  deck,
  curveSamples,
  type Car,
  type V,
} from "@scenurgy/vehicles-pack/automobiles/coachbuilder";

/** @param car - Sedan shell with its service aperture already punched.
 * @param pt - Local coordinates on the common luggage well.
 * @param half - Half-width of the floor. @param h - Clear height.
 * @param length - Clear depth. @param spare - Cover the left spare pocket.
 * @param mat - Separate removable floor mat.
 * @returns Nothing. The existing tub closes all four walls. The carpeted
 * option models the covers, not a second copy of hidden service fittings.
 * The right tank arch takes more room than the spare pocket. */
export function cargoTrim(
  car: Car,
  pt: (x: number, y: number, t: number) => V,
  half: number,
  h: number,
  length: number,
  spare: boolean,
  mat: boolean,
) {
  car.add("cargoWell.floor", "CargoLiner", pt(0, 0.02, 0), ["seat", "black", "trim"], (m) => {
    m.box("seat", pt(0, 0.015, 0), [half * 1.992, h * 0.029, length * 0.991]);
    m.box("seat", pt(0, 0.043, 0.437), [half * 1.723, h * 0.052, length * 0.108]);
    m.box("trim", pt(0, 0.076, -0.472), [0.092, 0.023, 0.025]);
    m.box("black", pt(0, 0.081, -0.483), [0.045, 0.014, 0.022]);
    // Separate access seams run around the replaceable central floor section.
    if (!m.level)
      for (const s of [-1, 1])
        m.box("black", pt(s * 0.548, 0.029, -0.028), [0.003, 0.001, length * 0.821]);
    if (mat) m.box("black", pt(0, 0.038, -0.026), [half * 1.07, 0.009, length * 0.794]);
  });
  for (const s of [-1, 1]) {
    const span = s > 0 ? 0.377 : spare ? 0.246 : 0.103;
    car.add(
      s > 0 ? "cargoWell.rightArch" : "cargoWell.leftArch",
      "CargoLiner",
      pt(s * (1 - span), 0.47, 0),
      ["seat"],
      (m) => {
        const count = curveSamples(m, [2, 4, 6, 9], [2, 3, 3, 4], 2);
        // An extruded, rolled corner. Both cut ends extend through the sloping
        // well walls, so there is no line of sight behind the decorative arch.
        const edge = (i: number, t: number): V => {
          const angle = ((Math.PI / 2) * i) / count;
          const x = 1 - span + span * 0.41 * (1 - Math.cos(angle));
          const crown = (s > 0 ? 0.804 : 0.721) + t * 0.089;
          return pt(s * x, crown - 0.231 + 0.231 * Math.sin(angle), t);
        };
        const near = -0.577,
          far = 0.577;
        m.face(
          "seat",
          [s, 0, 0],
          pt(s * (1 - span), 0.016, near),
          edge(0, near),
          edge(0, far),
          pt(s * (1 - span), 0.016, far),
        );
        for (let i = 0; i < count; i++)
          m.face(
            "seat",
            [s, 1, 0],
            edge(i, near),
            edge(i + 1, near),
            edge(i + 1, far),
            edge(i, far),
          );
        const wall = (t: number): V => pt(s * 1.132, (s > 0 ? 0.804 : 0.721) + t * 0.089, t);
        m.face("seat", [0, 1, 0], edge(count, near), edge(count, far), wall(far), wall(near));
      },
    );
  }
  // The inner lid stamping is recessed 14 mm relative to the outer skin.
  // Stay within the cut rails (0.046..0.965, +/-0.91) and below that skin.
  const pad = (u: number, t: number) => deck(car, -1, u, t, -0.0205);
  car.add("boot.carpet", "CargoLiner", pad(0, 0.5), ["seat", "black", "trim"], (m) => {
    const n = m.level === 0 ? 12 : m.level === 1 ? 8 : 6;
    const ptL = (i: number, j: number) => {
      const t = j / n,
        x = i / n;
      const rounding = Math.max(0, Math.abs(2 * t - 1) - 0.786);
      return pad((2 * x - 1) * (0.875 - 0.65 * rounding ** 2), 0.077 + t * 0.849);
    };
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++)
        m.face("seat", [0, -1, 0], ptL(i, j), ptL(i + 1, j), ptL(i + 1, j + 1), ptL(i, j + 1));
    if (m.level) return;
    const [x, y, z] = pad(0, 0.893);
    m.box("black", [x, y - 0.012, z], [0.057, 0.023, 0.043]);
    m.box("trim", [x, y - 0.021, z - 0.019], [0.021, 0.025, 0.017]);
    for (const s of [-1, 1])
      for (const t of [0.13, 0.51, 0.865]) {
        const [a, b, c] = pad(0.797 * s, t);
        m.rod("black", [a, b + 0.005, c], [a, b - 0.002, c], 0.0065, 8);
      }
  });
}
