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
  type Settings,
} from "../workshop/settings";
import { sides, turn, X, Z } from "../workshop/stock";
import { annulus } from "../workshop/wedges";
import { register } from "../workshop/provider";
const controls = {
  length: m("Tray lip length", 1.05, 0.74, 1.66),
  width: m("Tray lip width", 0.68, 0.48, 1.08),
  depth: m("Tray depth", 0.29, 0.14, 0.5),
  floor: m("Pan elevation", 0.45, 0.32, 0.76),
  rake: dial("End rake", 0.87),
  flare: dial("Side rake", 0.71),
  gauge: m("Sheet thickness", 0.018, 0.01, 0.035, 0.001),
  radius: m("Wheel radius", 0.194, 0.12, 0.36, 0.002),
  tread: m("Wheel width", 0.095, 0.05, 0.13, 0.005),
  paired: flag("Twin wheels", false),
  spokes: count("Spokes (0 for disc)", 10, 0, 18),
  grip: m("Grip length", 0.23, 0.16, 0.34),
  reach: m("Handle overhang", 0.61, 0.42, 1.1),
  rise: m("Grip rise", 0.21, 0, 0.48),
  bead: flag("Rolled lip", true),
  frame: choice("Handles and frame", "wood", "metal"),
  tray: choice("Tray", "metal", "wood"),
  tire: choice("Tyre stock", "rubber", "wood", "metal"),
  rubber: pigment("Rubber", 0x252728),
  ...joinery,
  metal: pigment("Frame coating", 0xa03928),
};
type Params = Settings<typeof controls>;
/** A parked, empty barrow. Its wheels share an axle but remain separately
 * pickable and supported; no traction or rigid-body simulation is implied. */
class WheelbarrowBuilder {
  readonly controls = controls;
  /** @param p - Only installed wheels are live. @param stock - Measured pivot.
   * Tip the tray and undercarriage around the real axle, not the tray floor.
   * The stationary axle belongs to neither actuator. The two wheels of a
   * twin share the same axis and roll in phase, even when the tray tips. */
  preview(p: Params, stock: AssetConstruction) {
    const pivot = stock.parts.find((part) => part.id === "frame.axle.0")?.pose.position;
    if (!pivot) throw Error("Missing wheelbarrow axle");
    const joint: GalleryJoint = {
      id: "tip",
      path: ["frame"],
      label: "Lift handles",
      initial: 0,
      durationTicks: 108,
      fixed: ["frame.axle.0"],
      stops: [
        { id: "park", label: "Park", value: 0 },
        { id: "carry", label: "Raise feet", value: 0.2 },
        { id: "tip", label: "Tip tray", value: 1 },
      ],
      motions: ["group.tray", "group.frame", "group.left", "group.right"].map((root) => ({
        root,
        kind: "hinge",
        pivot,
        axis: Z,
        radians: (5 * Math.PI) / 18,
      })),
    };
    // Viewed from +Z, pushing toward the nose (−X) is positive rotation:
    // the velocity of the bottom point is +X and cancels root translation.
    // A host samples its own odometer. The inspector demonstrates one turn.
    const roll: GalleryJoint = {
      id: "roll",
      path: ["running-gear"],
      label: p.paired ? "Roll wheels" : "Roll wheel",
      endpointLabels: ["Zero phase", "One revolution"],
      initial: 0,
      durationTicks: 90,
      motions: (p.paired ? ["group.west", "group.east"] : ["group.centre"]).map((root) => ({
        root,
        kind: "hinge",
        pivot,
        axis: Z,
        radians: turn,
      })),
    };
    return { joints: [joint, roll] };
  }

  /** @param w - Measured assembly. @param p - Geometry controls.
   * @param articulated - Inscribe moving tread, preserving parked v1 stock. */
  compose(w: Yard, p: Params, articulated: boolean) {
    const a = p.length / 2,
      b = p.width / 2,
      h = p.floor,
      u = h + p.depth,
      t = p.gauge;
    const x = a * (1 - 0.32 * p.rake),
      z = b * (1 - 0.35 * p.flare),
      r = p.radius;
    const axle = -a - r - 0.065,
      rail = 0.049,
      track = p.paired ? z * 0.74 + rail / 2 + p.tread / 2 + 0.018 : 0;
    w.box(["tray", "floor", 0], p.tray, [0, h + t / 2, 0], [2 * x, t, 2 * z]);
    w.datum("bed", [0, h + t, 0]);
    // Four ruled, flared sheets meet along their corner lines. There is
    // deliberately no solid volume across the bed above its actual floor.
    for (const s of sides) {
      const side = s < 0 ? "left" : "right";
      w.beam(["tray", "wall", "side." + side], p.tray, [0, h, s * z], [0, u, s * b], 2 * x, t, {
        across: X,
        end: [2 * a, t],
      });
      w.beam(["tray", "wall", "end." + side], p.tray, [s * x, h, 0], [s * a, u, 0], 2 * z, t, {
        across: Z,
        end: [2 * b, t],
      });
      if (p.bead) {
        w.rod([side, "lip", "side"], "trim", [-a, u, s * b], [a, u, s * b], 1.8 * t);
        w.rod([side, "lip", "end"], "trim", [s * a, u, -b], [s * a, u, b], 1.8 * t);
      }
      const y = h - rail / 2,
        j = s * z * 0.74,
        back = x * 0.68;
      w.box([side, "rail", 0], p.frame, [0, y, j], [2 * x, rail, rail]);
      w.beam([side, "brace", "fork"], p.frame, [-x, y, j], [axle, r, j], rail, rail, { across: Z });
      // The parking shoes, not the grip ends, form the rear support line.
      w.box([side, "foot", 0], "metal", [back, 0.015, j], [0.151, 0.03, 0.081]);
      w.foot(side, [back, 0, j]);
      w.beam([side, "post", 0], p.frame, [back, 0.025, j], [back, y, j], rail, rail);
      w.beam(
        [side, "brace", "leg"],
        p.frame,
        [back, 0.062, j],
        [-x * 0.2, y, j],
        rail * 0.66,
        rail * 0.72,
      );
      const tip = a + p.reach,
        gripZ = s * b * 0.95,
        v = y + p.rise;
      w.beam([side, "handle", 0], p.frame, [x, y, j], [tip - p.grip, v, gripZ], rail, rail, {
        across: Z,
      });
      w.rod(
        [side, "grip", 0],
        "rubber",
        [tip - p.grip - 0.012, v, gripZ],
        [tip, v, gripZ],
        rail * 1.32,
      );
      w.datum(side + ".grip", [tip - p.grip / 2, v, gripZ]);
      w.rod([side, "bolt", 0], "trim", [back, y, j], [back, y, j + s * 0.041], 0.028, { last: 0 });
    }
    w.box(["frame", "beam", 0], p.frame, [x * 0.68, 0.09, 0], [0.035, 0.035, 1.5 * z]);
    const halfAxle = Math.max(z * 0.74 + rail, track + p.tread * 0.68);
    w.rod(["frame", "axle", 0], "metal", [axle, r, -halfAxle], [axle, r, halfAxle], 0.041);
    for (const s of p.paired ? sides : [0]) {
      const group = s === 0 ? "centre" : s < 0 ? "west" : "east",
        c = s * track;
      w.foot("wheel." + group, [axle, 0, c]);
      const centre = [axle, r, c] as const;
      // annulus takes an apothem. An apothem of r would put every corner
      // OUTSIDE the rolling circle and clip the ground by as much as 4.5 mm.
      // Inscribe the 20 sectors in the rolling radius and clock both rings
      // half a sector so a real vertex bears on the floor in the parked pose.
      const sectors = 20,
        phase = articulated ? 0.5 : 0;
      annulus(w, {
        name: group,
        role: "tire",
        upright: true,
        centre,
        inner: r * 0.78,
        outer: articulated ? r * Math.cos(Math.PI / sectors) : r,
        count: sectors,
        phase,
        thickness: p.tread,
        material: () => p.tire,
      });
      annulus(w, {
        name: group,
        role: "rim",
        upright: true,
        centre,
        inner: r * 0.72,
        outer: r * 0.785,
        count: sectors,
        phase,
        thickness: p.tread * 0.78,
        material: () => "trim",
      });
      const half = p.tread * 0.63;
      w.rod([group, "hub", 0], "trim", [axle, r, c - half], [axle, r, c + half], r * 0.42);
      if (p.spokes === 0)
        w.rod(
          [group, "core", 0],
          "metal",
          [axle, r, c - half * 0.38],
          [axle, r, c + half * 0.38],
          r * 1.48,
        );
      for (let i = 0; i < p.spokes; i++) {
        const theta = (2 * Math.PI * i) / p.spokes;
        w.rod(
          [group, "spoke", i],
          p.frame,
          centre,
          [axle + r * 0.755 * Math.cos(theta), r + r * 0.755 * Math.sin(theta), c],
          r * 0.086,
        );
      }
    }
  }
}
export default register(new WheelbarrowBuilder(), {
  id: "wheelbarrow",
  name: "Wheelbarrow",
  category: "Handling",
  kg: 23,
  description:
    "Open flared tray, parking shoes, projecting grips and disc or spoked running stock.",
  sheet: new URL("./examples.jpg", import.meta.url).href,
  examples: [
    ["Garden barrow", "Painted steel over a timber frame.", {}],
    [
      "Orchard cart",
      "A timber wheel and deeper wooden trough.",
      {
        tray: "wood",
        depth: 0.41,
        tire: "wood",
        radius: 0.28,
        spokes: 8,
        bead: false,
        wear: 0.62,
        trim: 0x504742,
      },
    ],
    [
      "Yard twin",
      "Two disc wheels, bright shallow metal tray.",
      {
        paired: true,
        spokes: 0,
        length: 1.36,
        width: 0.84,
        depth: 0.18,
        frame: "metal",
        metal: 0x386358,
        trim: 0xc2c4ba,
        gloss: 0.73,
      },
    ],
    [
      "Mason's tub",
      "Tight-raked tall sides and long blue handles.",
      {
        length: 0.85,
        width: 0.73,
        depth: 0.46,
        rake: 0.14,
        flare: 0.2,
        frame: "metal",
        metal: 0x416988,
        spokes: 14,
        rise: 0.35,
        reach: 0.78,
      },
    ],
  ],
});
