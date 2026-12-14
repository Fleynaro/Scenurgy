import type { GalleryBuilder, GalleryPreset } from "@scenurgy/asset-sdk";
import { cosmosHash } from "../geometry";
import {
  ASTRONOMICAL_UNIT_M as AU,
  SOLAR_MASS_KG as SUN,
  SOLAR_RADIUS_M as R,
  SPEED_OF_LIGHT_MS,
  binaryBarycentricPositions,
} from "../physics";
import type { SpaceBody, SpaceLayout } from "./request";
import { spaceSystemExamples } from "./titles";

// A light-year uses a Julian year, not the variable length of the calendar year.
const ly = SPEED_OF_LIGHT_MS * 365.25 * 86_400;

// [id, planet preset index, mean radius (m), semimajor axis (au), eccentricity,
// inclination, ascending node, longitude of perihelion, illustrative mean anomaly].
// Rounded JPL elements, Earth-Moon barycentre approximated as Earth. Phases were
// selected for separation, not taken from an ephemeris. See README for sources.
const planets = [
  ["Mercury", 1, 2439400, 0.3871, 0.20564, 7.005, 48.33, 77.46, 338],
  ["Venus", 2, 6051800, 0.72334, 0.00678, 3.395, 76.68, 131.6, 116],
  ["Earth", 0, 6371000, 1, 0.01671, 0, 0, 102.94, 238],
  ["Mars", 3, 3389500, 1.52371, 0.09339, 1.85, 49.56, -23.94, 161],
  ["Jupiter", 4, 69911000, 5.20289, 0.04839, 1.304, 100.47, 14.73, 72],
  ["Saturn", 5, 58232000, 9.53668, 0.05386, 2.486, 113.66, 92.6, 76],
  ["Uranus", 6, 25362000, 19.18916, 0.04726, 0.773, 74.02, 170.95, 201],
  ["Neptune", 7, 24622000, 30.06992, 0.00859, 1.77, 131.78, 44.96, 233],
] as const;

const solar: SpaceLayout = {
  metresPerUnit: AU / 12,
  atlas: { distancePower: 0.285, sizePower: 0.24, referenceRadiusM: 6371000, referenceSize: 0.24 },
  bodies: [
    { id: "Sun", builder: "star", atM: [0, 0, 0], radiusM: R },
    ...planets.map(
      ([id, preset, radiusM, a, e, i, node, longitude, mean]): SpaceBody => ({
        id,
        builder: "planet",
        parent: "Sun",
        preset,
        radiusM,
        orbit: {
          semiMajorAxisM: a * AU,
          eccentricity: e,
          inclinationDeg: i,
          ascendingNodeDeg: node,
          periapsisDeg: longitude - node,
          meanAnomalyDeg: mean,
        },
      }),
    ),
  ],
};

const pair = binaryBarycentricPositions(SUN, 0.14 * SUN, 0.18 * AU, -0.46);
const binary: SpaceLayout = {
  metresPerUnit: AU * 0.03,
  sky: { preset: 1 },
  atlas: { distancePower: 0.43, sizePower: 0.24, referenceRadiusM: R, referenceSize: 0.86 },
  bodies: [
    { id: "A", builder: "star", radiusM: R, atM: pair.one },
    { id: "B", builder: "star", radiusM: 0.171 * R, atM: pair.two, preset: 3 },
    {
      id: "Thalassa",
      builder: "planet",
      radiusM: 8500000,
      preset: 8,
      orbit: {
        semiMajorAxisM: 1.14 * AU,
        meanAnomalyDeg: 195,
        eccentricity: 0.08,
        inclinationDeg: 21,
        centralMassKg: 1.14 * SUN,
      },
    },
  ],
};

const moons: SpaceLayout = {
  metresPerUnit: 90e6,
  atlas: { distancePower: 0.68, sizePower: 0.36, referenceRadiusM: 69911000, referenceSize: 1.2 },
  bodies: [
    {
      id: "Zephyr",
      builder: "planet",
      preset: 4,
      radiusM: 69911000,
      atM: [0, 0, 0],
      rotationDeg: [12, -50, -14],
    },
    {
      id: "Cinder",
      builder: "planet",
      preset: 9,
      radiusM: 1737400,
      parent: "Zephyr",
      orbit: {
        semiMajorAxisM: 274e6,
        meanAnomalyDeg: 218,
        inclinationDeg: -13,
        centralMassKg: 1.9e27,
      },
    },
    {
      id: "Pearl",
      builder: "planet",
      preset: 10,
      radiusM: 1560800,
      parent: "Zephyr",
      orbit: {
        semiMajorAxisM: 456e6,
        meanAnomalyDeg: 35,
        inclinationDeg: 15,
        centralMassKg: 1.9e27,
      },
    },
    {
      id: "Shard",
      builder: "small-body",
      radiusM: 120000,
      parent: "Zephyr",
      rotationDeg: [60, 32, 47],
      orbit: {
        semiMajorAxisM: 892e6,
        eccentricity: 0.35,
        meanAnomalyDeg: 260,
        inclinationDeg: 137,
        centralMassKg: 1.9e27,
      },
    },
  ],
};

// World coordinates are large; local offsets are kilometres. Freeze every sample
// into ordinary editable body data. The runtime has no "stream" placement mode.
const rubble: SpaceLayout = {
  originM: [AU, 3000000, -8000],
  metresPerUnit: 2100,
  seed: 48121,
  sky: { preset: 2 },
  bodies: Array.from({ length: 15 }, (_, i): SpaceBody => {
    const roll = (axis: number) => cosmosHash(48121, i, axis);
    const u = i - 7;
    return {
      id: "rock-" + String(i),
      builder: "small-body",
      radiusM: Math.round(140 + roll(0) ** 2 * 600 + 1030 * Math.exp(-u * u)),
      rotationDeg: [360 * roll(1), 360 * roll(2), 360 * roll(3)],
      atM: [
        AU + u * 1400 + roll(4) * 580,
        3000000 + u * 430 + (roll(5) - 0.5) * 4200,
        -8000 - u * 1550 + (roll(6) - 0.5) * 3600,
      ],
    };
  }),
};

const encounter: SpaceLayout = {
  metresPerUnit: 32000 * ly,
  sky: { preset: 2 },
  atlas: { distancePower: 1, sizePower: 0.65, referenceRadiusM: 54000 * ly, referenceSize: 1.6 },
  bodies: [
    {
      id: "Whorl",
      builder: "galaxy",
      radiusM: 54000 * ly,
      atM: [-43000 * ly, 6000 * ly, 34000 * ly],
    },
    {
      id: "Skein",
      builder: "galaxy",
      preset: 1,
      radiusM: 65000 * ly,
      atM: [39000 * ly, -5000 * ly, -36000 * ly],
      rotationDeg: [49, 31, -60],
    },
    {
      id: "Knot",
      builder: "galaxy",
      preset: 6,
      radiusM: 2900 * ly,
      atM: [-42000 * ly, 7000 * ly, -66000 * ly],
      rotationDeg: [0, 35, 27],
    },
  ],
};

const nursery: SpaceLayout = {
  metresPerUnit: 0.004 * ly,
  seed: 237,
  atlas: { distancePower: 0.64, sizePower: 0.17, referenceRadiusM: 12 * ly, referenceSize: 2.9 },
  bodies: [
    { id: "Veil", builder: "nebula", radiusM: 12 * ly, values: { radiusLy: 12 }, atM: [0, 0, 0] },
    {
      id: "Reflection",
      builder: "nebula",
      radiusM: 5 * ly,
      values: { radiusLy: 5 },
      preset: 3,
      atM: [-0.011 * ly, 0.002 * ly, 0.004 * ly],
      rotationDeg: [44, 12, -36],
    },
    {
      id: "Mint",
      builder: "star",
      radiusM: 8.2 * R,
      preset: 2,
      atM: [0.004 * ly, 0.002 * ly, -0.001 * ly],
    },
    { id: "Flax", builder: "star", radiusM: R, atM: [-0.002 * ly, 0.001 * ly, 0.006 * ly] },
    {
      id: "Rose",
      builder: "star",
      radiusM: 0.171 * R,
      preset: 3,
      atM: [-0.0005 * ly, -0.002 * ly, -0.001 * ly],
    },
  ],
};

const layouts = [solar, binary, moons, rubble, encounter, nursery] as const;

/** Only advertise examples whose provider/preset references can be resolved. */
export function examples(catalog: ReadonlyMap<string, GalleryBuilder>): GalleryPreset[] {
  const presets: GalleryPreset[] = [];
  for (const [n, layout] of layouts.entries()) {
    const title = spaceSystemExamples[n];
    if (!title || !layout.bodies.every((b) => catalog.get(b.builder)?.presets[b.preset ?? 0]))
      continue;
    const starfield = Boolean(catalog.get("star-sky")?.presets[layout.sky?.preset ?? 0]);
    presets.push({
      ...title,
      values: {
        layout: JSON.stringify(starfield ? layout : { ...layout, sky: undefined }, null, 2),
        projection: layout.atlas ? "atlas" : "physical",
        lod: "mid",
        starfield,
        showOrbits: layout.bodies.some((b) => b.orbit),
      },
    });
  }
  // A new provider can be inspected on its own without a special scenario.
  if (!presets.length) {
    const first = [...catalog.values()].find((b) => b.id !== "star-sky" && b.presets[0]);
    if (!first) throw new TypeError("Space system requires a body provider");
    const radius = first.presets[0]?.values.radiusM;
    const radiusM = typeof radius === "number" ? radius : 1;
    const layout: SpaceLayout = {
      metresPerUnit: radiusM,
      bodies: [{ id: "primary", builder: first.id, atM: [0, 0, 0], radiusM }],
    };
    presets.push({
      name: "Single body",
      description: "One independently supplied body in an editable local frame.",
      values: {
        layout: JSON.stringify(layout, null, 2),
        projection: "physical",
        lod: "mid",
        starfield: false,
        showOrbits: false,
      },
    });
  }
  return presets;
}

export { layouts as spaceLayouts };
