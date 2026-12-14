import { register } from "../workshop/provider";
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
import { sides, Z, type V } from "../workshop/stock";
import type { Yard } from "../workshop/assembly";

const controls = {
  width: m("Gable span", 2.9, 2, 5.2),
  bays: count("Roof bays", 5, 1, 8),
  pitch: m("Distance between rafters", 0.85, 0.6, 1.6),
  eaves: m("Eaves elevation", 2.15, 1.85, 3.2),
  rise: m("Ridge rise", 0.93, 0.3, 1.9),
  gauge: m("Frame thickness", 0.065, 0.04, 0.11, 0.005),
  base: m("Opaque knee height", 0.34, 0.1, 0.85),
  rails: count("Horizontal side rails", 1, 0, 4),
  purlins: count("Roof purlins per slope", 1, 0, 3),
  door: dial("Entrance / span", 0.38, 0.3, 0.56),
  opening: dial("Door travel", 0.77),
  rearDoor: flag("Second entrance", false),
  gutters: flag("Gutters and downpipes", true),
  crest: count("Ridge spires", 7, 0, 15),
  frame: choice("Frame stock", "metal", "wood"),
  skirt: choice("Knee stock", "wood", "metal", "stone"),
  missing: dial("Lost side and roof panels", 0),
  seed,
  ...joinery,
  glass: pigment("Glazing", 0x6ebac2),
  stone: pigment("Knee masonry", 0xbcad8e),
};
type Params = Settings<typeof controls>;
/** One prefabricated empty structure. All panes, perimeter rails, rafters
 * and doors derive from the same gable and bay stations. No crops or site. */
class GreenhouseBuilder {
  readonly controls = controls;
  /** @param p - The same dimensions that cut the two gables.
   * Each gable owns one pair of counter-sliding leaves. The stock groups
   * carry both stiles, the rails, the pane and its handle together. Track
   * and fixed glazing belong to their own parent, never to either leaf. */
  preview(p: Params) {
    const travel = (p.door * p.width) / 2;
    return {
      joints: (p.rearDoor ? ["front", "rear"] : ["front"]).map((end) => ({
        id: "slide",
        path: [end],
        label: end === "front" ? "Front doors" : "Rear doors",
        initial: p.opening,
        durationTicks: Math.ceil(travel * 84),
        motions: sides.map((s) => ({
          root: "group." + end + (s === -1 ? ".left" : ".right"),
          kind: "translate" as const,
          delta: [s * travel, 0, 0] as const,
        })),
      })),
    };
  }

  /** @param w - Request-local assembly. @param p - Admitted profile. */
  compose(w: Yard, p: Params) {
    const a = p.width / 2,
      d = (p.pitch * p.bays) / 2,
      h = p.eaves,
      t = p.gauge,
      r = h + p.rise,
      f = p.frame;
    const z = (i: number) => p.pitch * i - d;
    // One trial per pane address; removing glazing cannot move the frame.
    const kept = (name: string) => variation(p.seed, name) >= p.missing;
    w.box(["roof", "ridge", 0], f, [0, r, 0], [1.5 * t, t, 2 * d + t]);
    w.datum("crown", [0, r + t / 2, 0]);
    for (let i = 0; i < p.crest; i++) {
      const at = ((i + 0.5) * 2 * d) / p.crest - d;
      const width = Math.min(t * 1.3, (1.45 * d) / p.crest);
      w.rod(["roof", "finial", i], "trim", [0, r, at], [0, r + 0.07 + t * 1.8, at], width, {
        end: [width * 0.14, width * 0.14],
        last: 1,
      });
    }
    for (const side of sides) {
      const x = side * a,
        g = side < 0 ? "west" : "east";
      w.box([g, "sill", "ground"], f, [x, t / 2, 0], [1.35 * t, t, 2 * d + t]);
      w.box([g, "beam", "head"], f, [x, h, 0], [t, t, 2 * d + t]);
      for (let i = 0; i <= p.bays; i++) {
        w.foot(g + "." + String(i), [x, 0, z(i)]);
        w.box([g, "post", i], f, [x, h / 2, z(i)], [t, h, t]);
        w.beam([g, "rafter", i], f, [x, h, z(i)], [0, r, z(i)], t, t, { across: Z });
        w.rod([g, "bolt", i], "trim", [x, h, z(i)], [x + side * t * 0.76, h, z(i)], t * 0.38, {
          last: 0,
        });
      }
      for (let i = 0; i < p.bays; i++) {
        const centre = z(i + 0.5);
        w.box([g, "base", i], p.skirt, [x, p.base / 2, centre], [t * 0.65, p.base, p.pitch - t]);
        if (kept(g + "wall" + String(i)))
          w.box(
            [g, "pane", "wall." + String(i)],
            "glass",
            [x, (h + p.base) / 2, centre],
            [0.012, h - p.base, p.pitch - t],
          );
        // The roof sheet's width axis runs along Z. An inclined cut preserves
        // actual glass thickness rather than a box enclosing the whole slope.
        if (kept(g + "roof" + String(i)))
          w.beam(
            [g, "pane", "roof." + String(i)],
            "glass",
            [x, h, centre],
            [0, r, centre],
            p.pitch - t,
            0.012,
            { across: Z },
          );
      }
      for (let i = 0; i <= p.rails; i++) {
        w.box(
          [g, "rail", i],
          f,
          [x, p.base + ((h - p.base) * i) / (p.rails + 1), 0],
          [t * 0.89, t * 0.59, 2 * d],
        );
      }
      for (let i = 0; i < p.purlins; i++) {
        const k = (i + 1) / (p.purlins + 1);
        w.box([g, "beam", i], f, [x * (1 - k), h + k * p.rise, 0], [0.66 * t, 0.66 * t, 2 * d]);
      }
      if (p.gutters) {
        const near = x + side * t;
        w.rod(
          [g, "gutter", "channel"],
          "trim",
          [near, h - t / 2, -d],
          [near, h - t / 2, d],
          1.3 * t,
        );
        w.rod([g, "gutter", "downpipe"], "trim", [near, 0, -d], [near, h - t / 2, -d], 1.1 * t);
      }
      this.gable(w, p, side * d, side < 0 ? "rear" : "front", side > 0 || p.rearDoor);
    }
  }
  /** @param w - Assembly. @param p - Controls. @param z - End cut.
   * @param g - End occurrence. @param door - Include sliding leaves. */
  private gable(w: Yard, p: Params, z: number, g: string, door: boolean) {
    const h = p.eaves,
      t = p.gauge,
      a = p.width / 2,
      b = p.door * a,
      s = Math.sign(z),
      f = p.frame;
    w.box([g, "beam", "transom"], f, [0, h, z], [2 * a, t, t]);
    w.box([g, "pane", "gable"], "glass", [0, h + p.rise / 2, z], [2 * a, p.rise, 0.012], {
      end: [t * 0.35, 0.012],
    });
    w.box([g, "mullion", "centre"], f, [0, h + p.rise / 2, z], [0.8 * t, p.rise, t]);
    if (door) w.datum(g, [0, 0, z]);
    for (const side of sides) {
      const id = side < 0 ? "left" : "right";
      const c = (side * (a + b)) / 2;
      w.box([g, "post", id], f, [side * b, h / 2, z], [t, h, t]);
      w.box([g, "base", id], p.skirt, [c, p.base / 2, z], [a - b - t, p.base, t * 0.7]);
      w.box([g, "pane", id], "glass", [c, (p.base + h) / 2, z], [a - b - t, h - p.base, 0.012]);
      w.box([g, "sill", id], f, [c, p.base, z], [a - b, t * 0.61, t]);
      if (!door) continue;
      // Slide along an outboard track. At full travel neither the handles
      // nor the jambs project into the usable opening between the two posts.
      const leaf = g + "." + id,
        plane = z + s * t,
        cx = side * b * (0.5 + p.opening),
        stile = Math.min(t, 0.18 * b);
      for (const j of sides) {
        w.box(
          [leaf, "door", "stile." + String(j)],
          f,
          [cx + (j * (b - stile)) / 2, h / 2, plane],
          [stile, h, stile],
        );
        w.box(
          [leaf, "door", "rail." + String(j)],
          f,
          [cx, h / 2 + (j * (h - stile)) / 2, plane],
          [b - stile, stile, stile],
        );
      }
      w.box([leaf, "pane", 0], "glass", [cx, h / 2, plane], [b - 2 * stile, h - 2 * stile, 0.012]);
      w.box(
        [leaf, "handle", 0],
        "trim",
        [cx - (side * (b - stile)) / 2, h * 0.46, plane + s * stile * 0.68],
        [0.6 * stile, 0.22, 0.7 * stile],
      );
    }
    if (!door) {
      w.box([g, "base", "centre"], p.skirt, [0, p.base / 2, z], [2 * b - t, p.base, t * 0.7]);
      w.box(
        [g, "pane", "centre"],
        "glass",
        [0, (p.base + h) / 2, z],
        [2 * b - t, h - p.base, 0.012],
      );
    } else {
      const track: V = [0, h, z + s * t];
      w.box([g, "rail", "track"], "trim", track, [Math.max(2 * a, 4 * b), t, 1.2 * t]);
    }
  }
}
export default register(new GreenhouseBuilder(), {
  id: "greenhouse",
  category: "Horticulture",
  name: "Glasshouse",
  kg: 470,
  description: "Empty glazed gable with independent bay rhythm, door travel and missing sheets.",
  sheet: new URL("./examples.jpg", import.meta.url).href,
  examples: [
    ["Orangery", "Patinated metal and ridge cresting.", {}],
    [
      "Timber cold house",
      "Short, low-pitched and open at both ends.",
      {
        frame: "wood",
        width: 2.45,
        bays: 2,
        pitch: 1.24,
        crest: 0,
        rails: 2,
        purlins: 0,
        gutters: false,
        rise: 0.46,
        rearDoor: true,
        opening: 1,
      },
    ],
    [
      "Market span",
      "Long, closed and strongly framed.",
      {
        width: 4.88,
        bays: 8,
        pitch: 1.08,
        rise: 1.42,
        door: 0.48,
        opening: 0,
        skirt: "metal",
        metal: 0xa8babb,
        trim: 0x525d60,
        glass: 0x89cbea,
        crest: 0,
        purlins: 3,
      },
    ],
    [
      "Winter ruin",
      "Lost panes on a high masonry knee.",
      {
        bays: 4,
        missing: 0.58,
        base: 0.74,
        skirt: "stone",
        metal: 0x854a34,
        trim: 0x64724b,
        wear: 0.94,
        opening: 0.24,
        crest: 3,
        rails: 0,
      },
    ],
  ],
});
