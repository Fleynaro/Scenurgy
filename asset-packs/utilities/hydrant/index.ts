import type { AssetConstruction } from "@scenurgy/asset-sdk";
import { pivots } from "../construction/motion";
import { composePoses } from "@scenurgy/asset-sdk";
import { count, dial, finishes, metres, option, type Inputs } from "../construction/controls";
import { type Fixture, phase, pitch, roll, up, yaw, type V } from "../construction/fixture";
import { register } from "../construction/provider";

const fields = {
  height: metres("Casting height", 0.91, 0.53, 1.49),
  radius: metres("Barrel radius", 0.116, 0.07, 0.2, 0.002),
  flare: dial("Foot / barrel radius", 1.46, 1.15, 1.9),
  shoe: dial("Skirt fraction", 0.19, 0.1, 0.34),
  shoulder: dial("Outlets / casting height", 0.59, 0.49, 0.65),
  crown: dial("Crown fraction", 0.17, 0.12, 0.22),
  tip: dial("Crown top / base", 0.46, 0.28, 0.87),
  branches: count("Capped stubs", 3, 1, 4),
  spread: dial("Outlet arc", 206, 115, 270, 1, "°"),
  stub: dial("Outlet radius / body", 0.39, 0.21, 0.53),
  extension: dial("Projection / radius", 0.82, 0.38, 1.25),
  bolts: count("Flange bolts", 8, 0, 16),
  ribs: count("Skirt ribs", 10, 0, 20),
  collars: count("Raised bands", 2, 0, 4),
  chain: option("Decorative keeper chain"),
  chainDrop: dial("Keeper drop / barrel", 0.21, 0.1, 0.27),
  ...finishes(0xc24031, 0xe1ac56, 0x40484d),
};
/** A decorative sealed hydrant silhouette. No flow, controls or infrastructure. */
class HydrantBuilder {
  readonly fields = fields;
  /** @param p - Number of sealed decorative outlets. @param stock - Actual radial cap axes.
   * Only index the exposed external caps and their hex ends. Each stays
   * seated on its own stub; the keeper never stretches or follows another
   * branch. No supply, pressure, interior valve or flow is inferred here. */
  preview(p: Inputs<typeof fields>, stock: AssetConstruction, level: number) {
    // Without the hex heads at Far a revolved cap is rotationally symmetric.
    // Do not offer a detent that would amount to spinning a featureless disk.
    if (level === 2) return {};
    const at = pivots(stock);
    return {
      joints: Array.from({ length: p.branches }, (_, i) => {
        const key = "outlet." + String(i),
          cover = key + ".cap.cover";
        const pivot = at(cover),
          radius = Math.hypot(pivot[0], pivot[2]);
        const axis = [pivot[0] / radius, 0, pivot[2] / radius] as const;
        return {
          id: "index",
          path: [key],
          label: "Cap " + String(i + 1),
          initial: 0,
          durationTicks: 49,
          stops: [
            { id: "start", label: "Original index", value: 0 },
            { id: "offset", label: "Offset index", value: 1 },
          ],
          motions: [cover, key + ".nut.end"].map((root) => ({
            root,
            kind: "hinge" as const,
            pivot,
            axis,
            radians: Math.PI / 2,
          })),
        };
      }),
    };
  }

  /** @param f - Local assembly. @param p - Sculptural casting proportions. */
  compose(f: Fixture, p: Inputs<typeof fields>) {
    const h = p.height,
      r = p.radius,
      b = h * p.shoe,
      cap = h * (1 - p.crown),
      y = h * p.shoulder,
      foot = r * p.flare;
    f.foot("sole");
    f.datum("crown", up(h));
    f.turned("base", "base", "sole", "inset", up(0.16 * b), foot, 0.32 * b);
    f.turned("base", "skirt", "flare", "body", up(0.66 * b), r * 1.13, 0.68 * b, {
      taper: 1 / 1.13,
    });
    f.turned("core", "barrel", "casting", "body", up((b + cap) / 2), r, cap - b);
    f.turned("bonnet", "collar", "lip", "trim", up(cap - 0.024 * h), r * 1.18, 0.048 * h);
    f.turned(
      "bonnet",
      "crown",
      "dome",
      "body",
      up(cap + p.crown * h * 0.39),
      r * 1.14,
      p.crown * h * 0.78,
      { taper: p.tip },
    );
    f.turned(
      "bonnet",
      "nut",
      "stud",
      "trim",
      up(h - p.crown * h * 0.11),
      r * p.tip * 0.78,
      p.crown * h * 0.22,
      { shape: "hex" },
    );
    // Radial hardware stays within the actual annular ledge. A low flare
    // therefore shrinks the studs rather than punching them through the wall.
    for (let i = 0; i < p.bolts; i++) {
      const a = phase(i, p.bolts),
        rho = (foot + r * 1.13) / 2;
      f.turned(
        "base",
        "bolt",
        i,
        "trim",
        [rho * Math.cos(a), b * 0.32 + 0.012 * h, rho * Math.sin(a)],
        Math.min(0.09 * r, (foot - r * 1.13) * 0.36),
        0.024 * h,
        { shape: "hex", through: 0 },
      );
    }
    for (let i = 0; i < p.ribs; i++) {
      const a = phase(i, p.ribs);
      f.piece(
        "base",
        "rib",
        i,
        "body",
        [r * 1.055 * Math.cos(a), b * 0.645, r * 1.055 * Math.sin(a)],
        [r * 0.2, b * 0.65, r * 0.12],
        { turn: yaw(a), through: 1 },
      );
    }
    const stub = Math.min(r * p.stub, h * 0.083),
      reach = (1 + p.extension) * r;
    for (let i = 0; i < p.collars; i++) {
      const band = y - stub * 1.25 - b,
        at = b + ((i + 0.5) * band) / p.collars;
      f.turned(
        "core",
        "band",
        i,
        "trim",
        up(at),
        r * 1.04,
        Math.min(h * 0.016, (band * 0.54) / p.collars),
        { through: 1 },
      );
    }
    for (let i = 0; i < p.branches; i++) {
      const a = p.branches === 1 ? 0 : ((i / (p.branches - 1) - 0.5) * p.spread * Math.PI) / 180;
      const dir: V = [Math.sin(a), 0, Math.cos(a)];
      const at = (t: number): V => [dir[0] * t, y, dir[2] * t];
      // Clock the horizontal radial axis independently of the main cylinder.
      const turn = composePoses(
        { position: up(0), rotation: yaw(-a) },
        { position: up(0), rotation: pitch(Math.PI / 2) },
      ).rotation;
      const id = "outlet." + String(i),
        root = r * 0.8;
      f.turned(id, "branch", "neck", "body", at((root + reach) / 2), stub, reach - root, { turn });
      f.turned(id, "collar", "edge", "inset", at(reach - stub * 0.15), stub * 1.16, stub * 0.32, {
        turn,
      });
      f.turned(id, "cap", "cover", "trim", at(reach + stub * 0.13), stub * 0.92, stub * 0.26, {
        turn,
        taper: 0.85,
      });
      f.turned(id, "nut", "end", "inset", at(reach + stub * 0.41), stub * 0.37, stub * 0.3, {
        turn,
        shape: "hex",
        through: 1,
      });
      f.datum("stub." + String(i), at(reach + stub * 0.26), turn);
      if (!p.chain || i !== Math.floor(p.branches / 2)) continue;
      // One curved line of bored, alternating cast links. The radial plane
      // follows this particular capped stub even for an asymmetric two-arm view.
      const drop = p.chainDrop * h,
        dr = reach - r,
        baseSlope = stub * 0.55 - 4 * drop;
      // Uniform parameter steps pinch the links at the bottom of a parabola.
      // Arc length integrates hypot(dr, baseSlope+8*drop*t). The primitive
      // below is strictly increasing because the horizontal run dr > 0.
      const primitive = (u: number) =>
        (u * Math.hypot(dr, u) + dr * dr * Math.asinh(u / dr)) / (16 * drop);
      const initial = primitive(baseSlope),
        distance = primitive(baseSlope + 8 * drop) - initial;
      // Bound the link pitch by the barrel radius and outboard clearance.
      // An even interval count keeps both end links in the same orientation.
      // The validated dimensions bound the count below 70 intervals.
      const intervals = 2 * Math.ceil(distance / (2 * Math.min(0.21 * r, 0.46 * dr)));
      const diameter = (distance / intervals) * 1.42;
      for (let j = 0; j <= intervals; j++) {
        const target = initial + (distance * j) / intervals;
        let lo = 0,
          hi = 1;
        // 16 bisections keep the longest admissible link centre within
        // 0.03 mm of its station without a derivative-sensitive Newton step.
        for (let step = 0; step < 16; step++) {
          const mid = (lo + hi) * 0.5;
          if (primitive(baseSlope + 8 * drop * mid) < target) lo = mid;
          else hi = mid;
        }
        const t = j === 0 ? 0 : j === intervals ? 1 : (lo + hi) * 0.5;
        const rho = r + dr * t,
          dy = baseSlope + 8 * drop * t;
        const twist = composePoses(
          { position: up(0), rotation: yaw(-a) },
          { position: up(0), rotation: j % 2 ? roll(-Math.PI / 2) : pitch(-Math.atan2(dy, dr)) },
        ).rotation;
        f.turned(
          "keeper",
          "loop",
          j,
          "inset",
          [rho * dir[0], y - stub * 1.54 + stub * 0.55 * t - 4 * drop * t * (1 - t), rho * dir[2]],
          diameter / 2,
          diameter * 0.26,
          { turn: twist, bore: 0.57, shape: "fine", through: 0 },
        );
      }
    }
  }
}
export default register(new HydrantBuilder(), {
  id: "hydrant",
  name: "Hydrant casting",
  category: "Service stock",
  kg: 49,
  description: "Decorative sealed casting with clocked branches, bonnet, bolted base and keeper.",
  sheet: new URL("./examples.jpg", import.meta.url).href,
  examples: [
    ["Dock red", "Scarlet post with brass caps and draped keeper.", {}],
    [
      "Old brass",
      "A single short cast neck with dark patina.",
      {
        height: 0.69,
        radius: 0.104,
        branches: 1,
        flare: 1.79,
        ribs: 16,
        body: 0x468077,
        trim: 0xb59159,
        wear: 0.86,
        chain: false,
        collars: 3,
      },
    ],
    [
      "Industrial yellow",
      "Broad two-branch shell with contrasting cap faces.",
      {
        height: 1.1,
        radius: 0.154,
        branches: 2,
        spread: 155,
        tip: 0.68,
        body: 0xe7a330,
        trim: 0x556e80,
        collars: 1,
      },
    ],
    [
      "Polar marker",
      "Tall four-way white exterior with copper bands.",
      {
        height: 1.32,
        branches: 4,
        spread: 270,
        radius: 0.128,
        crown: 0.21,
        chain: false,
        body: 0xe0ded4,
        trim: 0xdc633d,
        inset: 0x384456,
        collars: 4,
        gloss: 0.77,
      },
    ],
  ],
});
