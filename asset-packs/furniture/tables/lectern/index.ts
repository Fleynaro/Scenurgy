import { FurnitureBuilder, register } from "../../catalog/provider";
import {
  studio,
  dial,
  count,
  turning,
  hardware,
  oak,
  ebony,
  walnut,
  type Inputs,
} from "../../catalog/stock";
import { type Workshop, side, sides } from "../../catalog/workshop";
import { add, euler, rotate } from "../../catalog/mesh";

/** Centimetre-stepped body envelope, independent finish channels and joinery ratios. */
const controls = {
  ...studio([0.66, 1.17, 0.52]),
  ...hardware,
  ...turning,
  angle: dial("Reading slope (degrees)", 22, 8, 43, 1),
  base: dial("Footprint / width", 0.74, 0.53, 1),
  flutes: count("Vertical reeds", 10, 0, 16),
  sill: dial("Page stop height / depth", 0.073, 0.03, 0.11, 0.001),
  lip: dial("Tray thickness / depth", 0.054, 0.034, 0.086, 0.002),
  ring: dial("Metal collar / height", 0.034, 0, 0.08, 0.002),
};
/** An inclined book cradle with raised stops crowns a fluted column, solid plinth and projecting cornice. */
export class LecternBuilder extends FurnitureBuilder<typeof controls> {
  /** @param b - Material-blind workshop in right-handed metres. @param p - Checked physical controls. */
  override compose(b: Workshop, p: Inputs<typeof controls>) {
    const { width: w, height: h, depth: d } = p;
    const r = w * 0.121 * p.gauge,
      t = d * p.lip,
      a = (p.angle * Math.PI) / 180,
      postTop = b.interactive ? h - d * 0.225 - r * 1.26 : h - d * 0.19;
    b.board("plinth.lower", "wood", [0, h * 0.03, 0], [w * p.base, h * 0.06, d * 0.83]);
    b.board("plinth.step", "inset", [0, h * 0.078, 0], [w * p.base * 0.87, h * 0.044, d * 0.72]);
    b.rod(
      "column.body",
      "wood",
      [0, h * 0.09, 0],
      [0, postTop, 0],
      r,
      1 - p.taper * 0.26,
      p.turn,
      2,
      true,
      r,
      true,
    );
    // Keep decorative reeds inside both collars even when the shaft tapers.
    for (let i = 0; i < p.flutes; i++) {
      const angle = (2 * Math.PI * i) / p.flutes,
        x = Math.sin(angle) * r,
        z = Math.cos(angle) * r;
      const q = 1 - p.taper * 0.26;
      b.rod(
        "flute." + String(i),
        "inset",
        [x, h * 0.1, z],
        [x * q, postTop, z * q],
        r * 0.135,
        0.91,
        0,
        1,
      );
    }
    if (p.ring > 0)
      for (const s of sides)
        b.disc(
          "band." + side(s),
          "metal",
          [0, s === 1 ? postTop - (h * p.ring) / 2 : h * (0.1 + p.ring / 2), 0],
          [r * 2.41, h * p.ring, r * 2.41],
          1,
        );
    b.board("capital.head", "inset", [0, postTop, 0], [w * 0.49, t, d * 0.29]);
    // The capital is below the tilt envelope. Rotate about the trunnion
    // below the tray, not its centroid: the lip stays fixed to the tray.
    const centre = b.interactive ? h - 1.18 * t : h;
    const axis = [0, centre, 0] as const;
    const origin = add(axis, rotate(euler([a, 0, 0]), [0, h - centre, 0]));
    b.board(
      "support.top",
      "wood",
      [0, (postTop + centre) / 2, 0],
      [w * 0.29, centre - postTop, b.interactive ? t : d * 0.11],
    );
    if (b.interactive)
      b.rod("pivot.book", "metal", [-w * 0.18, centre, 0], [w * 0.18, centre, 0], t * 0.7);
    b.moving(
      {
        id: "tilt",
        path: ["tray"],
        label: "Reading slope",
        initial: (p.angle - 8) / 35,
        durationTicks: 37,
        endpointLabels: ["8°", "43°"],
        motion: { kind: "hinge", pivot: axis, axis: [1, 0, 0], radians: (35 * Math.PI) / 180 },
      },
      () => {
        b.board("tray.book", "wood", origin, [w, t, d], [a, 0, 0]);
        const y = d * p.sill,
          at = rotate(euler([a, 0, 0]), [0, (y + t) / 2, d * 0.45]);
        b.board("lip.book", "inset", add(origin, at), [w * 0.93, y, t], [a, 0, 0]);
      },
    );
    b.foot("base", [0, 0, 0]);
    b.mount(
      "book",
      b.interactive ? add(origin, rotate(euler([a, 0, 0]), [0, t * 0.5, 0])) : [0, h + t * 0.5, 0],
    );
  }
}
/** Demonstrations are ordinary editable controls. No recipe reads a title. */
export default register(new LecternBuilder(controls), {
  id: "lectern",
  name: "Lectern",
  category: "Tables",
  description:
    "An inclined book cradle with raised stops crowns a fluted column, solid plinth and projecting cornice.",
  galleryMotion: true,
  mass: 17,
  examples: [
    ["Pulpit", "Reeded shaft and stepped walnut pedestal.", { ...walnut, turn: 0.12 }],
    [
      "Chapel",
      "Broad book rest and carved bare oak stem.",
      { ...oak, flutes: 0, turn: 0.92, width: 0.81, angle: 32, ring: 0 },
    ],
    [
      "Conference",
      "Plain dark lectern and silver collar.",
      { ...ebony, turn: 0, taper: 0, flutes: 4, metal: 0xbfc6c9, height: 1.04, angle: 14 },
    ],
  ],
});
