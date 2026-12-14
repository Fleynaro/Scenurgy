import type { GalleryJoint } from "@scenurgy/asset-sdk/gallery-provider";
import type { Yard } from "../workshop/assembly";
import {
  choice,
  count,
  dial,
  flag,
  joinery,
  m,
  pigment,
  seed,
  variation,
  type Settings,
} from "../workshop/settings";
import { Y, sides, X, type V } from "../workshop/stock";
import { annulus } from "../workshop/wedges";
import { register } from "../workshop/provider";
const controls = {
  bore: m("Clear shaft diameter", 1.24, 0.74, 2.16),
  wall: m("Stone depth", 0.23, 0.16, 0.4),
  courses: count("Masonry courses", 5, 2, 8),
  blocks: count("Blocks per course", 14, 8, 24),
  height: m("Curb elevation", 0.88, 0.51, 1.35),
  coping: m("Cap thickness", 0.11, 0.06, 0.16),
  mix: dial("Dark block fraction", 0.34),
  seed,
  stock: choice("Head frame", "wood", "metal"),
  windlass: flag("Windlass assembly", true),
  lift: m("Curb to axle", 0.92, 0.74, 1.32),
  coils: count("Rope wraps", 8, 1, 16),
  bucket: flag("Suspended pail", true),
  drop: dial("Bucket drop", 0.27),
  canopy: flag("Pitched canopy", true),
  overhang: m("Canopy extension", 0.23, 0.1, 0.52),
  rise: m("Roof rise", 0.53, 0.25, 0.96),
  cover: choice("Roof covering", "tile", "wood", "metal"),
  shingles: count("Roof courses per side", 5, 1, 9),
  ...joinery,
  stone: pigment("Pale block", 0xbcae96),
  ashlar: pigment("Dark block", 0x897669),
  tile: pigment("Clay cover", 0xa9432f),
  rope: pigment("Cord", 0x6e4b34),
};
type Params = Settings<typeof controls>;
/** Only the curb, superstructure and optional pail. The host, not this object,
 * would have to cut a terrain opening or provide an actual water source. */
class DrawWellBuilder {
  readonly controls = controls;
  /** @param p - Winding geometry, not a mutable replay of the builder.
   * At full lift the bare span is 0.21 m (pail base to eye = 0.46 m).
   * The rope unrolls on the +Z tangent about +X, so increasing drop turns
   * the crank by paid-out length / tangent radius. Only the free span scales:
   * a child output on the drop overrides the rotating winch assembly. */
  preview(p: Params) {
    if (!p.windlass) return {};
    const axis = p.height + p.lift,
      travel = axis - 0.79,
      tangent = 0.089;
    const suspended: GalleryJoint["motions"] = p.bucket
      ? [
          {
            root: "winch.rope.drop",
            kind: "axialScale",
            axis: Y,
            anchor: [0, axis, tangent],
            initialScale: 0.21,
            finalScale: 0.21 + travel,
          },
          ...["group.pail", "group.upper", "group.lower"].map((root) => ({
            root,
            kind: "translate" as const,
            delta: [0, -travel, 0] as const,
          })),
        ]
      : [];
    const control: GalleryJoint = {
      id: "wind",
      path: ["winch"],
      label: p.bucket ? "Bucket drop" : "Unloaded crank",
      initial: p.bucket ? p.drop : 0,
      durationTicks: p.bucket ? Math.ceil(travel * 148) : 120,
      motions: [
        {
          root: "group.winch",
          kind: "hinge",
          pivot: [0, axis, 0],
          axis: X,
          radians: p.bucket ? travel / tangent : 2.5 * Math.PI,
        },
        ...suspended,
      ],
    };
    return { joints: [control] };
  }

  /** @param w - Local construction. @param p - Admitted dimensions. */
  compose(w: Yard, p: Params) {
    const r = p.bore / 2,
      R = r + p.wall,
      h = p.height,
      b = R - p.wall / 2;
    const course = (h - p.coping) / p.courses;
    for (let j = 0; j <= p.courses; j++) {
      const cap = j === p.courses,
        name = "course." + String(j);
      const ring = annulus(w, {
        name,
        role: cap ? "coping" : "block",
        centre: [0, cap ? h - p.coping / 2 : (j + 0.5) * course, 0],
        inner: r,
        outer: R + (cap ? 0.042 : 0),
        thickness: cap ? p.coping : course,
        phase: (j % 2) / 2,
        gap: 0.009,
        count: p.blocks,
        material: (i) => (variation(p.seed, name + "." + String(i)) < p.mix ? "ashlar" : "stone"),
      });
      if (j === 0)
        ring.forEach((point, i) => {
          w.foot("stone." + String(i), point);
        });
    }
    w.datum("mouth", [0, h, 0]);
    if (!p.windlass && !p.canopy) return;
    const axis = h + p.lift,
      eave = axis + 0.34,
      peak = eave + p.rise,
      t = Math.min(p.wall * 0.62, 0.15);
    const width = R + p.overhang;
    for (const s of sides) {
      const x = s * b,
        g = s < 0 ? "west" : "east",
        top = p.canopy ? peak : axis + 0.2;
      w.box([g, "post", 0], p.stock, [x, (h + top) / 2, 0], [t, top - h, t]);
      for (const i of [0, 1])
        w.box([g, "strap", i], "metal", [x, h + 0.055 + i * 0.11, 0], [1.12 * t, 0.044, 1.12 * t], {
          last: 1,
        });
      if (!p.canopy) continue;
      w.box([g, "beam", 0], p.stock, [x, eave, 0], [t, t, width * 1.88]);
      for (const end of sides) {
        w.beam([g, "rafter", end], p.stock, [x, peak, 0], [x, eave, end * width], t, t * 0.76, {
          across: X,
        });
        w.beam(
          [g, "brace", end],
          p.stock,
          [x, eave - 0.24, 0],
          [x, eave, end * width * 0.62],
          t * 0.62,
          t * 0.5,
          { across: X },
        );
      }
    }
    if (p.canopy) {
      // Separate shingle courses overlap towards the eave. A small offset
      // pitches each row away from the rafters without leaving gaps in plan.
      for (const s of sides) {
        const at = (f: number, offset: number): V => [
          0,
          peak + t * 0.35 - p.rise * f + offset,
          s * width * f,
        ];
        for (let i = 0; i < p.shingles; i++) {
          const k = i / p.shingles;
          w.beam(
            [s < 0 ? "north" : "south", "tile", i],
            p.cover,
            at(k, 0),
            at((i + 1.055) / p.shingles, 0.025),
            2 * width,
            0.049,
            { across: X },
          );
        }
      }
      w.rod(
        ["head", "ridge", 0],
        p.cover,
        [-width, peak + t * 0.35, 0],
        [width, peak + t * 0.35, 0],
        0.12,
      );
    }
    if (p.windlass) this.head(w, p, b, axis);
  }
  /** @param w - Assembly. @param p - Controls. @param b - Post station.
   * @param axis - Windlass height. Keep the rope attached at every drop. */
  private head(w: Yard, p: Params, b: number, axis: number) {
    const g = "winch";
    w.rod([g, "axle", 0], "metal", [-b - 0.13, axis, 0], [b + 0.16, axis, 0], 0.066);
    w.rod([g, "drum", 0], p.stock, [-0.78 * b, axis, 0], [0.78 * b, axis, 0], 0.17);
    for (let i = 0; i < p.coils; i++) {
      const x = (i - p.coils / 2) * 0.022;
      w.rod([g, "rope", i], "rope", [x, axis, 0], [x + 0.02, axis, 0], 0.196);
    }
    w.beam(
      [g, "crank", 0],
      "metal",
      [b + 0.14, axis, 0],
      [b + 0.14, axis - 0.23, 0.11],
      0.055,
      0.044,
    );
    w.rod(
      [g, "handle", 0],
      p.stock,
      [b + 0.14, axis - 0.23, 0.11],
      [b + 0.34, axis - 0.23, 0.11],
      0.056,
    );
    w.datum("handle", [b + 0.24, axis - 0.23, 0.11]);
    if (!p.bucket) return;
    // Bottom remains above local zero, even with a short curb and full drop.
    const base = 0.12 + (axis - 0.79) * (1 - p.drop),
      rim = base + 0.29,
      eye = rim + 0.17,
      z = 0.089;
    w.rod([g, "rope", "drop"], "rope", [0, axis, z], [0, eye, z], 0.021);
    annulus(w, {
      name: "pail",
      role: "stave",
      centre: [0, base + 0.145, z],
      inner: 0.124,
      outer: 0.15,
      thickness: 0.29,
      count: 12,
      material: () => "wood",
    });
    w.rod(["pail", "floor", 0], "wood", [0, base, z], [0, base + 0.024, z], 0.28);
    for (const s of sides) {
      const y = base + 0.145 + s * 0.098;
      annulus(w, {
        name: s === 1 ? "upper" : "lower",
        role: "band",
        centre: [0, y, z],
        inner: 0.149,
        outer: 0.158,
        thickness: 0.032,
        count: 12,
        material: () => "metal",
      });
      w.rod(["pail", "bail", s], "trim", [s * 0.15, rim - 0.046, z], [0, eye, z], 0.017);
    }
  }
}
export default register(new DrawWellBuilder(), {
  id: "draw-well",
  name: "Draw well",
  category: "Water supply",
  kg: 1350,
  description: "Open masonry shaft with independently optional roof, hand drum and bucket.",
  sheet: new URL("./examples.jpg", import.meta.url).href,
  examples: [
    ["Tile canopy", "Staggered stone courses and a hand winch.", {}],
    [
      "Bare curb",
      "A broad low opening without posts.",
      {
        bore: 1.88,
        blocks: 18,
        height: 0.61,
        courses: 3,
        canopy: false,
        windlass: false,
        stone: 0xaaaa9c,
        ashlar: 0x767c76,
      },
    ],
    [
      "Open windlass",
      "Heavy timber, raised pail and no cover.",
      {
        bore: 1.46,
        blocks: 10,
        canopy: false,
        drop: 0.02,
        coils: 14,
        wood: 0x61351d,
        mix: 0.66,
        wear: 0.81,
      },
    ],
    [
      "Estate head",
      "Blue folded roof and narrow stone joints.",
      {
        cover: "metal",
        shingles: 3,
        metal: 0x365563,
        stock: "metal",
        height: 1.01,
        blocks: 20,
        courses: 7,
        rise: 0.81,
        overhang: 0.36,
        bucket: false,
        stone: 0xd9c497,
        ashlar: 0x948276,
      },
    ],
  ],
});
