import type { GalleryBuilder, GalleryGeometryQuality as Quality } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { card, type Level } from "../../../shared/deck-vehicle/controls";
import { fabricate } from "../../../shared/deck-vehicle/fabricate";
import { transport } from "./identity";
import { decodeMtt, mttControls, drawingFields, sternFields, type MttControls } from "./parameters";
import { galleryArticulation } from "@scenurgy/asset-sdk/gallery-provider";
export { mttSymbols } from "./identity";
export { decodeMtt, mttDefaults, type MttControls } from "./parameters";

/** Survey provenance for offline validation and tools. No source buffers
 * are exported through the provider and no bytes load during discovery.
 * @returns Measured strip counts and an independently recomputed digest. */
export async function inspectMttSurvey() {
  const { packed, stockDigest, directory, vertexCount, edge, throat } = await import("./stock");
  const bytes = Uint8Array.from(atob(packed), (c) => c.charCodeAt(0));
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), (c) =>
    c.toString(16).padStart(2, "0"),
  ).join("");
  return {
    stockDigest,
    digest,
    vertexCount,
    triangles: directory.reduce((n, row) => n + row[4], 0),
    hatchCorners: new Set(edge).size,
    apertureCorners: new Set(throat).size,
    bytes: bytes.length,
  };
}

/** Measured exterior and loading cassette. Its dimensions refer to the vehicle, not to
 * an in-game miniature or the support platform. Y=0 is always the deck. */
export class MttBuilder {
  /** @param id - Stable ownership prefix. @param at - Support datum, metres.
   * @param yaw - Radians around +Y. @param lod - Render detail level.
   * @param patch - Independent controls, no hidden livery mode.
   * @param quality - Inspection budget independent of distance and textures. */
  async build(
    id: string,
    at: Vec3,
    yaw = 0,
    lod: Level = 0,
    patch: Partial<MttControls> = {},
    quality: Quality = "standard",
  ) {
    const p = decodeMtt({ ...patch, lod });
    const dims = {
      size: [p.beam, (8.3 + p.crestHeight + p.standHeight) * p.riseRatio, p.length],
      nominal: [14.4, 10.54, 35.94],
      stretch: [p.beam / 14.4, p.riseRatio, p.length / 35.94],
    } as const;
    // The survey bytes are on the cold construction path only. Discovery
    // of all builders must not decode every mesh in the pack.
    const { body, survey } = await import("./body");
    const ref = survey(p);
    const result = await fabricate(id, at, yaw, p, transport, dims, (m) => {
      body(m, ref, quality);
    });
    // The exposed aluminium rim and matching post caps share one existing
    // alloy batch. Tint that stock independently of the warm seams without
    // changing the slot mapping, adding a draw or recolouring other vehicles.
    const polished = transport.key("finish.gloss");
    const inlay = transport.key("finish.dark");
    const plates = new Set<string>(
      ["shell", "faded", "detail", "trim", "inset"].map((t) => transport.key("finish." + t)),
    );
    const channel = (i: number) => ((p.rimTint >>> i) & 255) / 255;
    const color: Vec3 = [channel(16), channel(8), channel(0)];
    return {
      ...result,
      meshes: result.meshes.map((m) => {
        // The source carries painted plating. A restrained enamel grain
        // reads differently from the exposed rolled steel on the lip.
        // Keep wear independent, at a tighter scale than the bare alloy.
        if (plates.has(m.material))
          return {
            ...m,
            stock: "enamel" as const,
            stockStrength: 0.23 + 0.11 * p.wear,
            metallic: 0.48 - 0.11 * p.wear,
            roughness: 0.51 + 0.19 * p.wear - 0.29 * p.gloss,
            clearFinish: 0.18 + 0.32 * p.gloss,
            weathering: 0.47 * p.wear,
            weatheringScale: 5.1 / p.scale,
          };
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

/** The deck placement stays static. Only the standalone Models card has
 * an opening bay. Uniform scale and drawing ratios affect all pivots *once*.
 * @param lod - Draw distance. @param patch - Independent recipe.
 * @param quality - Geometry detail. @returns Moving skin with fixed cradle. */
async function inspect(lod: Level, patch: Partial<MttControls>, quality: Quality = "standard") {
  const p = decodeMtt({ ...patch, lod });
  const model = await placeMtt("mtt", [0, 0, 0], 0, lod, p, quality);
  const z = (p.length / 35.94) * p.scale,
    extension = z * p.rackTravel;
  const joint = galleryArticulation([
    {
      id: "cargo-bay",
      label: "Open loading bay",
      initial: 0,
      durationTicks: 150,
      endpointLabels: ["Closed", "Extended"],
      motions: [
        {
          root: "mtt.nose.lid",
          kind: "hinge",
          axis: [1, 0, 0],
          pivot: [0, (6.68 + p.standHeight) * p.riseRatio * p.scale, 11.16 * z],
          radians: -1.24,
          phase: [0, 0.54],
        },
        {
          root: "mtt.nose.glide",
          kind: "translate",
          delta: [0, 0, extension * 0.5],
          phase: [0.54, 1],
        },
        { root: "mtt.nose.rack", kind: "translate", delta: [0, 0, extension], phase: [0.54, 1] },
      ],
    },
  ]);
  joint.capture(model.construction);
  return joint.publish(model);
}

const current = card<MttControls>(
  {
    id: "mtt",
    name: "MTT · Multi Troop Transport",
    description:
      "Surveyed transport with articulated bow, telescopic loading cassette and flared side skirts.",
    tags: ["Star Wars", "MTT", "Invisible Hand", "Trade Federation", "Separatist", "Transport"],
  },
  mttControls,
  [
    [
      "Trade Federation",
      "Measured archive proportions, warm bronze plates and exposed steel.",
      {
        beam: 15.17,
        riseRatio: 1.293,
        shellTint: 0x87664e,
        trimTint: 0x483d36,
        strutTint: 0x93816f,
        rimTint: 0x817f78,
        jointTint: 0x292423,
        wear: 0.67,
        gloss: 0.39,
        glow: 0.85,
      },
    ],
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
        shellTint: 0x88674f,
        strutTint: 0x938f85,
        jointTint: 0x34343a,
        trimTint: 0x524337,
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
  inspect,
);

/** Gallery imports fill only new fields. A saved old setting of
 * crestAft keeps its original terminal Z; the new aft overhang is zero. */
export const mttGallery: GalleryBuilder = {
  ...current,
  geometryQuality: true,
  buildGeometry(values, { geometryQuality }) {
    const p = decodeMtt(values as Partial<MttControls>);
    return inspect(p.lod as Level, p, geometryQuality);
  },
  previousSettings: [
    {
      fields: current.fields.filter(
        (f) => !Object.hasOwn(sternFields, f.key) && !Object.hasOwn(drawingFields, f.key),
      ),
      additions: {
        ...Object.fromEntries(Object.entries(sternFields).map(([k, v]) => [k, v[3]])),
        ...Object.fromEntries(Object.entries(drawingFields).map(([k, v]) => [k, v[3]])),
        crestTail: 0,
      },
    },
    {
      fields: current.fields.filter((f) => !Object.hasOwn(drawingFields, f.key)),
      additions: Object.fromEntries(Object.entries(drawingFields).map(([k, v]) => [k, v[3]])),
    },
  ],
};
