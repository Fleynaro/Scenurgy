import { unseat } from "../construction/motion";
import { count, dial, finishes, metres, option, type Inputs } from "../construction/controls";
import { type Fixture, phase, up, yaw } from "../construction/fixture";
import { register } from "../construction/provider";

const fields = {
  diameter: metres("Overall diameter", 0.76, 0.34, 1.65),
  thickness: metres("Rim thickness", 0.064, 0.03, 0.18, 0.002),
  rim: dial("Frame / radius", 0.12, 0.07, 0.24),
  gap: dial("Seal / radius", 0.025, 0.01, 0.06, 0.005),
  recess: dial("Lid drop / thickness", 0.09, 0, 0.24),
  hub: dial("Centre plate / lid radius", 0.26, 0.12, 0.55),
  rings: count("Raised annuli", 2, 0, 5),
  spokes: count("Radial tread blocks", 18, 0, 36),
  sweep: dial("Tread lean", -12, -32, 32, 1, "°"),
  tread: dial("Tread / cell width", 0.56, 0.18, 0.84),
  relief: dial("Raised height / thickness", 0.12, 0.05, 0.3),
  bolts: count("Perimeter studs", 10, 0, 24),
  badge: option("Raised centre plaque"),
  notches: count("Inner witness ticks", 6, 0, 12),
  ...finishes(0x3e4a4e, 0xa99064, 0x242a2d),
};
/** Recessed, closed lid. A real gasket separates it from the surrounding seat. */
class AccessCoverBuilder {
  readonly fields = fields;
  /** @param p - Cover and frame size. Lift beyond the tallest stud before
   * clearing the rim. The seat, gasket and perimeter bolts stay behind. */
  preview(p: Inputs<typeof fields>) {
    return {
      joints: [
        unseat(
          ["group.lid", "group.tread", "group.hub"],
          1.18 * p.thickness + 0.012,
          p.diameter * 1.03,
          "Inspection cover",
        ),
      ],
    };
  }

  /** @param f - One asset. @param p - Checked polar relief controls. */
  compose(f: Fixture, p: Inputs<typeof fields>) {
    const r = p.diameter / 2,
      h = p.thickness,
      seat = r * (1 - p.rim),
      lid = seat - r * p.gap;
    const y = h * (1 - p.recess),
      lift = h * p.relief,
      hub = lid * p.hub;
    f.foot("seat", [(r + seat) / 2, 0, 0]);
    f.foot("opposite", [-(r + seat) / 2, 0, 0]);
    f.datum("lid", up(y));
    f.turned("seat", "rim", "main", "body", up(h / 2), r, h, { bore: seat / r });
    f.turned("seat", "seal", "inner", "rubber", up(y * 0.45), seat, y * 0.9, {
      bore: lid / seat,
      solid: false,
    });
    f.turned("lid", "disk", "plate", "inset", up(y / 2), lid, y);
    f.turned("lid", "rim", "hub", "body", up(y + lift * 0.5), hub, lift, {
      bore: 0.81,
      solid: false,
    });
    if (p.badge)
      f.turned("lid", "badge", "core", "trim", up(y + lift * 0.35), hub * 0.76, lift * 0.7, {
        shape: "hex",
        solid: false,
      });
    // Divide the belt between the hub and perimeter into annular bands.
    // Each engraved raised strip is one bored sweep, not a dark texture ring.
    const band = (lid * 0.95 - hub) / (p.rings + 1);
    for (let j = 0; j < p.rings; j++) {
      const outer = hub + (j + 1.06) * band;
      f.turned("tread", "rim", j, "body", up(y + 0.42 * lift), outer, 0.84 * lift, {
        bore: 1 - (0.12 * band) / outer,
        through: 1,
      });
    }
    for (let i = 0; i < p.spokes; i++) {
      const a = phase(i, p.spokes),
        angle = a + (p.sweep * Math.PI) / 180;
      const radius = (hub + lid * 0.95) / 2;
      // Limit circumferential width by the inner chord. The blocks are
      // staggered above the annuli so no two raised top faces are coplanar.
      const width = Math.min(
        lid * 0.12,
        2 * (hub + 0.03 * lid) * Math.sin(Math.PI / Math.max(2, p.spokes)) * p.tread,
      );
      f.piece(
        "tread",
        "rib",
        i,
        "body",
        [radius * Math.cos(a), y + lift * 0.5, radius * Math.sin(a)],
        [(lid * 0.95 - hub) * 0.91, lift, width],
        { turn: yaw(angle), through: 1 },
      );
    }
    for (let i = 0; i < p.bolts; i++) {
      const a = phase(i, p.bolts),
        rho = (seat + r) / 2;
      f.turned(
        "seat",
        "bolt",
        i,
        "trim",
        [rho * Math.cos(a), h + lift * 0.23, rho * Math.sin(a)],
        r * p.rim * 0.24,
        lift * 0.46,
        { shape: "hex", through: 0 },
      );
    }
    for (let i = 0; i < p.notches; i++) {
      const a = phase(i, p.notches),
        rho = hub * 0.905;
      f.piece(
        "hub",
        "stud",
        i,
        "trim",
        [rho * Math.cos(a), y + lift * 1.12, rho * Math.sin(a)],
        [hub * 0.15, lift * 0.24, hub * 0.07],
        { turn: yaw(a), through: 0 },
      );
    }
  }
}
export default register(new AccessCoverBuilder(), {
  id: "access-cover",
  name: "Utility access cover",
  category: "Street castings",
  kg: 51,
  description: "Circular lid, recessed seat, gasket and polar anti-slip relief.",
  sheet: new URL("./examples.jpg", import.meta.url).href,
  examples: [
    ["Civic bronze", "Inset hub with raised lugs and brass studs.", {}],
    [
      "Old foundry",
      "Thick coarse casting with stripped studs.",
      {
        diameter: 0.62,
        rim: 0.2,
        spokes: 8,
        bolts: 0,
        rings: 1,
        notches: 0,
        sweep: 0,
        badge: false,
        body: 0x775644,
        inset: 0x533d31,
        wear: 1,
      },
    ],
    [
      "Orbital hatch",
      "Pale concentric seal and large centre plaque.",
      {
        diameter: 1.32,
        thickness: 0.12,
        spokes: 0,
        rings: 5,
        hub: 0.44,
        bolts: 16,
        body: 0x95a9b4,
        trim: 0xc2eaff,
        gloss: 0.91,
      },
    ],
    [
      "Canal wheel",
      "Narrow polished ribs without a central plaque.",
      {
        spokes: 32,
        rings: 0,
        sweep: 24,
        hub: 0.36,
        bolts: 4,
        badge: false,
        tread: 0.73,
        body: 0x54776a,
        trim: 0xd7b66b,
      },
    ],
  ],
});
