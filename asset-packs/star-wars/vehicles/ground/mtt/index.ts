import type { Vec3 } from "@scenurgy/contracts";
import { card, type Level } from "../../../shared/deck-vehicle/controls";
import { fabricate } from "../../../shared/deck-vehicle/fabricate";
import { transport } from "./identity";
import { decodeMtt, mttControls, type MttControls } from "./parameters";
import { body, skirts } from "./body";
import { prow, cheeks } from "./front";
export { mttSymbols } from "./identity";
export { decodeMtt, mttDefaults, type MttControls } from "./parameters";

/** Static exterior builder. Its dimensions refer to the vehicle, not to
 * an in-game miniature or the support platform. Y=0 is always the deck. */
export class MttBuilder {
  /** @param id - Stable ownership prefix. @param at - Support datum, metres.
   * @param yaw - Radians around +Y. @param lod - Render detail level.
   * @param patch - Independent controls, no hidden livery mode. */
  build(id: string, at: Vec3, yaw = 0, lod: Level = 0, patch: Partial<MttControls> = {}) {
    const p = decodeMtt({ ...patch, lod });
    const dims = {
      size: [p.beam, 8.3 + p.crestHeight + p.standHeight, p.length],
      nominal: [14.4, 10.54, 35.94],
      stretch: [p.beam / 14.4, 1, p.length / 35.94],
    } as const;
    return fabricate(id, at, yaw, p, transport, dims, (m) => {
      body(m);
      skirts(m);
      prow(m);
      cheeks(m);
    });
  }
}
const transportBuilder = new MttBuilder();
export const placeMtt = transportBuilder.build.bind(transportBuilder);
export const buildMtt = (lod: Level = 0, patch: Partial<MttControls> = {}) =>
  placeMtt("mtt", [0, 0, 0], 0, lod, patch);

export const mttGallery = card<MttControls>(
  {
    id: "mtt",
    name: "MTT · Multi Troop Transport",
    description:
      "Static transport with a recessed, inclined prow, rolled brow, flared skirts and segmented service panels.",
    tags: ["Star Wars", "MTT", "Invisible Hand", "Trade Federation", "Separatist", "Transport"],
  },
  mttControls,
  [
    ["Trade Federation", "Brown plated shell, angled front and broad rear skirts.", {}],
    [
      "Separatist blue",
      "Bright belt on a cool slate shell, broad shoulders.",
      { shellTint: 0x4b6578, trimTint: 0x9aafb7, beam: 15.8, lidRound: 0.84, glow: 0.55 },
    ],
    [
      "Dusty landing bay",
      "Shorter hull, worn copper finish, four lateral grille plates.",
      {
        length: 28,
        beam: 12.51,
        grilleCount: 4,
        wear: 0.91,
        gloss: 0.11,
        shellTint: 0x86492f,
        lightCount: 1,
      },
    ],
    [
      "Service display",
      "Raised exterior with a wider brow and taller crest.",
      {
        standHeight: 1.2,
        crestHeight: 2.96,
        crestWidth: 6.1,
        skirtRise: 4.82,
        sideRows: 5,
        sideColumns: 4,
        seamWidth: 1.58,
      },
    ],
  ],
  buildMtt,
);
