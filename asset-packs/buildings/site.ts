import { siteAssetPack, sitePalette } from "@scenurgy/settlement-pack";
import type { SiteAssetOffer, SiteStyle, SiteFabrication } from "@scenurgy/settlement-pack";
import { budget, mesh } from "./houses/mesh";
import { survey as dwelling } from "./houses/construction";
import { decodeHouse } from "./houses/parameters";
import * as domestic from "./houses/materials";
import { survey as apartments } from "./apartments/survey";
import { decodeApartment } from "./apartments/parameters";
import * as residential from "./apartments/materials";
import { survey as commercial } from "./commercial/survey";
import { decodeCommercial } from "./commercial/parameters";
import * as civic from "./commercial/materials";
import { survey as industrial } from "./industrial/survey";
import { decodeIndustrial } from "./industrial/parameters";
import * as technical from "./industrial/materials";

/** @param style - Authoritative local context after scoped overrides.
 * @param seed - Same stable role subseed at both distances.
 * @returns Independent architectural intensities and complementary swatches.
 * Period 0.5 is contemporary. Crossing it fades between overlapping intensities,
 * not a discontinuous switch of the entire object's identity or scale. */
export function design(style: SiteStyle, seed: number) {
  const { period, richness } = style;
  const old = Math.max(0, 1 - 2 * period),
    future = Math.max(0, 2 * period - 1);
  // A different stream from the palette draw prevents brighter colours always
  // selecting taller massing. Rank depends on neither placement order nor LOD.
  const variation = (Math.imul(seed ^ 0x7342fd81, 0x85ebca6b) >>> 0) / 4294967296;
  const palette = sitePalette(style, seed);
  return {
    variation,
    richness,
    architecture: {
      medieval: old * (1 - richness * 0.5),
      gothic: old * richness,
      modern: 1 - old - future,
      scifi: future,
      interior: false,
      customColours: true,
      wallColour: palette.render,
      roofColour: palette.roof,
      accentColour: palette.accent,
      trimColour: palette.roofEdge,
    },
  };
}

/** @param d - One distance schedule from a real buildings survey.
 * @param substances - Role-local physical choices, independent of the paint.
 * @param palette - Pinned palette from the same controls.
 * @returns Native SDK triangles, retaining the builder's feature and material slots. */
function finish(
  d: Parameters<typeof mesh>[0],
  substances: SiteFabrication["substances"],
  palette: SiteFabrication["palette"],
): SiteFabrication {
  return { geometry: mesh(d), substances, palette, finishPrefix: "buildings:finish." };
}

/** Actual closing leaves at the ground storey; industrial shutters are hung
 * between jambs. Deliberately exclude raised rails, guard posts and canopies.
 * The joint solver rejects missing features and non-walkable jamb separation. */
const doorway: SiteAssetOffer["frontage"] = {
  kind: "door",
  wall(slot) {
    return (
      slot === "t0.f0.e1.wall" ||
      /^(front\.f0\.pier\d+\.|(?:w0\.f0\.e0|t0\.f0\.e1)\.(?:pier\d+|end)\.wall$)/.test(slot)
    );
  },
  member(slot) {
    return (
      slot.includes(".f0.") &&
      (slot.includes(".door.leaf.") ||
        /\.entry\.(left|right)\.(glass|panel|wood)$/.test(slot) ||
        /\.entry\.jamb[AB]\.dark$/.test(slot))
    );
  },
};

/** Inspect the actual first-storey entrance and supporting slab, not the declared
 * storey count alone. A closed exterior is a frontage, not a navigable interior.
 * At least one door member must stand in the positive Z half, touching grade.
 * The manufactured slab is permitted to extend 220 mm below the finished datum. */
const front: SiteAssetOffer["inspect"] = (item, geometry) => {
  if (geometry.bounds.max[1] < item.floors * 2.79 || geometry.bounds.min[1] < -0.221) return false;
  let support = false,
    entrance = false;
  for (const batch of geometry.batches)
    for (const run of batch.parts) {
      const bearing = run.part === "base.stone" || run.part.includes(".slab.");
      const door =
        run.part.includes(".f0.") && (run.part.includes(".entry.") || run.part.includes(".door."));
      if (!bearing && !door) continue;
      for (let i = 3 * run.firstFace; i < 3 * (run.firstFace + run.faceCount); i++) {
        const vertex = batch.indices[i];
        if (vertex === undefined) return false;
        const y = batch.positions[3 * vertex + 1],
          z = batch.positions[3 * vertex + 2];
        if (y === undefined || z === undefined) return false;
        if (bearing && Math.abs(y) < 0.001) support = true;
        if (door && z > 0 && y >= -0.001 && y < 0.45) entrance = true;
        if (support && entrance) return true;
      }
    }
  return false;
};

/** @param style - Exact individually resolved architectural intensities.
 * @param floors - Requested storeys. @param seed - Stable native feature key.
 * @returns The same low-level shape dials in both Site editions. */
export function siteDwellingParameters(style: SiteStyle, floors: number, seed: number) {
  const { architecture, richness, variation } = design(style, seed);
  return decodeHouse({
    ...architecture,
    width: 9 + variation,
    depth: 9,
    floors,
    plinth: 0,
    porch: 0,
    balcony: 0,
    rhythm: 0.16 + variation * 0.37,
    ornament: richness,
    glazing: 0.2 + style.period * 0.64,
    shutters: architecture.medieval,
    overhang: 0.32 + 0.22 * variation,
    pitch: 0.24 + variation * 0.55,
    chimney: 1 - style.period,
    dormer: richness * (1 - style.period),
    roof: style.period > 0.74 ? "flat" : variation < 0.45 ? "hip" : "gable",
  });
}

/** The compact 9 m minimum plan reserves up to 1.5 m per side for eaves,
 * ornament and the door landing. Larger storey counts belong to another family.
 * The standard site house remains eligible for a smaller or obstructed parcel. */
const home: SiteAssetOffer = {
  name: "Dwelling",
  label: "Detached residence",
  services: ["built:Housing", "site:Shelter"],
  parents: ["site:House"],
  parcel: { widthM: 12, depthM: 12, affinity: { period: 0.31, richness: 0.57 } },
  maxFloors: 3,
  inspect: front,
  frontage: doorway,
  survey(style, floors, seed, level) {
    const p = siteDwellingParameters(style, floors, seed);
    return finish(dwelling(p, seed, level), domestic.substances(p), domestic.palette(p));
  },
};

/** The successor fits the native roof shade against the actual reserved pad,
 * leaving the original Site recipe and its catalog-version lock available. */
const boundedHome: SiteAssetOffer = {
  ...home,
  survey(style, floors, seed, level, width, depth) {
    const p = siteDwellingParameters(style, floors, seed);
    return finish(
      dwelling(p, seed, level, true, { halfWidth: width / 2, front: depth / 2 }),
      domestic.substances(p),
      domestic.palette(p),
    );
  },
};

/** One native residential section with a single front bearing. Balcony and
 * bay depths consume the margin beyond the 17–19 m by 13 m floor plate. */
const block: SiteAssetOffer = {
  name: "Apartments",
  label: "Apartment building",
  services: ["built:Housing", "built:MultiFamily", "site:Shelter"],
  parents: ["site:Tower"],
  parcel: { widthM: 24, depthM: 18, minFloors: 2, affinity: { period: 0.74, richness: 0.46 } },
  floors: 5,
  maxFloors: 12,
  inspect: front,
  frontage: doorway,
  survey(style, floors, seed, level) {
    const { architecture, richness, variation } = design(style, seed);
    const p = decodeApartment({
      ...architecture,
      width: 17 + 2 * variation,
      depth: 13,
      floors,
      panel: (1 - richness) * architecture.modern,
      balconies: 0.12 + 0.62 * variation,
      glazing: 0.28 + 0.46 * style.period,
      ornament: richness,
      solar: architecture.scifi,
      fins: richness * architecture.scifi,
      shutters: architecture.medieval,
      rhythm: variation * 0.45,
    });
    return finish(apartments(p, seed, level).d, residential.substances(p), residential.palette(p));
  },
};

// At 180 bytes per native triangle in the current conservative stock
// accounting, 8192 triangles leave 96 KiB before the 1.5 MiB single-page
// charge. This is a provider detail target, not authority to allocate.
const publicExteriorTriangleTarget = 8192;

/** @param name - Concrete type. @param label - Discovery name.
 * @param services - Certified functional roles. @param purpose - Native room programme.
 * @param compact - Allow a bounded cheaper exterior representation before transferring.
 * @returns A public frontage. The 22–24 m plate allows the native two flight stair
 * and public circulation core. The graded lot includes projecting signage. */
function publicBuilding(
  name: string,
  label: string,
  services: readonly string[],
  purpose: "shop" | "office" | "civic",
  compact = false,
): SiteAssetOffer {
  return {
    name,
    label,
    services,
    parcel: { widthM: 28, depthM: 24 },
    floors: 2,
    maxFloors: 12,
    inspect: front,
    frontage: doorway,
    survey(style, floors, seed, level) {
      const { architecture, richness, variation } = design(style, seed);
      const p = decodeCommercial({
        ...architecture,
        purpose,
        floors,
        width: 22 + variation * 2,
        depth: 18,
        glazing: 0.22 + 0.64 * style.period,
        technology: style.period,
        luxury: richness,
        signage: purpose === "shop" ? 0.85 : 0.18,
        highTech: architecture.scifi * richness,
        neoclassical: architecture.medieval * richness,
      });
      let { d } = commercial(p, seed, level);
      // Use actual local triangle counts, never a floor or style-name trigger.
      // This provider's target leaves room for the placed approach and for
      // host accounting. Neither this target nor a simplified drawing waives
      // Site's independent byte, bearing, clearance or part verification.
      if (compact && level === 1 && budget(d).maxTriangles > publicExteriorTriangleTarget)
        d = commercial(p, seed, level, 0, undefined, "upper-surface/v1").d;
      return finish(d, civic.substances(p), civic.palette(p));
    },
  };
}

/** @param name - Concrete type. @param label - Discovery name.
 * @param services - Independent industrial uses. @param purpose - Native process programme.
 * @returns A fully enclosed technical hall without a detached service yard.
 * Distant chimney fields and off-site pipe runs require their own land. */
function works(
  name: string,
  label: string,
  services: readonly string[],
  purpose: "factory" | "warehouse",
): SiteAssetOffer {
  return {
    name,
    label,
    services,
    parcel: { widthM: 22, depthM: 28 },
    maxFloors: 10,
    inspect: front,
    frontage: doorway,
    survey(style, floors, seed, level) {
      const { architecture, variation, richness } = design(style, seed);
      const p = decodeIndustrial({
        ...architecture,
        purpose: purpose === "factory" && style.period < 0.25 ? "mill" : purpose,
        width: 16 + 2 * variation,
        depth: 18,
        floors,
        stacks: 0,
        technology: style.period,
        vernacular: architecture.medieval,
        highTech: architecture.scifi,
        glazing: 0.25 + 0.42 * richness,
      });
      return finish(industrial(p, seed, level).d, technical.substances(p), technical.palette(p));
    },
  };
}

/** Each family can be discovered through an abstract role or a conjunction
 * of uses. In particular a factory isn't a worktop and doesn't invoke seating. */
const uses = {
  Housing: "Residential housing",
  MultiFamily: "Multi-family housing",
  Business: "Business premises",
  Retail: "Retail premises",
  Assembly: "Public assembly building",
  Industry: "Industrial premises",
  Production: "Manufacturing",
  Warehouse: "Bulk storage",
};
const publicFamilies = [
  ["Shop", "Shop premises", ["built:Business", "built:Retail", "site:Trade"], "shop"],
  ["Office", "Office building", ["built:Business"], "office"],
  ["Hall", "Civic building", ["built:Assembly", "site:Gather"], "civic"],
] as const;
const industrialOffers = [
  works("Factory", "Production hall", ["built:Industry", "built:Production"], "factory"),
  works(
    "Depot",
    "Distribution warehouse",
    ["built:Industry", "built:Warehouse", "site:Storage"],
    "warehouse",
  ),
];

/** @param compact - Exact edition's commercial enclosed shell schedule.
 * @returns Supplies in the historical discovery order, with identical tags. */
function otherOffers(compact = false) {
  return [
    block,
    ...publicFamilies.map(([name, label, services, purpose]) =>
      publicBuilding(name, label, services, purpose, compact),
    ),
    ...industrialOffers,
  ];
}

/** Original Site fabricator, pinned for all older reads. */
export const siteBuildings = siteAssetPack(
  "built",
  "1.0.0",
  uses,
  [home, ...otherOffers()],
  "rigid-exterior/v1",
);

/** Optional successor that sizes the shade before any indexed geometry is built.
 * The rigid local proof key already includes the exact metric reservation. */
export const boundedSiteBuildings = siteAssetPack(
  "built",
  "1.1.0",
  uses,
  [boundedHome, ...otherOffers()],
  "rigid-exterior/v1",
);

/** Optional sequel to the footprint-fit edition. Costly native public facades
 * lower the upper-envelope drawing cost without changing the admission caps. */
export const compactCommercialSiteBuildings = siteAssetPack(
  "built",
  "1.2.0",
  uses,
  [boundedHome, ...otherOffers(true)],
  "rigid-exterior/v1",
);
