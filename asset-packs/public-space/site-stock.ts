import { siteAssetPack, siteNativeGround, sitePalette } from "@scenurgy/settlement-pack";
import type { SiteStyle } from "@scenurgy/settlement-pack";
import hoop from "./basketball-hoop";
import frame from "./climbing-frame";
import fountain from "./fountain";
import memorial from "./memorial";
import pergola from "./pergola";
import goal from "./sports-goal";
import clock from "./street-clock";
import swing from "./swing";

const prefix = "civic-fixtures:";
/** @param style - Local continuous context. @param seed - Stable owner subseed.
 * @returns Native finish controls; geometry dimensions remain independently replaceable. */
function finish(style: SiteStyle, seed: number) {
  const p = sitePalette(style, seed);
  return {
    metal: p.metal,
    trim: p.accent,
    wear: Math.round(61 - style.richness * 46) / 100,
    polish: Math.round(18 + style.richness * 66) / 100,
  };
}

/** @param style - Continuously authored local scalar fields, not a court preset.
 * @param seed - Stable finish variation within this owner only.
 * @returns Native frame, paint and net controls with the same reserved footing. */
function goalFinish(style: SiteStyle, seed: number) {
  const p = sitePalette(style, seed);
  return {
    ...finish(style, seed),
    frame: style.period < 0.5 ? "timber" : "metal",
    timber: p.wood,
    paint: p.accent,
    cord: p.cloth,
    round: style.period > 0.43,
    markings: 1 + Math.round(style.richness * 7),
    columns: 17 + Math.round(style.richness * 16),
  };
}

/** @param style - Independently inherited local period, richness and hue.
 * @param seed - Stable owner subseed. @returns Native board, mast and padding
 * values. The rim and its ground datum keep their existing metric positions. */
function hoopFinish(style: SiteStyle, seed: number) {
  const p = sitePalette(style, seed);
  return {
    ...finish(style, seed),
    glazing: style.period < 0.42 ? "timber" : style.richness > 0.61 ? "glass" : "metal",
    timber: p.wood,
    glass: p.glass,
    paint: p.accent,
    pad: p.accent,
    padding: Math.round((0.25 + 0.94 * style.period) * 100) / 100,
    target: style.richness > 0.32,
    cords: 6 + Math.round(8 * style.richness),
  };
}

/** Planar static civic fixtures. No fountain supplies clean water, and playground
 * components do not claim simulated play, timekeeping, plumbing or power. */
function edition(version: "1.0.0" | "1.1.0" | "1.2.0") {
  const pedestrianLanding = version === "1.1.0",
    ballTargets = version === "1.2.0";
  const recreation = prefix + "RecreationFixture";
  const targets = ballTargets ? [recreation, prefix + "BallTarget"] : [recreation];
  return siteAssetPack(
    "civic-fixtures",
    version,
    {
      WaterDisplay: "Decorative water feature",
      Monument: "Outdoor landmark fixture",
      RecreationFixture: "Static recreation fixture",
      ShadeStructure: "Open shade structure",
      PublicClock: "Static public clock",
      ...(ballTargets && { BallTarget: "Static ball target fixture" }),
    },
    [
      siteNativeGround(fountain.native, {
        name: "Fountain",
        label: "Civic fountain",
        services: [prefix + "WaterDisplay"],
        parcel: { widthM: 4.3, depthM: 4.3 },
        settings(style, seed) {
          return {
            ...finish(style, seed),
            stone: sitePalette(style, seed).stone,
            rings: Math.round(style.richness * 20),
            tiers: Math.round(style.richness * 3),
            luminous: style.period > 0.77,
          };
        },
      }),
      siteNativeGround(memorial.native, {
        name: "Memorial",
        label: "Independent memorial",
        services: [prefix + "Monument"],
        parcel: { widthM: 3, depthM: 3 },
        settings(style, seed) {
          return {
            ...finish(style, seed),
            stone: sitePalette(style, seed).stone,
            steps: 2 + Math.round(style.richness * 3),
            flutes: Math.round(style.richness * (1 - style.period) * 19),
            illuminated: style.period > 0.76,
          };
        },
      }),
      siteNativeGround(pergola.native, {
        name: "Pergola",
        label: "Garden pergola",
        services: [prefix + "ShadeStructure"],
        parcel: { widthM: 5, depthM: 6 },
        useApproach: true,
        ...(pedestrianLanding && { walkApproach: { widthM: 1.18, headroomM: 2.05, runM: 0.8 } }),
        settings(style, seed) {
          return {
            ...finish(style, seed),
            timber: sitePalette(style, seed).wood,
            supports: style.period < 0.45 ? "timber" : "metal",
            laths: 12 + Math.round(8 * style.richness),
            trimEnds: style.richness > 0.53,
          };
        },
      }),
      siteNativeGround(clock.native, {
        name: "Clock",
        label: "Freestanding plaza clock",
        services: [prefix + "PublicClock"],
        parcel: { widthM: 2, depthM: 2 },
        settings(style, seed) {
          return {
            ...finish(style, seed),
            bands: Math.round(style.richness * 6),
            turned: style.period < 0.51,
            glow: style.period > 0.72,
          };
        },
      }),
      siteNativeGround(swing.native, {
        name: "Swing",
        label: "Anchored swing frame",
        services: [prefix + "RecreationFixture"],
        parcel: { widthM: 5, depthM: 3.5, affinity: { period: 0.27, richness: 0.5 } },
        settings(style, seed) {
          return {
            ...finish(style, seed),
            timber: sitePalette(style, seed).wood,
            frame: style.period < 0.4 ? "timber" : "metal",
            planks: 2 + Math.round(style.richness * 4),
          };
        },
      }),
      siteNativeGround(frame.native, {
        name: "ClimbingFrame",
        label: "Plaza climbing frame",
        services: [prefix + "RecreationFixture"],
        parcel: { widthM: 4.4, depthM: 4.4, affinity: { period: 0.77, richness: 0.68 } },
        settings: finish,
      }),
      siteNativeGround(goal.native, {
        name: "SportsGoal",
        label: "Anchored field goal",
        services: targets,
        parcel: { widthM: 6, depthM: 4, affinity: { period: 0.59, richness: 0.28 } },
        settings: ballTargets ? goalFinish : finish,
      }),
      siteNativeGround(hoop.native, {
        name: "BasketballHoop",
        label: "Basketball post and board",
        services: targets,
        parcel: { widthM: 2.5, depthM: 4.9, affinity: { period: 0.55, richness: 0.55 } },
        settings: ballTargets ? hoopFinish : finish,
      }),
    ],
  );
}

/** Explicit initial-only installation. Standard retains its older reader. */
export const walkedPublicSpace = edition("1.1.0");
/** Static target supply independent of the dry landing and live-play policies. */
export const targetedPublicSpace = edition("1.2.0");
export default edition("1.0.0");
