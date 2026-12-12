import {
  assetRecipeLimits,
  validateBuiltAsset,
  type AssetConstruction,
  type GalleryMesh,
  type GeometryBatch,
} from "@scenurgy/asset-sdk";
import { canonicalHash } from "@scenurgy/contracts";
import { key, roomId } from "../identity";
import { origin, type PalaceKit } from "./stock";

/** No World mutations. The provider retains the full contact data even when
 * the user requests an inspection cut through the selected room. */
export interface Montage {
  meshes: GalleryMesh[];
  contacts: Float32Array[];
  hide: Set<GalleryMesh>;
}
export const interiorBudget = {
  maxBytes: 32 * 1024 * 1024,
  maxTriangles: 220000,
  maxRecords: 65536,
};
export async function sealInterior(k: PalaceKit, out: Montage) {
  const contact = new Float32Array(out.contacts.reduce((n, r) => n + r.length, 0));
  let offset = 0;
  for (const a of out.contacts) {
    contact.set(a, offset);
    offset += a.length;
  }
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", contact)), (a) =>
    a.toString(16).padStart(2, "0"),
  ).join("");
  const c = k.c,
    d = c.depth / 2 + (c.corridor ? c.linkLength + 5 : 1);
  const ports = [...k.attachments, ...k.supports].map((p) => p.id);
  const exact = [
    ...new Set(out.meshes.flatMap((m) => m.surfaces?.map((s) => roomId(s.part)) ?? [])),
  ];
  const construction: AssetConstruction = {
    schemaVersion: 1,
    accuracy: "conservative",
    parts: k.parts,
    slots: k.slots,
    attachments: k.attachments,
    supports: k.supports,
    bounds: {
      min: [-Math.max(c.width / 2 + 1, d), -1, -d],
      max: [Math.max(c.width / 2 + 1, d), c.height + c.crown + 1, d],
    },
    body: { kind: "static" },
    fracture: { kind: "none", reason: key("fixed") },
    colliders: [
      {
        id: roomId("palace.structural"),
        part: roomId("palace"),
        response: "solid",
        shape: { kind: "mesh", digest },
        pose: origin,
      },
    ],
    lods: [0, 0.24, 0.78].map((deviation, level) => ({
      level,
      deviation,
      ports,
      maxBytes: interiorBudget.maxBytes,
      maxTriangles: interiorBudget.maxTriangles,
      exactParts: level === k.lod ? exact : [],
    })),
  };
  const buffers = new Set<ArrayBufferLike>(),
    triangles = out.meshes.reduce((n, m) => {
      for (const v of [m.positions, m.indices, m.normals, m.surfaceMap?.rgba, m.surfaceMap?.uv])
        if (v) buffers.add(v.buffer);
      return n + m.indices.length / 3;
    }, 0);
  const bytes = [...buffers].reduce((n, b) => n + b.byteLength, 0);
  if (
    triangles > interiorBudget.maxTriangles ||
    bytes > interiorBudget.maxBytes ||
    k.parts.length + k.slots.length + ports.length > interiorBudget.maxRecords
  )
    throw RangeError("Interior budget exhausted");
  const meshes = c.cutaway ? out.meshes.filter((m) => !out.hide.has(m)) : out.meshes;
  return {
    meshes,
    complete: out.meshes,
    contact,
    construction,
    mounts: k.mounts,
    facts: {
      LOD: k.lod,
      "Intact triangles": triangles,
      "Resident bytes": bytes,
      Parts: k.parts.length,
      "Contact faces": contact.length / 9,
      Fittings: k.mounts.filter((m) => m.installed).length,
      "Walking supports": k.supports.length,
    },
  };
}
/** Independent SDK validation over the intact resident representation, not the
 * partial display. Compute the large validation hash only on an explicit audit. */
export async function verifyPalaceInterior(r: Awaited<ReturnType<typeof sealInterior>>) {
  const geometry = r.complete.map((m, i): GeometryBatch => {
    if (!m.surfaces || !m.normals) throw RangeError("Unmapped palace mesh");
    return {
      id: roomId("batch." + String(i)),
      mapping: { kind: "triplanar", metresPerUnit: 1 },
      positions: m.positions,
      normals: m.normals,
      indices: m.indices,
      surfaces: m.surfaces,
    };
  });
  const catalog = await canonicalHash(["star-wars:palace-resident/v1"]);
  const data = {
    provider: key("resident"),
    outputType: key("part.shell"),
    catalog,
    dependencyFingerprint: catalog,
    packageDigest: catalog,
    recipeVersion: 1,
    construction: r.construction,
  };
  const digest = await canonicalHash(["scenurgy.recipe.v1", data], {
    ...assetRecipeLimits,
    maxBytes: interiorBudget.maxRecords * 416,
    maxArrayItems: interiorBudget.maxRecords,
    maxNodes: interiorBudget.maxRecords * 24,
  });
  return validateBuiltAsset(
    { ...data, digest },
    { schemaVersion: 1, recipe: digest, level: r.facts.LOD, geometry },
    interiorBudget,
  );
}
