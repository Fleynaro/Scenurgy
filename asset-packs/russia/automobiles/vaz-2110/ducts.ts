import type { Paint, Pen, V } from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import type { TenParameters } from "./parameters";

/** @param m - Requested distance and quality.
 * @param id - Intake or grille.
 * @param p - Louver and lens configuration.
 * @returns Nothing. The black radiator is behind the intake, not a flat
 * dark rectangle outside the rolled aperture. Fit each blade independently. */
export function intakes(m: Pen, id: string, p: TenParameters) {
  const lift = p.ride / 1000;
  if (id === "front.inlet") {
    const shift = p.apronDrop / 1000;
    const gap = 0.52 / (p.intakeDividers + 1);
    m.box("void", [0, 0.228 + lift - shift, 1.983], [0.556, 0.084, 0.024]);
    for (let k = 1; k <= p.intakeDividers; k++) {
      const x = -0.26 + k * gap;
      m.box(
        p.apron === "contrast" ? "accent" : p.apron === "carbon" ? "carbon" : "body",
        [x, 0.23 + lift - shift, 2.023 - 0.16 * x * x],
        [0.021, 0.093, 0.076],
        0.16,
      );
    }
  }
  if (id !== "front.grille") return;
  const height = p.bonnetGrille === "letterbox" ? 0.038 : 0.082;
  const y = 0.532 + lift + 0.5 * (height - 0.038);
  const slot = (x: number, v: number, d: number): V => [
    x,
    y + v,
    2.032 - 0.147 * x * x - 0.508 * v + d,
  ];
  const draw = (coat: Paint, x: number, dx: number, h: number, d: number, up = 0) => {
    m.face(
      coat,
      [0, 0.54, 1],
      slot(x, up - h, d),
      slot(x + dx, up - h, d),
      slot(x + dx, up + h, d),
      slot(x, up + h, d),
    );
  };
  for (let i = 0; i < 8; i++) draw("void", -0.238 + 0.0595 * i, 0.0595, height * 0.56, 0.003);
  if (m.level === 2) return;
  for (let j = 1; j <= p.grilleBars; j++) {
    const x = 0.47 * (j / (p.grilleBars + 1) - 0.5);
    draw("plastic", x - 0.002, 0.004, height * 0.51, 0.008);
  }
  if (p.bonnetGrille !== "letterbox") {
    const count = p.bonnetGrille === "mesh" ? 4 : 2;
    for (let j = 1; j <= count; j++) {
      const h = height * (j / (count + 1) - 0.5);
      for (let i = 0; i < 8; i++)
        draw(
          p.bonnetGrille === "mesh" ? "gunmetal" : "chrome",
          -0.237 + 0.05925 * i,
          0.05925,
          0.0018,
          0.011,
          h,
        );
    }
  }
}
