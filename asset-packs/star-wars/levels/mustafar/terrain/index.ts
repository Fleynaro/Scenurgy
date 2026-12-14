import {
  GallerySurfaceMapBudget,
  checkedGalleryValues,
  type GalleryBuilder,
  type GalleryTextureQuality,
  type GalleryValues,
  type AssetConstruction,
} from "@scenurgy/asset-sdk";
import { passageAttachment } from "@scenurgy/levels-pack";
import { fixed, type LevelOccurrence } from "../../shared/assembly";
import {
  bankSocket,
  defaults,
  fields,
  resolveTerrain,
  type Lod,
  type TerrainParams,
} from "./profile";
import { terrainStage } from "./material";
import { key, local, terrainContacts, terrainMeshes } from "./mesh";
export { bankSocket, resolveTerrain, type TerrainParams } from "./profile";
export { terrainStage } from "./material";
export { terrainSymbols } from "./mesh";

/** The explicit "wet" survey is **not** a floor. It belongs to consumers
 * testing environmental overlap, never to a walk/ground query. */
export interface TerrainOccurrence extends LevelOccurrence {
  /** World-local triangle soup, xyz triples, no support or collision. */
  readonly hazard: Float32Array;
  /** Named gallery diagnostics; bytes exclude the host's collision soups. */
  readonly facts: Readonly<Record<string, number>>;
}

/** @param lod - Mesh sampling only; deterministic metre-space contact and
 * sockets do not depend on the selected visual level.
 * @param edits - Independent controls; caller keeps the facility datum.
 * @param quality - Existing gallery quality tier, not a second map selector.
 * @returns A normal LevelAssembly child plus the lava-only query surface. */
export async function buildTerrain(
  lod: Lod,
  edits: Partial<TerrainParams> = {},
  quality: GalleryTextureQuality = "standard",
): Promise<TerrainOccurrence> {
  const p = resolveTerrain({ ...edits, lod });
  const { contact, hazard } = terrainContacts(p);
  const { parts, slots, meshes } = terrainMeshes(p, lod, quality);
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", contact)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
  const passage = passageAttachment("gorge", "gorge.bank", bankSocket);
  // A conservative landing rating for multiple walkers, in newtons.
  // Use the very same point as the passage; the support is the rock,
  // not a separate invisible plane extending out over the river.
  const support = {
    ...passage,
    id: local("gorge.ground"),
    part: local("gorge.bank.landing"),
    contract: key("fixed"),
    mode: "supports" as const,
    pose: { ...fixed, position: bankSocket.at },
    loadNewtons: 4000,
  };
  // Count UV and unique map backings as well as position, normal and index
  // bytes. The two current orientations deliberately share the same pixels.
  const maps = new GallerySurfaceMapBudget();
  let bytes = 0,
    triangles = 0;
  for (const m of meshes) {
    bytes +=
      m.positions.byteLength +
      (m.normals?.byteLength ?? 0) +
      m.indices.byteLength +
      maps.bytes(m.surfaceMap, m.positions.length / 3);
    triangles += m.indices.length / 3;
  }
  const maxBytes = 6 * 1024 * 1024,
    maxTriangles = 16000;
  if (bytes > maxBytes || triangles > maxTriangles || meshes.length > 5)
    throw RangeError("Gorge resource budget exceeded");
  const construction: AssetConstruction = {
    schemaVersion: 1,
    accuracy: "conservative",
    // 60 m maximum unscaled headwall ×1.6; −24 m river −38 m drop ± ripples.
    // Keep one conservative reservation across contact, hazard and all LODs.
    bounds: { min: [-90, -63, -120], max: [90, 97, 120] },
    parts,
    slots,
    attachments: [passage],
    supports: [support],
    body: { kind: "static" },
    fracture: { kind: "none", reason: key("fixed") },
    colliders: [
      {
        id: local("gorge.contact"),
        part: local("gorge"),
        pose: fixed,
        response: "solid",
        shape: { kind: "mesh", digest },
      },
      ...slots
        .filter((s) => s.substance === key("lava"))
        .map((s) => ({
          id: local(s.part + ".hazard"),
          part: s.part,
          response: "none" as const,
          reason: key("molten"),
        })),
    ],
    // Unsmoothed cliffs may vary by several metres at coarse sampling;
    // the dry route and its thresholds are exact even at the far level.
    lods: [0, 15, 32].map((deviation, level) => ({
      level,
      deviation,
      maxTriangles,
      maxBytes,
      ports: [passage.id, support.id],
      exactParts: parts.slice(1).map((part) => part.id),
    })),
  };
  return {
    construction,
    meshes,
    contact,
    hazard,
    facts: {
      LOD: lod,
      "Terrain draws": meshes.length,
      "Terrain triangles": triangles,
      "Terrain bytes": bytes,
      "Basalt contacts": contact.length / 9,
      "Lava faces (non-solid)": hazard.length / 9,
      "Deck drop (m)": p.lavaDrop,
    },
  };
}

/** Only the native meshes and presentation data cross the gallery boundary;
 * the map compiler keeps its own physics and classification streams.
 * @param values - Complete editor request. @param tier - One standard tier.
 * @returns Five draws, presentation metadata and measured resource facts. */
async function inspect(values: GalleryValues, tier: GalleryTextureQuality) {
  const p = checkedGalleryValues({ fields }, values) as TerrainParams;
  const { meshes, facts } = await buildTerrain(p.lod as Lod, p, tier);
  return { meshes, facts, stage: terrainStage(p) };
}
/** Standalone gallery entry; building it never instantiates the facility. */
export const terrainCards: readonly GalleryBuilder[] = [
  {
    id: "mustafar-lava-river",
    category: "Terrain",
    name: "Mustafar · Lava river",
    tags: ["Star Wars", "Mustafar", "Volcanic gorge", "Lava", "Terrain"],
    description: "Basalt shoulder, tributaries and divided lava falls below the extraction works.",
    fields,
    heavy: true,
    previewImage: new URL("./channel.jpg", import.meta.url).href,
    presets: [
      {
        name: "Mining complex",
        description: "Dry west-bank threshold and an incandescent river.",
        values: defaults,
      },
      {
        name: "High flow",
        description: "Broader current, lower escarpments and a short descent.",
        values: resolveTerrain({
          width: 44,
          lavaDrop: 7,
          relief: 0.75,
          crust: 0.15,
          falls: 17,
          rockSeed: 826,
        }),
      },
      {
        name: "Cooling rafts",
        description: "Deep channel, heavily crusted flow and high, broken peaks.",
        values: resolveTerrain({
          lavaDrop: 16,
          relief: 1.3,
          flowHeat: 0.51,
          crust: 0.62,
          erosion: 0.95,
          rockSeed: 1676,
        }),
      },
    ],
    build: (values) => inspect(values, "standard"),
    buildInspection: inspect,
  },
];
