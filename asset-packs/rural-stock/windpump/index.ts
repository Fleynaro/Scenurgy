import type { GalleryJoint } from "@scenurgy/asset-sdk/gallery-provider";
import type { AssetConstruction } from "@scenurgy/asset-sdk";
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
import { Z, sides, turn, Y, type V } from "../workshop/stock";
import { annulus } from "../workshop/wedges";
import { register } from "../workshop/provider";
const controls = {
  height: m("Hub elevation", 5.8, 3.5, 10.5),
  footprint: m("Foot spread", 1.85, 1.16, 3.2),
  neck: m("Top spread", 0.48, 0.34, 0.74),
  gauge: m("Tower chord", 0.078, 0.05, 0.12, 0.002),
  stages: count("Lattice lifts", 5, 2, 9),
  crossed: flag("Cross both diagonals", true),
  rungs: count("Access rungs", 10, 0, 20),
  radius: m("Rotor radius", 1.67, 0.86, 2.65),
  blades: count("Rotor blades", 17, 4, 24),
  chord: dial("Blade / sector width", 0.69, 0.28, 0.89),
  root: dial("Root / rotor radius", 0.36, 0.23, 0.56),
  pitch: dial("Blade pitch", 17, 0, 38, 1, "°"),
  azimuth: dial("Rotor phase", 11, 0, 359, 1, "°"),
  missing: dial("Blade loss", 0, 0, 1),
  seed,
  rim: flag("Outer hoop", true),
  tail: flag("Tail vane", true),
  reach: m("Vane reach", 1.97, 1.15, 3.4),
  pump: flag("Pump barrel", true),
  frame: choice("Tower stock", "metal", "wood"),
  sail: choice("Sail stock", "stripe", "wood", "metal"),
  ...joinery,
  stripe: pigment("Rotor coating", 0xe5dcc2),
};
type Params = Settings<typeof controls>;
/** Static wind-driven water-lift silhouette, separate from any energy system,
 * pipe network, flow simulation, functional construction or terrain. */
class WindpumpBuilder {
  readonly controls = controls;
  /** @param p - Hub height and blade section.
   * @param stock - Verified hardware. An oversized four-blade rotor may
   * clear the ground at its initial phase but strike it during a turn. The
   * worst projected tip includes half the pitched sheet thickness (11 mm).
   * A stripped rotor still has its rim/spokes, but not the sail envelope. */
  preview(p: Params, stock: AssetConstruction) {
    const pivot = stock.attachments.find((port) => port.id === "socket.axis")?.pose.position;
    if (!pivot) throw Error("Missing windpump axis");
    const angle = (p.pitch * turn) / 360;
    const reach =
      p.radius * Math.tan(Math.PI / p.blades) * p.chord * Math.cos(angle) + 0.011 * Math.sin(angle);
    if (
      Math.hypot(p.radius, reach) >= pivot[1] &&
      stock.parts.some((part) => part.type === "rural-stock:part.blade")
    )
      return {};
    // End half a blade pitch away so a symmetric wheel has a visible
    // index change. The vane and the pump rod are not rotor children.
    const joint: GalleryJoint = {
      id: "index",
      path: ["rotor"],
      label: "Rotor index",
      initial: 0,
      durationTicks: 300,
      stops: [
        { id: "rest", label: "Initial phase", value: 0 },
        { id: "turn", label: "Spin rotor", value: 1 },
      ],
      motions: ["group.rotor", "drive.axle.0"].map((root) => ({
        root,
        kind: "hinge",
        pivot,
        axis: Z,
        radians: 2 * turn + Math.PI / p.blades,
      })),
    };
    return { joints: [joint] };
  }

  /** @param w - Assembly. @param p - Checked geometry. */
  compose(w: Yard, p: Params) {
    const h = p.height,
      top = h - 0.28,
      t = p.gauge,
      side = p.footprint / 2,
      neck = p.neck / 2;
    const at = (x: number, z: number, k: number): V => {
      const a = side + (neck - side) * k;
      return [x * a, t + (top - t) * k, z * a];
    };
    // Four tapered chords and station-based bracing. Every corner foot
    // includes a pad so the oblique longitudinal cuts stay above y=0.
    for (const x of sides)
      for (const z of sides) {
        const g = (x > 0 ? "e" : "w") + (z > 0 ? "s" : "n");
        w.foot(g, [x * side, 0, z * side]);
        w.box([g, "foot", 0], "metal", [x * side, t / 2, z * side], [t * 2.8, t, t * 2.8]);
        w.beam([g, "post", 0], p.frame, at(x, z, 0), at(x, z, 1), t, t);
        const dx = x === z ? -x : x,
          dz = x === z ? z : -z;
        for (let i = 0; i < p.stages; i++) {
          const lo = i / p.stages,
            hi = (i + 1) / p.stages;
          w.beam([g, "rail", i], p.frame, at(x, z, hi), at(dx, dz, hi), 0.82 * t, 0.76 * t);
          w.beam([g, "brace", i], p.frame, at(x, z, lo), at(dx, dz, hi), t * 0.53, t * 0.42);
          if (p.crossed)
            w.beam([g, "link", i], p.frame, at(dx, dz, lo), at(x, z, hi), t * 0.53, t * 0.42);
          w.rod([g, "bolt", i], "trim", at(x, z, hi), at(x * 1.08, z * 1.08, hi), t * 0.55, {
            last: 0,
          });
        }
      }
    for (let i = 0; i < p.rungs; i++) {
      const k = (i + 1) / (p.rungs + 1);
      w.rod(["climb", "rung", i], "trim", at(-1, -1, k), at(-1, 1, k), 0.032, { last: 1 });
    }
    w.box(["drive", "base", 0], p.frame, [0, top, 0], [p.neck + t, t, p.neck + t]);
    w.box(["drive", "head", 0], "metal", [0, h - 0.12, 0], [0.35, 0.35, 0.48], {
      end: [0.26, 0.36],
    });
    if (p.pump) {
      w.foot("barrel", [0, 0, 0]);
      w.rod(["drive", "pump", 0], "metal", [0, 0, 0], [0, 1, 0], 0.22);
      w.rod(["drive", "link", 0], "trim", [0, 1, 0], [0, top, 0], 0.058);
      w.rod(["drive", "spout", 0], "trim", [0, 0.79, 0], [0, 0.79, side * 0.66], 0.091);
      w.datum("outlet", [0, 0.79, side * 0.66]);
    }
    if (p.tail) {
      // The tail sits behind the rotor, so vane length is independent of
      // blade and tower radius. Its broad side remains visible from ±X.
      w.rod(["tail", "beam", 0], p.frame, [0, h, 0], [0, h, -p.reach], t);
      for (const s of sides)
        w.beam(
          ["tail", "vane", s],
          s === 1 ? "trim" : p.sail,
          [0, h + s * 0.07, -p.reach * 0.51],
          [0, h + s * 0.15, -p.reach],
          0.14,
          0.044,
          { across: Y, end: [0.3, 0.044] },
        );
    }
    this.rotor(w, p);
  }
  /** @param w - Analytic yard. @param p - Rotor settings.
   * The wheel lies in XY. Pitch rotates the blade chord towards Z about the
   * radial axis; phase rotates all vane and spoke stations in the wheel plane. */
  private rotor(w: Yard, p: Params) {
    const r = p.radius,
      b = r * p.root,
      h = p.height,
      half = Math.tan(Math.PI / p.blades) * p.chord;
    const pitch = (p.pitch * turn) / 360,
      C = Math.cos(pitch),
      S = Math.sin(pitch);
    // Offset even an unusually deep, high-pitch blade beyond the nearest
    // tower chord at the rotor's lowest station. Allow for sheet thickness.
    const slope = (p.footprint - p.neck) / 2 / (h - 0.28 - p.gauge);
    const z = p.neck / 2 + slope * r + r * half * S + p.gauge + 0.08;
    const centre: V = [0, h, z];
    w.rod(["drive", "axle", 0], "metal", [0, h, 0], [0, h, z], 0.103);
    w.rod(["rotor", "hub", 0], "trim", [0, h, z - 0.14], [0, h, z + 0.17], r * 0.26, {
      end: [r * 0.17, r * 0.17],
    });
    w.datum("axis", centre);
    if (p.rim)
      annulus(w, {
        name: "rotor",
        role: "rim",
        centre,
        inner: r * 0.962,
        outer: r * 0.986,
        thickness: 0.041,
        upright: true,
        count: 32,
        material: () => "metal",
      });
    for (let i = 0; i < p.blades; i++) {
      const theta = turn * (i / p.blades + p.azimuth / 360),
        c = Math.cos(theta),
        s = Math.sin(theta);
      const at = (k: number): V => [k * c, h + k * s, z];
      // Even a stripped blade leaves a real supporting spoke behind.
      w.rod(["rotor", "spoke", i], "metal", centre, at(p.rim ? r * 0.974 : r * 0.65), 0.033);
      if (variation(p.seed, "sail." + String(i)) >= p.missing)
        w.beam(["rotor", "blade", i], p.sail, at(b), at(r), 2 * b * half, 0.022, {
          across: [-s * C, c * C, S],
          end: [2 * r * half, 0.022],
        });
    }
  }
}
export default register(new WindpumpBuilder(), {
  id: "windpump",
  name: "Windpump",
  category: "Water supply",
  kg: 570,
  description: "Standing lattice frame, indexable rotor, vane and optional static wellhead.",
  sheet: new URL("./examples.jpg", import.meta.url).href,
  examples: [
    ["Prairie rotor", "Pale steel sails and a brass-edged tail.", {}],
    [
      "Timber lift",
      "Short timber truss with an open six-sail wheel.",
      {
        frame: "wood",
        height: 4.25,
        stages: 3,
        crossed: false,
        rungs: 0,
        blades: 6,
        sail: "wood",
        radius: 1.43,
        rim: false,
        chord: 0.47,
        trim: 0x543a28,
      },
    ],
    [
      "High plains",
      "Tall red frame and dense plated rotor.",
      {
        height: 8.7,
        footprint: 2.67,
        stages: 7,
        rungs: 15,
        blades: 23,
        radius: 2.43,
        root: 0.29,
        metal: 0x993a2c,
        trim: 0xe7ac5a,
        stripe: 0xbac7c7,
      },
    ],
    [
      "Weathered ruin",
      "Missing vanes, exposed spokes and no pump.",
      {
        missing: 0.52,
        pump: false,
        tail: false,
        height: 5.15,
        blades: 14,
        metal: 0x6c4433,
        stripe: 0x9a8066,
        trim: 0x494341,
        wear: 0.95,
        gloss: 0.02,
      },
    ],
  ],
});
