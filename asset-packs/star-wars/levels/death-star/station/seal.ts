import {
  GallerySurfaceMapBudget,
  assetRecipeLimits,
  validateBuiltAsset,
  type AssetConstruction,
  type AttachmentPort,
  type GalleryMesh,
  type GeometryBatch,
} from "@scenurgy/asset-sdk";
import { canonicalHash, type LocalId } from "@scenurgy/contracts";
import { passageAttachment, type Socket } from "@scenurgy/levels-pack";
import { fixed } from "../../shared/assembly";
import { local, key } from "./identity";
import type { StationWriter } from "./writer";

/** Caps per uncut component. The enclosing layout also applies its aggregate
 * limits: generating many small rooms cannot bypass its resource budget. */
export const stationBudget = {
  maxBytes: 16 * 1024 * 1024,
  maxTriangles: 125000,
  maxRecords: 24576,
  maxDraws: 32,
};

/** @param w - Completed single-use writer. @param complete - All structural
 * and decorative faces. @param sockets - Walking ports only. @param extraAttachments -
 * Non-pedestrian interfaces, never passed through the Levels adapter.
 * @param survey - Optional display subset. @returns A signed local collision
 * surface and its actual optical geometry, including all occluded ranges. */
export async function sealStation(
  w: StationWriter,
  complete: readonly GalleryMesh[],
  sockets: readonly Socket[],
  extraAttachments: readonly AttachmentPort[] = [],
  survey: readonly GalleryMesh[] = complete,
) {
  const ports = [
    ...sockets.map((s) => passageAttachment("station", "station." + s.via, s)),
    ...extraAttachments,
  ];
  if (new Set(ports.map((p) => p.id)).size !== ports.length)
    throw RangeError("Repeated station port");
  const contact = new Float32Array(w.contact);
  if (!contact.length || contact.length % 9 || !complete.length)
    throw RangeError("Station shell missing contact or paint");
  const min: [number, number, number] = [Infinity, Infinity, Infinity],
    max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  const atlas = new GallerySurfaceMapBudget(),
    pixels = new Set<ArrayBufferLike>(),
    owners = new Set<LocalId>();
  let triangles = 0,
    bytes = 0;
  for (const m of complete) {
    if (!m.normals || !m.surfaces || !m.indices.length)
      throw RangeError("Station draw missing normals or optical labels");
    for (const s of m.surfaces) owners.add(local(s.part));
    triangles += m.indices.length / 3;
    bytes +=
      m.positions.byteLength +
      m.normals.byteLength +
      m.indices.byteLength +
      (m.colors?.byteLength ?? 0) +
      atlas.bytes(m.surfaceMap, m.positions.length / 3);
    if (m.surfaceMap) pixels.add(m.surfaceMap.rgba.buffer);
  }
  for (const p of [contact, ...complete.map((m) => m.positions)]) {
    for (let i = 0; i < p.length; i += 3)
      for (const a of [0, 1, 2] as const) {
        const v = p[i + a] ?? NaN;
        if (!Number.isFinite(v)) throw RangeError("Non-finite station geometry");
        min[a] = Math.min(min[a], v);
        max[a] = Math.max(max[a], v);
      }
  }
  if (
    bytes > stationBudget.maxBytes ||
    triangles > stationBudget.maxTriangles ||
    complete.length > stationBudget.maxDraws ||
    ports.length + w.parts.length + w.slots.length > stationBudget.maxRecords
  )
    throw RangeError("Station component budget exceeded");
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", contact)), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
  const construction: AssetConstruction = {
    schemaVersion: 1,
    accuracy: "conservative",
    bounds: { min, max },
    body: { kind: "static" },
    parts: w.parts,
    slots: w.slots,
    attachments: ports,
    supports: [],
    fracture: { kind: "none", reason: key("rigid") },
    colliders: [
      {
        id: local("station.contact"),
        part: local("station"),
        pose: fixed,
        response: "solid",
        shape: { kind: "mesh", digest },
      },
    ],
    lods: [0, 0.16, 0.48].map((deviation, level) => ({
      level,
      deviation,
      maxTriangles: stationBudget.maxTriangles,
      maxBytes: stationBudget.maxBytes,
      ports: ports.map((p) => p.id),
      exactParts: level === w.lod ? [...owners] : [],
    })),
  };
  return {
    complete,
    meshes: survey,
    contact,
    construction,
    ports,
    triangles,
    bytes,
    facts: {
      LOD: w.lod,
      "Intact triangles": triangles,
      "Intact draws": complete.length,
      "Mesh bytes": bytes,
      "Shared images": pixels.size,
      "Contact faces": contact.length / 9,
      "Levels openings": sockets.length,
    },
  };
}
/** Validate the uncut buffers with the same SDK independent geometry checks
 * used by actual providers. This explicit audit does not run per slider edit. */
export async function verifyStation(r: Awaited<ReturnType<typeof sealStation>>) {
  const geometry = r.complete.map((m, i): GeometryBatch => {
    if (!m.normals || !m.surfaces) throw RangeError("Incomplete station surfaces");
    return {
      id: local("batch." + String(i)),
      positions: m.positions,
      normals: m.normals,
      indices: m.indices,
      surfaces: m.surfaces,
      mapping: m.surfaceMap
        ? { kind: "uv0", uv: m.surfaceMap.uv }
        : { kind: "triplanar", metresPerUnit: 1 },
    };
  });
  const catalog = await canonicalHash(["star-wars:station/v1"]);
  const data = {
    provider: key("resident"),
    outputType: key("part.shell"),
    catalog,
    dependencyFingerprint: catalog,
    packageDigest: catalog,
    recipeVersion: 1,
    construction: r.construction,
  };
  const n = stationBudget.maxRecords;
  const digest = await canonicalHash(["scenurgy.recipe.v1", data], {
    ...assetRecipeLimits,
    maxBytes: n * 416,
    maxArrayItems: n,
    maxNodes: n * 24,
  });
  return validateBuiltAsset(
    { ...data, digest },
    { schemaVersion: 1, recipe: digest, level: r.facts.LOD, geometry },
    stationBudget,
  );
}
