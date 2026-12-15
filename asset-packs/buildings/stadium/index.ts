import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { Draft } from "../houses/draft";
import { industrialModel } from "../industrial/compound";
import { decodeIndustrial } from "../industrial/parameters";
import { outline, stadiumEnvelope, type StadiumLayout } from "./layout";

/** Design pins for open-air match venues, independent of city style. */
export interface Stadium extends StadiumLayout {
  /** Optional roof fraction; cover at most the selected opposing stand sectors. */
  readonly roofCover: number;
  /** Paint for the shell's façade and concourse columns. */ readonly wallColour: number;
  /** Main roof colour. */ readonly roofColour: number;
  /** Seats and contrasting signage trim. */ readonly accentColour: number;
  /** Variation seed for minor architectural decoration. */ readonly seed: number;
}
const turn = Math.PI * 2, ground = 0.22, tread = 0.28;

/** @param p - Bounded open-air site. @param lod - Distance representation.
 * @param damage - Use the shared concrete, metal and composite stock paths.
 * @param quality - Independent near visual geometry quality.
 * @returns Projected stand segments, deterministic material batches and
 * designed voids for spectators and entrances. Never instantiate actors.
 * Radius is increased between tier bands while platform elevation rises;
 * all stock uses the same signed outline, not a generated heightmap. */
export function buildStadium(
  p: Stadium,
  lod: 0 | 1 | 2,
  damage = false,
  quality: GalleryGeometryQuality = "standard",
) {
  if (![p.fieldWidth,p.fieldLength,p.runoff,p.trackWidth,p.standDepth,p.standRise,p.promenade,
    p.rounding,p.roofCover,p.tiers].every(Number.isFinite) ||
    p.fieldWidth < 17 || p.fieldLength < 22 || p.runoff < 1 || p.trackWidth < 0 ||
    p.standDepth < 3 || p.standRise < 0.5 || p.promenade < 1 ||
    p.rounding < 0 || p.rounding > 1 || p.roofCover < 0 || p.roofCover > 1 ||
    !Number.isInteger(p.tiers) || p.tiers < 1 || p.tiers > 4)
    throw new RangeError("Invalid stadium site");
  const d = new Draft(lod, p.seed);
  const detailed = quality === "high" || quality === "ultra";
  const sectors = lod === 2 ? 16 : lod === 1 ? 32 : detailed ? 64 : 48;
  const tiers = lod === 2 ? Math.min(2, p.tiers) : p.tiers;
  const width = p.fieldWidth, length = p.fieldLength;
  d.group("pitch", "PlayingField", [0, 0, 0]);
  d.group("stand", "SpectatorStand", [0, 0, 0]);
  d.group("access", "PublicConcourse", [0, 0, 0]);
  d.box("pitch.turf", "PlayingSurface", "plaster", [0, ground / 2, 0], [width, ground, length],
    { parent: "pitch", solid: true });
  if (lod < 2) {
    d.box("pitch.halfway", "FieldMarking", "trim", [0, ground + 0.006, 0], [width, 0.011, 0.1],
      { parent: "pitch" });
    for (const side of [-1, 1] as const) {
      const name = side < 0 ? "away" : "home";
      const z = side * (length / 2 - 0.12);
      d.box("pitch." + name + ".line", "GoalLine", "trim", [0, ground + 0.006, z],
        [width, 0.011, 0.1], { parent: "pitch" });
      const goal = Math.min(3.66, width / 5);
      for (const x of [-goal, goal])
        d.box("pitch." + name + (x < 0 ? ".left" : ".right"), "GoalUpright", "trim",
          [x, ground + 1.22, z], [0.1, 2.44, 0.1], { parent: "pitch" });
      d.box("pitch." + name + ".bar", "GoalCrossbar", "trim", [0, ground + 2.44, z],
        [2 * goal + 0.1, 0.10, 0.10], { parent: "pitch" });
    }
  }

  const step = turn / sectors;
  for (let k = 0; k < sectors; k++) {
    const a = k * step, b = (k + 1) * step;
    const sid = String(k);
    if (p.trackWidth > 0) {
      const ai = outline(p, -p.trackWidth, a, ground), bi = outline(p, -p.trackWidth, b, ground);
      const ao = outline(p, 0, a, ground), bo = outline(p, 0, b, ground);
      d.face("track.lane." + sid, "RunningSurface", "tile", [0, 1, 0],
        [ai, bi, bo, ao], { parent: "access" });
      if (lod < 2) for (const lane of [1, 2, 3, 4]) {
        const centre = -p.trackWidth + p.trackWidth * lane / 5;
        const x = outline(p, centre - 0.035, a, ground + 0.006);
        const y = outline(p, centre - 0.035, b, ground + 0.006);
        const z = outline(p, centre + 0.035, b, ground + 0.006);
        const w = outline(p, centre + 0.035, a, ground + 0.006);
        d.face("track.stripe." + sid + "." + String(lane), "LaneMarking", "trim", [0, 1, 0],
          [x, y, z, w], { parent: "access" });
      }
    }
    const edge = p.standDepth;
    const walkway = edge + p.promenade;
    d.face("access.walk." + sid, "ConcoursePaving", "floor", [0, 1, 0],
      [outline(p, edge, a, ground), outline(p, edge, b, ground),
        outline(p, walkway, b, ground), outline(p, walkway, a, ground)], { parent: "access" });
    // Four equal cardinal cutouts are walkway openings, not invisible walls.
    // Coordinate-ratio IDs derive from a tier-independent angle, so reserved
    // admission does not depend on rendering detail. Roofs stop before them.
    if (k % (sectors / 4) === 0 || k % (sectors / 4) === sectors / 4 - 1) continue;
    const roof = Math.abs(Math.sin((a + b) / 2)) > 1 - p.roofCover * 0.45;
    for (let j = 0; j < tiers; j++) {
      const radial = p.standDepth * (j + 0.5) / tiers;
      const height = Math.max(tread, p.standRise * (j + 1) / tiers);
      const first = outline(p, radial, a, height / 2), last = outline(p, radial, b, height / 2);
      const prefix = "stand.sector." + sid + ".tier." + String(j);
      d.beam(prefix, "ConcreteTerrace", "stone", first, last, height, p.standDepth / tiers,
        { parent: "stand", solid: true });
      if (lod < 2) {
        const cap = 0.4 + 0.08 * d.random(prefix);
        d.beam(prefix + ".bench", "SpectatorBench", "accent",
          [first[0], height + cap / 2, first[2]], [last[0], height + cap / 2, last[2]],
          cap, 0.46, { parent: "stand" });
      }
    }
    if (roof) {
      // Vertical rear steel supports carry each chosen canopy; no detached
      // roof slices and no roof over the central pitch during inspection.
      const post = outline(p, edge + 0.25, a, 0);
      const hi = p.standRise + 3.2;
      d.box("stand.post." + sid, "CanopyColumn", "metal", [post[0], hi / 2, post[2]],
        [0.24, hi, 0.24], { parent: "stand", solid: true });
      const inner = edge * (1 - 0.52 * p.roofCover);
      d.face("stand.canopy." + sid, "WeatherCanopy", "roof", [0, 1, 0],
        [outline(p, inner, a, hi - 0.5), outline(p, inner, b, hi - 0.5),
          outline(p, edge + 0.25, b, hi), outline(p, edge + 0.25, a, hi)], { parent: "stand" });
    }
  }
  const envelope = stadiumEnvelope(p);
  const stock = decodeIndustrial({ customColours: true, wallColour: p.wallColour,
    roofColour: p.roofColour, accentColour: p.accentColour,
    roofStock: "metal", cladding: "concrete" });
  return industrialModel(d, stock, damage, quality, {
    Provider: "buildings:stadium", Width: envelope.width, Depth: envelope.depth, Tiers: p.tiers,
  }, {
    plaster: { substance: "concrete", appearance: { rgb: 0x557747, roughness: 0.88 } },
    tile: { substance: "concrete", appearance: { rgb: 0x934d42, roughness: 0.91 } },
  });
}
