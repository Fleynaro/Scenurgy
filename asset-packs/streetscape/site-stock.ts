import { siteAssetPack, siteNativeGround, sitePalette } from "@scenurgy/settlement-pack";
import type { SiteStyle } from "@scenurgy/settlement-pack";
import bollard from "./bollard";
import rack from "./cycle-rack";
import direction from "./direction-post";
import fence from "./fence";
import bin from "./litter-bin";
import planter from "./planter";
import stop from "./shelter";
import light from "./street-light";
import seats from "./waiting-seats";

const prefix = "street-fixtures:";
/** @param style - Admitted local period, wealth and hue. @param seed - Stable owner variation.
 * @returns Native coating, hardware and wear dials shared by this one pack. Decimal
 * dials snap to the editor's declared 0.01 increments; no named era clips a hard field. */
function finish(style: SiteStyle, seed: number) {
  const p = sitePalette(style, seed);
  return {
    metal: p.metal,
    trim: p.accent,
    wear: Math.round(68 - style.richness * 59) / 100,
    polish: Math.round(14 + style.richness * 73) / 100,
  };
}

/** Independently install flat pieces and declared services; the registry decides
 * placement and can substitute any compatible supplier. A fence is a bounded
 * segment, not an inferred parcel outline or a substitute for an exact barrier path.
 * @param version - Exact sealed recipe edition.
 * @param compactBollard - True only on the new one-post portable reservation. */
function edition(version: string, compactBollard: boolean) {
  return siteAssetPack(
    "street-fixtures",
    version,
    {
      Barrier: "Dry ground barrier",
      Signpost: "Static sign post",
      PlantingBed: "Contained street planting bed",
      RefuseBin: "Outdoor refuse fixture",
      CycleStand: "Anchored cycle stand",
      WaitingCover: "Covered waiting place",
      WaitingPlace: "Outdoor seating fixture",
    },
    [
      siteNativeGround(fence.native, {
        name: "Fence",
        label: "Detailed modular fence segment",
        services: [prefix + "Barrier"],
        parcel: { widthM: 4, depthM: 1.2, affinity: { period: 0.27, richness: 0.47 } },
        settings(style, seed) {
          const p = sitePalette(style, seed);
          // Two 1.7 m bays plus the pier caps fit the 4 m graded width in
          // every period. Stock selection affects individual members only.
          const timber = style.period < 0.35;
          return {
            ...finish(style, seed),
            bays: 2,
            pitch: 1.7,
            postStock: timber ? "wood" : style.richness > 0.64 ? "stone" : "metal",
            railStock: timber ? "wood" : "metal",
            picketStock: timber ? "wood" : "metal",
            plinth: timber ? 0 : Math.round(19 * style.richness) / 100,
            pickets: 8 + Math.round(style.richness * 4),
            medallions: Math.round(style.richness * (timber ? 1 : 4)),
            trimRings: style.richness > 0.46,
            seed: seed & 65535,
            wood: p.wood,
            stone: p.stone,
          };
        },
      }),
      siteNativeGround(bollard.native, {
        name: "Bollard",
        label: "Street bollard",
        services: [prefix + "Barrier"],
        parcel: { widthM: 1, depthM: 1, affinity: { period: 0.72, richness: 0.5 } },
        // The gallery defaults intentionally produce a three-post chain; a single
        // 1 m grade reservation can only accept one. Preserve the old authored
        // sequence under its exact 1.0 reader, never reinterpret it on reopen.
        settings: compactBollard ? (style, seed) => ({ ...finish(style, seed), posts: 1 }) : finish,
      }),
      siteNativeGround(light.native, {
        name: "StreetLight",
        label: "Street lighting fixture",
        services: ["site:Light"],
        parcel: { widthM: 3, depthM: 3, affinity: { period: 0.64, richness: 0.46 } },
        settings(style, seed) {
          const p = sitePalette(style, seed),
            old = 1 - style.period;
          return {
            ...finish(style, seed),
            shaft: old > 0.74 ? "wood" : "metal",
            wood: p.wood,
            arms: 1 + Math.round(style.richness),
            central: old > 0.28,
            flutes: Math.round(6 * old * style.richness),
            bars: Math.round(6 * old),
            pendant: old > 0.62,
            round: style.richness > 0.53,
            light: old > 0.56 ? 0xffd896 : 0xd7eafa,
          };
        },
      }),
      siteNativeGround(planter.native, {
        name: "Planter",
        label: "Street planter",
        services: [prefix + "PlantingBed"],
        parcel: { widthM: 2.3, depthM: 1.3 },
        settings(style, seed) {
          const p = sitePalette(style, seed);
          return {
            ...finish(style, seed),
            wall: style.period < 0.26 ? "wood" : style.period > 0.68 ? "metal" : "stone",
            stone: p.stone,
            wood: p.wood,
            bloom: p.accent,
            clumps: 7 + Math.round(style.richness * 9),
            ribs: Math.round(style.richness * 24),
            seed: seed & 65535,
          };
        },
      }),
      siteNativeGround(seats.native, {
        name: "WaitingSeats",
        label: "Linked outdoor seats",
        services: [prefix + "WaitingPlace", "site:Rest"],
        useApproach: true,
        parcel: { widthM: 3, depthM: 1.25, affinity: { period: 0.77, richness: 0.61 } },
        settings(style, seed) {
          const p = sitePalette(style, seed);
          return {
            ...finish(style, seed),
            shell: style.period < 0.36 ? "wood" : style.period > 0.78 ? "metal" : "paint",
            paint: p.accent,
            wood: p.wood,
            slats: 2 + Math.round(style.richness * 4),
            armEnds: style.richness > 0.38,
          };
        },
      }),
      siteNativeGround(stop.native, {
        name: "StopShelter",
        label: "Open pavement shelter",
        services: [prefix + "WaitingCover"],
        useApproach: true,
        parcel: { widthM: 5, depthM: 3 },
        settings(style, seed) {
          const p = sitePalette(style, seed),
            glazed = style.period > 0.54;
          return {
            ...finish(style, seed),
            frame: style.period < 0.33 ? "wood" : "metal",
            roof:
              glazed && style.richness > 0.68 ? "glass" : style.period < 0.33 ? "wood" : "metal",
            glazing: glazed ? "glass" : "wood",
            wood: p.wood,
            glass: p.glass,
            canopyLights: Math.round(3 * style.period),
          };
        },
      }),
      siteNativeGround(direction.native, {
        name: "DirectionPost",
        label: "Direction sign",
        services: [prefix + "Signpost"],
        parcel: { widthM: 3, depthM: 3 },
        settings(style, seed) {
          const p = sitePalette(style, seed);
          return {
            ...finish(style, seed),
            post: style.period < 0.41 ? "wood" : "metal",
            board: style.period < 0.32 ? "wood" : "paint",
            wood: p.wood,
            paint: p.roof,
            digits: style.period >= 0.4,
          };
        },
      }),
      siteNativeGround(rack.native, {
        name: "CycleRack",
        label: "Cycle parking hoops",
        services: [prefix + "CycleStand"],
        useApproach: true,
        parcel: { widthM: 3.3, depthM: 2 },
        settings: finish,
      }),
      siteNativeGround(bin.native, {
        name: "LitterBin",
        label: "Litter bin",
        services: [prefix + "RefuseBin"],
        useApproach: true,
        parcel: { widthM: 1.5, depthM: 1.1 },
        settings(style, seed) {
          const p = sitePalette(style, seed);
          return {
            ...finish(style, seed),
            wallStock: style.period < 0.39 ? "wood" : "metal",
            wood: p.wood,
            units: 1 + Math.round(style.richness / 1.5),
          };
        },
      }),
    ],
  );
}

/** Exact former street recipes, restricted to historical catalog readback. */
export const linkedStreetFixtures10 = edition("1.0.0", false);
/** Ordinary Standard writes now advertise a physically compact bollard. */
export default edition("1.1.0", true);
