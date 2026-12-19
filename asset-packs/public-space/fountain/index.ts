import type { AssetConstruction } from "@scenurgy/asset-sdk";
import { inlays } from "../workshop/lighting";
import {
  count,
  metres,
  scalar,
  stock,
  stone,
  surface,
  tint,
  toggle,
  lighting,
  type Spec,
} from "../workshop/controls";
import type { Fixture } from "../workshop/fixture";
import { turn, type V } from "../workshop/section";
import { register } from "../workshop/provider";

const controls = {
  radius: metres("Outer basin radius", 1.85, 0.75, 4),
  height: metres("Basin wall height", 0.48, 0.28, 0.95),
  thickness: scalar("Wall / radius", 0.11, 0.06, 0.22),
  lip: metres("Coping height", 0.065, 0.025, 0.14, 0.005),
  courses: count("Coping bands", 2, 0, 4),
  rings: count("Wall medallions", 16, 0, 32),
  shell: stock("Basin material", "stone", "metal"),
  centre: stock("Column material", "stone", "trim", "metal"),
  rise: metres("Nozzle above coping", 1.75, 0.45, 3.2),
  stem: scalar("Column radius / basin radius", 0.075, 0.04, 0.13, 0.005),
  tiers: count("Raised dishes", 2, 0, 3),
  reach: scalar("Largest dish / basin radius", 0.39, 0.26, 0.46),
  jets: count("Radial jets", 12, 0, 20),
  spread: scalar("Jet landing / free pool radius", 0.82, 0.72, 0.93),
  arc: metres("Extra halfway lift above clear path", 0.68, 0.2, 1.8),
  stream: metres("Jet radius", 0.016, 0.008, 0.033, 0.001),
  phase: scalar("Jet azimuth", 0, 0, 359, 1, "°"),
  fill: scalar("Filled fraction", 0.79, 0, 1),
  luminous: toggle("Illuminated wall bands", false),
  water: tint("Water tint", 0x58c5d2),
  ...lighting,
  stone,
  ...surface,
};
/** @param p - The same dimensions used by both stock and player.
 * @returns Solved clearance and stream travel; never re-integrate gravity in a renderer. */
function trajectory(p: Spec<typeof controls>) {
  const r = p.radius,
    h = p.height,
    lip = p.lip,
    inner = r * (1 - p.thickness),
    floor = 0.23 * h,
    level = floor + (h - floor) * p.fill,
    y = h + lip + p.rise,
    mouth = 0.65 * p.stem * r,
    jetRadius = Math.min(p.stream, (0.42 * turn * mouth) / Math.max(1, p.jets));
  const start = y + jetRadius * 2;
  // Crossing a lip at fractional radius u constrains the parabolic
  // displacement 4 u(1-u) * lift at that same station. Solve per dish;
  // a high stem and a wide low dish must not truncate an explicit arc.
  // 16 sampling intervals bound interpolation loss by lift / 256.
  const landing = inner * p.spread;
  let clearance = 0;
  for (let j = 0; j < p.tiers; j++) {
    const pitch = p.rise / (p.tiers + 1);
    const edge = r * p.reach * Math.pow(0.71, j) * 1.01 + jetRadius;
    const u = (edge - mouth) / (landing - mouth);
    const target = h + lip + (j + 1.12) * pitch + jetRadius;
    if (u > 0 && u < 1) {
      const need = (target - start * (1 - u) - level * u) / (4 * u * (1 - u) - 1 / 256);
      clearance = Math.max(clearance, need);
    }
  }
  const lift = p.arc + clearance;

  return { mouth, jetRadius, start, landing, lift, level };
}

/** Static fountain section. The dish lips and parapet have genuine hollow
 * bores; fluid is a visible, non-solid volume, not a particle simulation. */
class FountainBuilder {
  readonly controls = controls;
  /** @param p - Admitted nozzle ring. @param stock - Actual inlay owners.
   * @param level - Emitted detail. Each stream belongs to the same occurrence
   * as its orifice: moving either alone could detach a jet from its feed.
   * With no water this still turns the physical distributor, never fabricating fluid. */
  preview(p: Spec<typeof controls>, stock: AssetConstruction, level: number) {
    const { mouth, landing, lift, level: waterLevel } = trajectory(p);
    // The ballistic vertical coefficient is g Δt² / 2 = 4 × lift.
    // Feed changes meter a fixed-head nozzle bank, not the basin fill.
    const spray =
      p.jets > 0
        ? {
            kind: "flow" as const,
            id: "pump",
            label: "Pump flow",
            durationTicks: 28,
            initial: 1,
            parts: Array.from({ length: p.jets }, (_, i) => "jet" + String(i) + ".stream"),
            centre: [0, 0] as const,
            start: mouth,
            end: landing,
            level: waterLevel,
            travel: Math.sqrt((8 * lift) / 9.81),
            phase: p.phase / 360,
            distributor: { id: "distributor" },
          }
        : undefined;
    return {
      ...(p.fill > 0 && {
        water: [
          {
            surfaces: [
              "basin.water",
              ...Array.from({ length: p.tiers }, (_, i) => "dish" + String(i) + ".water"),
            ],
            ...(spray && { spray }),
          },
        ],
      }),
      joints: p.jets
        ? [
            {
              id: "distributor",
              label: "Nozzle ring azimuth",
              initial: p.phase / 360,
              durationTicks: 330,
              motions: Array.from({ length: p.jets }, (_, i) => ({
                root: "group.jet" + String(i),
                kind: "hinge" as const,
                axis: [0, 1, 0] as const,
                pivot: [0, p.height + p.lip + p.rise, 0] as const,
                radians: -turn,
              })),
            },
          ]
        : [],
      ...inlays(p, stock, level, "Coping bands", p.radius * 1.65, ([x, y]) => [
        x,
        y,
        p.radius * 1.009 + 0.01,
      ]),
    };
  }

  /** @param f - Survey model. @param p - Dimensions and optional dressing. */
  compose(f: Fixture, p: Spec<typeof controls>) {
    const r = p.radius,
      h = p.height,
      inner = r * (1 - p.thickness),
      lip = p.lip,
      floor = 0.23 * h,
      level = floor + (h - floor) * p.fill,
      y = h + lip + p.rise,
      shaft = p.stem * r;
    const axis = (height: number): V => [0, height, 0];
    f.foot("base", axis(0));
    f.datum("feed", axis(y));
    f.bar("basin.foundation", "footing", p.shell, axis(0), axis(floor), r * 1.04, {
      taper: 1 / 1.04,
    });
    f.bar("basin.casing", "wall", p.shell, axis(floor), axis(h), r, { bore: inner / r });
    f.bar("basin.coping", "rim", p.shell, axis(h), axis(h + lip), 1.035 * r, {
      bore: inner / (1.035 * r),
    });
    for (let i = 0; i < p.courses; i++) {
      const z = floor + (0.12 + (0.76 * (i + 0.5)) / p.courses) * (h - floor),
        band = 0.07 * (h - floor);
      f.bar(
        "basin.band." + String(i),
        "inlay",
        p.luminous ? "light" : "trim",
        axis(z - band / 2),
        axis(z + band / 2),
        r * 1.009,
        { bore: 0.98, last: 1 },
      );
    }
    for (let i = 0; i < p.rings; i++) {
      const angle = (turn * i) / p.rings;
      const point = (d: number): V => [d * Math.cos(angle), (h + floor) / 2, d * Math.sin(angle)];
      const boss = Math.min(0.2 * (h - floor), (0.29 * turn * r) / p.rings);
      // Offset starts inside the wall so angular sampling cannot detach a boss.
      f.bar(
        "basin.boss." + String(i),
        "inlay",
        "trim",
        point(0.99 * r),
        point(r + boss * 0.4),
        boss,
        { last: 0, taper: 0.65 },
      );
    }
    // Water is translucent closed stock. Its hidden bottom fan used to
    // coincide with the stone cap, showing radial depth speckles through the
    // free surface. Seat only the underside in masonry. At the smallest
    // settings the base is 64.4 mm thick and the shortest dish is 30.375 mm.
    // No visible level, landing, collision proxy or dry component moves.
    const seated = (bottom: number) => axis(bottom - 0.003);
    if (p.fill > 0) f.bar("basin.water", "pool", "water", seated(floor), axis(level), inner);
    f.bar("tower.shaft", "stem", p.centre, axis(floor), axis(y), shaft, { taper: 0.56 });
    f.bar("tower.base", "footing", p.centre, axis(floor), axis(h + lip), shaft * 1.52, {
      taper: 0.82,
    });
    for (let i = 0; i < p.tiers; i++) {
      // Dishes shrink upward and share no fixed-count silhouettes. The floor
      // rises as a frustum; an outer lip surrounds the level shelf above it.
      const k = "dish" + String(i),
        pitch = p.rise / (p.tiers + 1),
        a = h + lip + pitch * (i + 1),
        b = r * p.reach * Math.pow(0.71, i);
      f.bar(k + ".tray", "bowl", p.centre, axis(a - pitch * 0.27), axis(a), b * 0.51, {
        taper: 1 / 0.51,
      });
      f.bar(k + ".coping", "rim", "trim", axis(a), axis(a + pitch * 0.12), b * 1.01, {
        bore: 0.91,
      });
      if (p.fill > 0)
        f.bar(k + ".water", "pool", "water", seated(a), axis(a + 0.1 * pitch * p.fill), b * 0.92);
    }
    f.bar("tower.crown", "cap", "trim", axis(y - 0.12 * p.rise), axis(y), shaft * 0.95, {
      taper: 0.85,
    });
    const { mouth, jetRadius, start, landing, lift } = trajectory(p);
    for (let i = 0; i < p.jets; i++) {
      const a = turn * (i / p.jets + p.phase / 360);
      const station = (d: number, h: number): V => [d * Math.cos(a), h, d * Math.sin(a)];
      const k = "jet" + String(i);
      f.bar(
        k + ".orifice",
        "nozzle",
        "metal",
        station(mouth, y),
        station(mouth, y + jetRadius * 2),
        jetRadius * 1.2,
        { solid: false },
      );
      if (!p.fill) continue;
      const path = Array.from({ length: 17 }, (_, j): V => {
        const t = j / 16;
        return station(
          mouth + (landing - mouth) * t,
          start * (1 - t) + level * t + 4 * lift * t * (1 - t),
        );
      });
      f.strand(k + ".stream", "stream", "water", path, jetRadius);
    }
  }
}
export default register(new FountainBuilder(), {
  id: "fountain",
  name: "Tiered fountain",
  category: "Civic landmarks",
  kg: 1550,
  sheet: new URL("./examples.jpg", import.meta.url).href,
  description:
    "Open coping, stacked dishes, fill plane and metered moving spray. Set fill to zero for a drained basin.",
  examples: [
    ["Promenade", "Twin stone dishes with a radial fan.", {}],
    [
      "Copper lily",
      "Patinated copper on a shallow dark pool.",
      {
        radius: 1.24,
        height: 0.38,
        tiers: 1,
        rise: 0.8,
        rings: 0,
        centre: "trim",
        trim: 0x58877a,
        stone: 0x494e52,
        jets: 7,
        arc: 0.96,
        wear: 0.65,
      },
    ],
    [
      "Dried court",
      "A drained three-tier monument.",
      {
        fill: 0,
        rings: 24,
        tiers: 3,
        centre: "stone",
        stem: 0.095,
        rise: 2.45,
        wear: 0.86,
        stone: 0x968878,
      },
    ],
    [
      "Halo",
      "Inlaid steel bowl, low centre and high jets.",
      {
        shell: "metal",
        centre: "metal",
        tiers: 0,
        rise: 0.48,
        arc: 1.31,
        courses: 3,
        luminous: true,
        emission: 1.9,
        jets: 19,
        water: 0x65e2ff,
        rings: 0,
        metal: 0x293949,
      },
    ],
  ],
});
