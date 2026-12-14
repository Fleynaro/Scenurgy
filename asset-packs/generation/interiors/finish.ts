import { baseFinish, type Finish, type Profile } from "@scenurgy/levels-pack";
import type { Context } from "../contracts";
import { blend, palette } from "./providers";

/** @param context - Effective style at this occurrence.
 * @param rock - A genuine excavation, not a material name for a corridor.
 * @returns Physical lining, recesses, services, emission and materials.
 * Floors stay level for actual loose object support. Lamps are emissive
 * elements, not illumination baked into the walls. */
export function finish(context: Context, rock: boolean): Finish {
  const { tech, gothic, royal, luxury, cost } = palette(context);
  const stone = rock ? 1 : gothic * (1 - tech * 0.65);
  const lining = blend(blend(0xd8c9ac, 0x776557, stone), 0x6a808d, tech);
  const deck = blend(blend(0x8a7762, 0x696059, stone), 0x3a4856, tech);
  return {
    ...baseFinish,
    wall: lining,
    deck,
    rib: blend(0x45362f, 0x253a4d, tech),
    metal: rock ? 0.04 : 0.08 + 0.57 * tech,
    roughness: rock ? 0.79 : 0.85 - 0.44 * luxury,
    windows: 0,
    lamps: rock ? 0 : 1 + Math.round(tech),
    light: blend(0xffdc9a, 0xa6efff, tech),
    ribs: rock ? 0 : 0.2 + 0.46 * tech,
    trim: 0.048 + 0.045 * luxury,
    bay: 3.2 - royal * 0.6,
    panels: rock ? 0 : 0.18 + 0.65 * tech,
    pipes: rock ? 0 : Math.floor(2.5 * tech),
    overhead: rock ? 0 : Math.floor(1.75 * tech),
    guidance: rock ? 0 : tech * 0.65,
    stripes: tech * 0.24,
    grille: tech * 0.34,
    glow: 1.23 + 0.64 * royal,
    portalLight: !rock && tech > 0.3 ? 1 : 0,
    edgeTrim: !rock && tech > 0.29 ? 1 : 0,
    deckJoints: 0,
    cofferCount: !rock && royal > 0.71 ? 3 : 0,
    tilePitch: !rock && luxury > 0.43 ? 1.65 : 0,
    contrastingTiles: royal * 0.39,
    rings: rock ? 0 : Math.round(2 * royal),
    plinth: rock ? 0 : 0.08 * luxury,
    accent: blend(0x725137, 0xe7b664, royal),
    wainscot: blend(0x725443, 0x384b64, tech),
    dado: rock ? 0 : 0.14 + 0.14 * luxury,
    chairRail: rock ? 0 : 0.018 * royal,
    courses: rock ? 0 : Math.round(6 * stone),
    archPoint: gothic,
    recessRows: !rock && gothic > 0.58 ? 1 : 0,
    archRise: 0.33 + 0.32 * gothic,
    abandonment: rock ? 0.5 : (1 - cost) * 0.23,
    damage: rock ? 0.13 : 0,
    erosion: rock ? 0.82 : 0,
    rockSoftness: 0.42,
    drips: rock ? 0.37 : 0,
    dripLength: 0.58,
    strata: rock ? 0.68 : 0,
    scree: rock ? 0.2 : 0,
    wetness: rock ? 0.38 : 0,
  };
}
export function profile(context: Context, rock: boolean): Profile {
  const { tech, gothic } = palette(context);
  return rock ? "round" : gothic > 0.45 ? "arch" : tech > 0.4 ? "chamfer" : "square";
}
