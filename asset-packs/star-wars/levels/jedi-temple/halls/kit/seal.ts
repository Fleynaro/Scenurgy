import {
  assetRecipeLimits,
  GallerySurfaceMapBudget,
  validateBuiltAsset,
  type AssetConstruction,
  type GeometryBatch,
} from "@scenurgy/asset-sdk";
import { canonicalHash } from "@scenurgy/contracts";
import type { Socket } from "@scenurgy/levels-pack";
import { symbol, local } from "../identity";
import type { Stock } from "./stock";

/** Hard per-room limits. Includes optional map pixels and UVs, counted once
 * per shared allocation. The camera-relative gallery sky is not resident geometry. */
export const hallBudget = {
  maxTriangles: 245000,
  maxBytes: 24 * 1024 * 1024,
  maxRecords: 65536,
  maxDraws: 48,
};
/** The collision stream has its own identity, independently of inspection cropping. */
async function contactDigest(contact: Float32Array<ArrayBuffer>) {
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", contact)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
/** Keep intact evidence even when the card presents an open model. */
export async function seal(w: Stock, sockets: Socket[]) {
  const socket = sockets[0];
  if (!socket || !w.contact.length) throw RangeError("Missing Temple floor or port");
  const { meshes, complete } = w.meshes();
  const contact = new Float32Array(w.contact);
  const digest = await contactDigest(contact);
  const min: [number, number, number] = [Infinity, Infinity, Infinity],
    max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  const atlas = new GallerySurfaceMapBudget();
  let triangles = 0,
    bytes = 0,
    records = w.parts.length + w.slots.length + w.attachments.length + w.supports.length;
  for (const m of complete) {
    triangles += m.indices.length / 3;
    bytes +=
      m.positions.byteLength +
      m.indices.byteLength +
      (m.normals?.byteLength ?? 0) +
      atlas.bytes(m.surfaceMap, m.positions.length / 3);
    records += m.surfaces?.length ?? 0;
  }
  for (const xyz of [contact, ...complete.map((m) => m.positions)]) {
    for (let i = 0; i < xyz.length; i += 3)
      for (const axis of [0, 1, 2] as const) {
        const v = xyz[i + axis] ?? NaN;
        if (!Number.isFinite(v)) throw RangeError("Nonfinite Temple geometry");
        min[axis] = Math.min(min[axis], v);
        max[axis] = Math.max(max[axis], v);
      }
  }
  const { maxBytes, maxTriangles, maxRecords, maxDraws } = hallBudget;
  if (
    bytes > maxBytes ||
    triangles > maxTriangles ||
    records > maxRecords ||
    complete.length > maxDraws
  )
    throw RangeError("Temple room exceeds its geometry lease");
  const ports = [...w.attachments, ...w.supports].map((p) => p.id);
  const exact = [...new Set(w.slots.map((s) => s.part))];
  const construction: AssetConstruction = {
    schemaVersion: 1,
    accuracy: "conservative",
    bounds: { min, max },
    attachments: w.attachments,
    supports: w.supports,
    parts: w.parts,
    slots: w.slots,
    body: { kind: "static" },
    fracture: { kind: "none", reason: symbol("static") },
    colliders: [
      {
        id: local("hall.solid"),
        part: local("hall"),
        response: "solid",
        shape: { kind: "mesh", digest },
        pose: { position: [0, 0, 0], rotation: [0, 0, 0, 1] },
      },
    ],
    lods: [0, 0.24, 0.73].map((deviation, level) => ({
      level,
      deviation,
      ports,
      maxBytes,
      maxTriangles,
      exactParts: level === w.lod ? exact : [],
    })),
  };
  return {
    socket,
    sockets,
    construction,
    contact,
    complete,
    meshes,
    facts: {
      LOD: w.lod,
      Triangles: triangles,
      "Resident bytes": bytes,
      Draws: complete.length,
      "Semantic parts": w.parts.length,
      Passages: sockets.length,
      "Contact faces": contact.length / 9,
    },
  };
}
export type TempleHall = Awaited<ReturnType<typeof seal>>;

/** Independent, opt-in validation of every material/part range and every
 * typed buffer in the resident intact model. No World publication side effects. */
export async function verifyJediHall(r: TempleHall) {
  const collider = r.construction.colliders[0];
  const shape = collider?.response === "solid" ? collider.shape : undefined;
  if (shape?.kind !== "mesh" || shape.digest !== (await contactDigest(r.contact)))
    throw RangeError("Temple contact digest mismatch");
  const geometry = r.complete.map((m, i): GeometryBatch => {
    if (!m.surfaces || !m.normals) throw RangeError("Unattributed Temple surface");
    return {
      id: local("batch." + String(i)),
      indices: m.indices,
      positions: m.positions,
      normals: m.normals,
      surfaces: m.surfaces,
      mapping: m.surfaceMap
        ? { kind: "uv0", uv: m.surfaceMap.uv }
        : { kind: "triplanar", metresPerUnit: 1 },
    };
  });
  const catalog = await canonicalHash(["star-wars:templeHall.v1"]);
  const data = {
    provider: symbol("resident"),
    outputType: symbol("part.hall"),
    catalog,
    dependencyFingerprint: catalog,
    packageDigest: catalog,
    recipeVersion: 1,
    construction: r.construction,
  };
  const n = hallBudget.maxRecords;
  const digest = await canonicalHash(["scenurgy.recipe.v1", data], {
    ...assetRecipeLimits,
    maxBytes: n * 416,
    maxArrayItems: n,
    maxNodes: n * 24,
  });
  return validateBuiltAsset(
    { ...data, digest },
    { schemaVersion: 1, recipe: digest, level: r.facts.LOD, geometry },
    hallBudget,
  );
}
