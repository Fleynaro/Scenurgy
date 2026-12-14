import {
  assetRecipeLimits,
  validateBuiltAsset,
  type AssetConstruction,
  type GalleryMesh,
  type GeometryBatch,
} from "@scenurgy/asset-sdk";
import { canonicalHash } from "@scenurgy/contracts";
import { key, local } from "./identity";
import type { Shell } from "./stock";
import { origin } from "./stock";

export const quartersBudget = {
  maxBytes: 32 * 1024 * 1024,
  maxTriangles: 315000,
  maxRecords: 65536,
};
/** @param draw - One local draw. @returns The same buffer or no buffer.
 * Take the roof and the starboard strip off only in the presentation copy.
 * This is safe to reuse before applying a larger assembly transform. */
export function quartersSurvey(draw: GalleryMesh): GalleryMesh | undefined {
  return draw.part === "quarters.roof" || draw.part === "quarters.cut" ? undefined : draw;
}
/** @param complete - Full visuals. @param contact - Full physical soup.
 * @returns A policy-independent envelope. A face-free optic proxy could
 * extend beyond a render mesh; its actual contact vertices still count. */
function measure(complete: GalleryMesh[], contact: Float32Array) {
  const min: [number, number, number] = [Infinity, Infinity, Infinity],
    max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const points of [contact, ...complete.map((m) => m.positions)]) {
    for (let i = 0; i < points.length; i += 3)
      for (const a of [0, 1, 2] as const) {
        const v = points[i + a] ?? NaN;
        if (!Number.isFinite(v)) throw RangeError("Non-finite room point");
        min[a] = Math.min(min[a], v - 0.0001);
        max[a] = Math.max(max[a], v + 0.0001);
      }
  }
  return { min, max };
}
/** @param k - Shell slots and support frames. @param draws - Independent
 * nested suppliers. @param solids - Their room-space collision buffers.
 * @returns One immutable physical record plus an optional survey view. */
export async function finish(k: Shell, draws: GalleryMesh[], solids: Float32Array[]) {
  const complete = [...k.finish(), ...draws];
  const contact = new Float32Array(solids.reduce((n, r) => n + r.length, k.contact.length));
  contact.set(k.contact);
  let cursor = k.contact.length;
  for (const d of solids) {
    contact.set(d, cursor);
    cursor += d.length;
  }
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", contact)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
  const ports = [...k.attachments, ...k.supports].map((p) => p.id);
  const buffers = new Set<ArrayBufferLike>();
  const owners = new Set<ReturnType<typeof local>>();
  let triangles = 0;
  for (const m of complete) {
    if (!m.surfaces || !m.normals) throw RangeError("Missing quarters surface owners");
    for (const r of m.surfaces) owners.add(local(r.part));
    for (const v of [
      m.positions,
      m.normals,
      m.indices,
      m.colors,
      m.surfaceMap?.rgba,
      m.surfaceMap?.uv,
    ])
      if (v) buffers.add(v.buffer);
    triangles += m.indices.length / 3;
  }
  const bytes = [...buffers].reduce((n, b) => n + b.byteLength, 0);
  if (
    bytes > quartersBudget.maxBytes ||
    triangles > quartersBudget.maxTriangles ||
    ports.length + k.slots.length + k.parts.length > quartersBudget.maxRecords
  )
    throw RangeError("Observation room budget exceeded");
  const construction: AssetConstruction = {
    schemaVersion: 1,
    accuracy: "conservative",
    parts: k.parts,
    slots: k.slots,
    attachments: k.attachments,
    supports: k.supports,
    body: { kind: "static" },
    fracture: { kind: "none", reason: key("fixed") },
    bounds: measure(complete, contact),
    colliders: [
      {
        id: local("quarters.contact"),
        part: local("quarters"),
        pose: origin,
        response: "solid",
        shape: { kind: "mesh", digest },
      },
    ],
    lods: [0, 0.22, 0.8].map((deviation, level) => ({
      level,
      deviation,
      ports,
      maxBytes: quartersBudget.maxBytes,
      maxTriangles: quartersBudget.maxTriangles,
      exactParts: k.lod === level ? [...owners] : [],
    })),
  };
  const facts = {
    LOD: k.lod,
    "Intact triangles": triangles,
    "Resident bytes": bytes,
    "Contact faces": contact.length / 9,
    "Semantic parts": k.parts.length,
    "Mounts and ports": k.attachments.length,
  };
  return {
    complete,
    meshes: k.c.cutaway ? complete.filter(quartersSurvey) : complete,
    contact,
    construction,
    facts,
  };
}
/** @param r - The actual resident output. Recompute the recipe digest and
 * ask SDK to check every owner, normal, vertex and range. This independent
 * audit is opt-in; a camera update never needs to revalidate the room. */
export async function verifyGeneralsQuarters(r: Awaited<ReturnType<typeof finish>>) {
  const geometry = r.complete.map((m, i): GeometryBatch => {
    if (!m.surfaces || !m.normals) throw RangeError("Missing mapped pressure shell");
    return {
      id: local("batch." + String(i)),
      positions: m.positions,
      normals: m.normals,
      indices: m.indices,
      surfaces: m.surfaces,
      mapping: { kind: "triplanar", metresPerUnit: 1 },
    };
  });
  const catalog = await canonicalHash(["star-wars:quarters.resident/v1"]);
  const data = {
    provider: key("resident"),
    outputType: key("part.room"),
    catalog,
    dependencyFingerprint: catalog,
    packageDigest: catalog,
    recipeVersion: 1,
    construction: r.construction,
  };
  const n = quartersBudget.maxRecords;
  const digest = await canonicalHash(["scenurgy.recipe.v1", data], {
    ...assetRecipeLimits,
    maxBytes: n * 416,
    maxArrayItems: n,
    maxNodes: n * 24,
  });
  return validateBuiltAsset(
    { ...data, digest },
    { schemaVersion: 1, recipe: digest, level: r.facts.LOD, geometry },
    quartersBudget,
  );
}
