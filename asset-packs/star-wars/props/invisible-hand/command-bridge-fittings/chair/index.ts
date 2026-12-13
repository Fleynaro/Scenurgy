import { block, turned, slab, medallion, mapProfile } from "../../../shared/profiles";
import { fitting } from "../model";
import { offset, panel, upright } from "../forms";

/** Distinctive elevated bridge station. It has a high centre headrest, open
 * leg well, paired arm pods, side lamps and a gridded foot box. No occupant
 * or acting behaviour is part of the static construction. */
export const commandChair = fitting(
  "command-chair",
  "Bridge command chair",
  "Raised centre seat, faceted head shroud, pivot housings and side markers.",
  {
    width: [1.88, 1.24, 2.7, 0.01, "Outer pod span (m)"],
    height: [2.24, 1.62, 2.85, 0.01, "Crown height (m)"],
    depth: [1.84, 1.24, 2.48, 0.01, "Base depth (m)"],
    rise: [0.37, 0.31, 0.46, 0.01, "Seat level / height"],
    backWidth: [0.62, 0.48, 0.73, 0.01, "Back width fraction"],
    bevel: [0.115, 0.045, 0.17, 0.001, "Crown chamfer fraction"],
    rake: [0.094, 0.005, 0.144, 0.001, "Back setback / depth"],
    drum: [0.152, 0.093, 0.177, 0.001, "Drum radius / height"],
    rings: [3, 1, 5, 1, "Bands per arm drum"],
    reach: [0.45, 0.32, 0.59, 0.01, "Arm depth fraction"],
    armLift: [0.12, 0.09, 0.17, 0.01, "Arm rise / height"],
    vents: [5, 0, 8, 1, "Foot grille louvers"],
    inserts: [3, 1, 5, 1, "Back pad courses"],
    markers: [true, "Rear medallion and side indicators"],
    pilotKeys: [3, 0, 7, 1, "Arm indicator count"],
  },
  ["frame", "skin", "edge", "pad", "gap", "amber", "signal"],
  [
    ["Command bridge", "Tall piloting seat with concentric marker and ribbed drum pivots.", {}],
    [
      "Survey station",
      "Low wide chair with a cream shroud and dark instrument housings.",
      {
        height: 1.81,
        width: 2.04,
        rake: 0.023,
        backWidth: 0.72,
        markers: false,
        pilotKeys: 5,
        inserts: 2,
        signal: 0x4cc5ff,
        skin: 0xbeb5a1,
        pad: 0x4d3a28,
      },
    ],
    [
      "Flag station",
      "Narrow, swept high back with brass bands, red pads and dark trim.",
      {
        width: 1.55,
        height: 2.57,
        depth: 2.06,
        rake: 0.133,
        frame: 0x29232e,
        edge: 0xb69657,
        pad: 0x522137,
        amber: 0xffbf65,
        inserts: 5,
        rings: 5,
        polish: 0.94,
      },
    ],
  ],
  (d, p) => {
    const h = p.rise,
      b = p.backWidth / 2,
      z = -0.248;
    // An octagonal footprint keeps angled inspection views close to the
    // reference. The ramp belongs to the host deck and must stay separate.
    d.add("base", "foot", "frame", block(0, 0.045, 0, 0.986, 0.09, 0.985, 0.53), {
      solid: true,
      foot: [0, 0, 138],
    });
    d.add("plinth", "plinth", "skin", block(0, 0.115, -0.014, 0.872, 0.081, 0.778, 0.49), {
      solid: true,
    });
    d.add("spine", "pylon", "frame", upright(0, 0.131, 0.064, 0.366, h - 0.166, 0.672, -0.102), {
      solid: true,
    });
    d.add("foot", "pedal", "edge", upright(0, 0.093, 0.372, 0.283, h - 0.139, 0.129, -0.123), {
      solid: true,
    });
    // Near-only slats lie on the actual sloping front; the surrounding
    // service plate remains visible even after individual slots are culled.
    const run = h - 0.139;
    d.add(
      "grille",
      "grille",
      "gap",
      upright(0, 0.1, 0.432, 0.187, run * 0.916, 0.024, -0.123 * 0.916),
    );
    for (let j = 0; j < p.vents; j++) {
      const t = ((j + 0.5) * 0.87) / p.vents;
      d.add(
        "slat" + String(j),
        "slat",
        "edge",
        block(0, 0.1 + t * run, 0.445 - 0.123 * t, 0.17, (run * 0.41) / p.vents, 0.018),
        { last: 0 },
      );
    }
    d.add("cushion", "pad", "pad", block(0, h - 0.027, 0.023, 0.536, 0.092, 0.488, 0.27), {
      solid: true,
    });
    const low = h - 0.123,
      high = 1 - low;
    const back = (y: number) => z - (p.rake * (y - low)) / high;
    // Shear the whole back around its lower station. This retains both the
    // flat crown and the tab at the foot while preserving every inlay offset.
    const rake = (v: ReturnType<typeof slab>) => mapProfile(v, ([x, y, q]) => [x, y, q + back(y)]);
    d.add(
      "back",
      "back",
      "frame",
      rake(
        slab(
          [
            [-b, low],
            [b, low],
            [b, 1 - p.bevel],
            [b - p.bevel * 0.79, 1],
            [-b + p.bevel * 0.79, 1],
            [-b, 1 - p.bevel],
          ],
          -0.104,
          0.121,
        ),
      ),
      { solid: true },
    );
    d.add(
      "insert",
      "panel",
      "gap",
      rake(offset(0, (1 + h) * 0.5, 0.125)(panel(1.68 * b, (1 - h) * 0.848, 0.045, 0.145))),
      { last: 1 },
    );
    // The top cushion and lower courses have distinct semantics. Each course
    // has its own pose; altering the count cannot rename the crown itself.
    const dy = (0.78 - h) / p.inserts;
    for (let j = 0; j < p.inserts; j++)
      d.add(
        "course" + String(j),
        "pad",
        "pad",
        rake(offset(0, h + dy * (j + 0.5), 0.157)(panel(1.49 * b, dy * 0.88, 0.08, 0.16))),
        { solid: true },
      );
    d.add(
      "head",
      "headrest",
      "skin",
      rake(offset(0, 0.881, 0.14)(panel(1.46 * b, 0.196, 0.095, 0.17))),
      { solid: true },
    );
    d.add(
      "bolster",
      "pad",
      "pad",
      rake(offset(0, 0.866, 0.187)(panel(1.22 * b, 0.154, 0.057, 0.27))),
      { last: 1 },
    );
    d.add(
      "crest",
      "shield",
      "skin",
      rake(offset(0, 0.669, -0.106)(panel(1.58 * b, 0.448, 0.087, 0.19))),
      { last: 1 },
    );
    if (p.markers) {
      d.add("medallion", "ring", "gap", rake(medallion(0, 0.677, 0.104, 0.09, -0.16, -0.092)));
      d.add("beacon", "lens", "amber", rake(medallion(0, 0.677, 0.088, 0.075, -0.17, -0.151)));
      d.add("disc", "hub", "frame", rake(medallion(0, 0.677, 0.043, 0.037, -0.175, -0.168)), {
        last: 1,
      });
      d.add("lamp", "light", "amber", rake(medallion(0, 0.677, 0.034, 0.028, -0.183, -0.17)), {
        last: 0,
      });
      for (let i = 0; i < 3; i++) {
        const ang = (i * 2 * Math.PI) / 3;
        d.add(
          "spoke" + String(i),
          "rib",
          "frame",
          rake(
            mapProfile(block(0, 0.058, 0, 0.008, 0.046, 0.009), ([x, y, q]) => [
              x * Math.cos(ang) - y * Math.sin(ang),
              0.677 + x * Math.sin(ang) + y * Math.cos(ang),
              q - 0.173,
            ]),
          ),
          { last: 0 },
        );
      }
    }
    for (const side of [-1, 1]) {
      const key = side < 0 ? "port" : "starboard",
        x = side * 0.374,
        arm = h + p.armLift,
        y = h - 0.069;
      d.group(key, "armPod", [x, y, 0]);
      // A revolved axle is drawn along local X. Keep the outside cap below
      // the chair's half width regardless of the number of bright nested rings.
      const drum = (at: number, w: number, r: number) =>
        mapProfile(
          turned(
            [
              [at - w / 2, r, r],
              [at + w / 2, r, r],
            ],
            24,
          ),
          ([u, v, q]) => [side * v, y + u, -0.028 + q],
        );
      d.add(key + ".pivot", "hub", "gap", drum(0.374, 0.241, p.drum), { solid: true });
      for (let i = 0; i < p.rings; i++) {
        const at = 0.28 + (0.185 * (i + 0.5)) / p.rings;
        d.add(
          key + ".ring" + String(i),
          "collar",
          "edge",
          drum(at, 0.087 / p.rings, p.drum * 1.066),
          { last: 1 },
        );
      }
      d.add(
        key + ".bracket",
        "support",
        "frame",
        block(x, h, -0.02, 0.18, p.armLift * 2, 0.321, 0.45),
        { solid: true },
      );
      d.add(
        key + ".arm",
        "arm",
        "skin",
        block(x, arm, -0.205 + p.reach / 2, 0.192, 0.093, p.reach, 0.32),
        { solid: true },
      );
      d.add(
        key + ".rest",
        "pad",
        "pad",
        block(x, arm + 0.05, -0.215 + p.reach / 2, 0.145, 0.035, p.reach * 0.71, 0.17),
        { last: 1 },
      );
      d.add(
        key + ".control",
        "panel",
        "gap",
        block(x, arm + 0.053, -0.205 + p.reach * 0.88, 0.15, 0.056, p.reach * 0.205, 0.156),
        { solid: true },
      );
      for (let i = 0; i < p.pilotKeys; i++)
        d.add(
          key + ".key" + String(i),
          "key",
          i % 2 ? "amber" : "signal",
          block(
            x + 0.11 * ((i + 0.5) / p.pilotKeys - 0.5),
            arm + 0.083,
            p.reach * 0.88 - 0.205,
            0.083 / p.pilotKeys,
            0.009,
            0.047,
          ),
          { last: 0 },
        );
      if (p.markers)
        d.add(
          key + ".marker",
          "light",
          "amber",
          offset(x, arm, -0.213)(panel(0.097, 0.03, 0.018, 0.25)),
          { last: 1 },
        );
    }
  },
);
