import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { card, type Level } from "../../../shared/deck-vehicle/controls";
import { fabricate } from "../../../shared/deck-vehicle/fabricate";
import { transport } from "./identity";
import { decodeMtt, mttControls, sternFields, type MttControls } from "./parameters";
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
  async build(id: string, at: Vec3, yaw = 0, lod: Level = 0, patch: Partial<MttControls> = {}) {
    const p = decodeMtt({ ...patch, lod });
    const dims = {
      size: [p.beam, 8.3 + p.crestHeight + p.standHeight, p.length],
      nominal: [14.4, 10.54, 35.94],
      stretch: [p.beam / 14.4, 1, p.length / 35.94],
    } as const;
    const result = await fabricate(id, at, yaw, p, transport, dims, (m) => {
      body(m);
      skirts(m);
      prow(m);
      cheeks(m);
    });
    // The exposed aluminium rim and matching post caps share one existing
    // alloy batch. Tint that stock independently of the warm seams without
    // changing the slot mapping, adding a draw or recolouring other vehicles.
    const polished = transport.key("finish.gloss");
    const inlay = transport.key("finish.dark");
    const channel = (i: number) => ((p.rimTint >>> i) & 255) / 255;
    const color: Vec3 = [channel(16), channel(8), channel(0)];
    return {
      ...result,
      meshes: result.meshes.map((m) => {
        // Exposed rim catches finer scuffs; recessed cells are more
        // matte. Both are ordinary per-finish PBR controls. The rest
        // of the stock, especially the front hatch, is untouched.
        if (m.material === polished)
          return {
            ...m,
            color,
            metallic: 0.65,
            roughness: 0.55 + 0.17 * p.wear - 0.34 * p.gloss,
            weathering: Math.min(1, 1.45 * p.wear),
            weatheringScale: 2.9 / p.scale,
          };
        if (m.material === inlay)
          return { ...m, roughness: 0.62 + 0.22 * p.wear - 0.21 * p.gloss, metallic: 0.13 };
        return m;
      }),
    };
  }
}
const transportBuilder = new MttBuilder();
export const placeMtt = transportBuilder.build.bind(transportBuilder);
export const buildMtt = (lod: Level = 0, patch: Partial<MttControls> = {}) =>
  placeMtt("mtt", [0, 0, 0], 0, lod, patch);

const current = card<MttControls>(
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
      {
        shellTint: 0x4b6578,
        trimTint: 0x9aafb7,
        beam: 15.8,
        lidRound: 0.84,
        glow: 0.55,
        grateWidth: 4.78,
        grateBars: 12,
        spineVents: 6,
      },
    ],
    [
      "Dusty landing bay",
      "Shorter hull, worn copper finish, four lateral grille plates.",
      {
        length: 28,
        beam: 12.51,
        grilleCount: 4,
        spineVents: 2,
        sternRake: 0.15,
        rimTint: 0x837262,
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
        grateInset: 0.46,
        spineRise: 0.74,
        grateWidth: 3.54,
        sideRows: 5,
        sideColumns: 4,
        seamWidth: 1.58,
      },
    ],
  ],
  buildMtt,
);

/** Gallery imports fill only new fields. A saved old setting of
 * crestAft keeps its original terminal Z; the new aft overhang is zero. */
export const mttGallery: GalleryBuilder = {
  ...current,
  previousSettings: [
    {
      fields: current.fields.filter((f) => !Object.hasOwn(sternFields, f.key)),
      additions: {
        ...Object.fromEntries(Object.entries(sternFields).map(([k, v]) => [k, v[3]])),
        crestTail: 0,
      },
    },
  ],
};
