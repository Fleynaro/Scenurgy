import {
  assetRecipeLimits,
  GallerySurfaceMapBudget,
  validateBuiltAsset,
  type AssetConstruction,
  type AttachmentPort,
  type GalleryMesh,
  type GeometryBatch,
} from "@scenurgy/asset-sdk";
import { canonicalHash } from "@scenurgy/contracts";
import { fixed } from "../../shared/assembly";
import type { BridgeEdits, BridgeLod, BridgeShellPart } from "./controls";
import { key, local, need } from "./identity";
import { planCommandBridge, type BridgePlan } from "./plan";
import { Yard } from "./stock";
import { appendBridgeVisor } from "./visor";
import { appendBridgeBulkhead } from "./bulkhead";
import { appendPlanes } from "./planes";

/** Includes complete pressure shell; a clipping choice never permits an
 * over-budget resident. The complete scene applies a separate joint cap. */
export const bridgeShellBudget = {
  maxTriangles: 65000,
  maxDraws: 16,
  maxBytes: 12 * 1024 * 1024,
  maxRecords: 16000,
};
/** Remove indexed roof and viewing shell ranges only for inspection.
 * Scope prefixes added by LevelAssembly must not change the mask or leave a
 * partially occluding beam across the camera. Resident arrays stay intact. */
export function bridgeShellSurvey(draw: GalleryMesh): GalleryMesh | undefined {
  if (!draw.surfaces?.length) return draw;
  const kept = draw.surfaces.filter((r) => !/(?:^|\.)bridge\.(?:roof|glass)(?:\.|$)/u.test(r.part));
  if (!kept.length) return;
  if (kept.length === draw.surfaces.length) return draw;
  const indices = new Uint16Array(kept.reduce((sum, r) => sum + r.indexCount, 0));
  let cursor = 0;
  const surfaces = kept.map((r) => {
    const firstIndex = cursor;
    indices.set(draw.indices.subarray(r.firstIndex, r.firstIndex + r.indexCount), cursor);
    cursor += r.indexCount;
    return { ...r, firstIndex };
  });
  return { ...draw, indices, surfaces };
}
/** @param p - Physical interface plan. @param kind - Requested module.
 * Both components are expressed in room coordinates, so a mounted module
 * retains its exact datum and takes the opposite normal at the same centre. */
function sockets(p: BridgePlan, kind: BridgeShellPart): AttachmentPort[] {
  const open = p.door && kind !== "visor" ? [p.door.port] : [];
  if (kind === "shell") return [...open, ...p.mounts];
  const seat = need(p.mounts[kind === "visor" ? 0 : 1]);
  return [
    ...open,
    {
      ...seat,
      id: local("bridge." + kind + ".plug"),
      required: true,
      pose: {
        position: seat.pose.position,
        rotation: kind === "visor" ? [0, 0, 0, 1] : [0, 1, 0, 0],
      },
    },
  ];
}
/** @param kind - Standalone structural component or the whole shell.
 * @param lod - Exactly one resident LOD. @param edits - Independent controls.
 * @returns SDK construction plus the exact geometry used in the gallery. */
export async function buildBridgeShellPart(
  kind: BridgeShellPart,
  lod: BridgeLod = 0,
  edits: BridgeEdits = {},
) {
  if (!["shell", "visor", "bulkhead"].includes(kind)) throw RangeError("Unknown bridge cartridge");
  const p = planCommandBridge({ ...edits, lod }),
    f = new Yard(p, lod);
  const complete = f.pour(() => {
    if (kind === "shell") appendPlanes(f);
    if (kind !== "bulkhead") appendBridgeVisor(f);
    if (kind !== "visor") appendBridgeBulkhead(f);
  });
  const contact = new Float32Array(f.contact),
    ports = sockets(p, kind);
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", contact)), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
  const min: [number, number, number] = [Infinity, Infinity, Infinity],
    max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const points of [contact, ...complete.map((m) => m.positions)])
    for (let i = 0; i < points.length; i += 3)
      for (const j of [0, 1, 2] as const) {
        const v = points[i + j] ?? NaN;
        if (!Number.isFinite(v)) throw RangeError("Non-finite bridge stock");
        min[j] = Math.min(min[j], v);
        max[j] = Math.max(max[j], v);
      }
  const atlas = new GallerySurfaceMapBudget();
  const triangles = complete.reduce((n, m) => n + m.indices.length / 3, 0),
    bytes = complete.reduce(
      (n, m) =>
        n +
        m.positions.byteLength +
        m.indices.byteLength +
        need(m.normals).byteLength +
        atlas.bytes(m.surfaceMap, m.positions.length / 3),
      0,
    );
  const limits = bridgeShellBudget;
  if (
    !contact.length ||
    triangles > limits.maxTriangles ||
    bytes > limits.maxBytes ||
    complete.length > limits.maxDraws ||
    f.parts.length + f.slots.length + ports.length > limits.maxRecords
  )
    throw RangeError("Bridge stock exceeds resident budget");
  const exact = [...new Set(f.slots.map((s) => s.part))];
  const construction: AssetConstruction = {
    schemaVersion: 1,
    accuracy: "conservative",
    parts: f.parts,
    slots: f.slots,
    attachments: ports,
    supports: [],
    bounds: { min, max },
    body: { kind: "static" },
    fracture: { kind: "none", reason: key("rigid") },
    colliders: [
      {
        id: local("bridge.contact"),
        part: local("bridge"),
        pose: fixed,
        response: "solid",
        shape: { kind: "mesh", digest },
      },
    ],
    lods: [0, 0.16, 0.96].map((deviation, level) => ({
      level,
      deviation,
      maxBytes: limits.maxBytes,
      maxTriangles: limits.maxTriangles,
      exactParts: level === lod ? exact : [],
      ports: ports.map((u) => u.id),
    })),
  };
  const meshes =
    p.c.cutaway && kind === "shell"
      ? complete.flatMap((m) => bridgeShellSurvey(m) ?? [])
      : complete;
  const facts = {
    LOD: lod,
    Triangles: triangles,
    "Resident bytes": bytes,
    "Contact faces": contact.length / 9,
    "Semantic parts": f.parts.length,
    "Crew passages": ports.filter((s) => s.contract === "levels:Passage").length,
  };
  return { ...p, plan: p, construction, complete, contact, meshes, ports, bytes, triangles, facts };
}
/** Physical room only. No props, approach corridor or camera-relative
 * starfield are inserted into the reusable pressure shell. */
export const buildCommandBridge = (lod: BridgeLod = 0, edits: BridgeEdits = {}) =>
  buildBridgeShellPart("shell", lod, edits);

/** @param r - Real intact component output. @returns An independent public
 * SDK check of part/surface ownership, mesh extent and resident cost.
 * This is not a claim about a World registration or runtime performance. */
export async function verifyCommandBridge(r: Awaited<ReturnType<typeof buildCommandBridge>>) {
  const geometry = r.complete.map(
    (m, i): GeometryBatch => ({
      id: local("draw." + String(i)),
      positions: m.positions,
      indices: m.indices,
      normals: need(m.normals),
      surfaces: need(m.surfaces),
      mapping: m.surfaceMap
        ? { kind: "uv0", uv: m.surfaceMap.uv }
        : { kind: "triplanar", metresPerUnit: 1 },
    }),
  );
  const catalog = await canonicalHash(["star-wars:bridge-shell/v1"]);
  const data = {
    provider: key("resident"),
    outputType: key("part.room"),
    catalog,
    dependencyFingerprint: catalog,
    packageDigest: catalog,
    recipeVersion: 1,
    construction: r.construction,
  };
  const n = bridgeShellBudget.maxRecords;
  const digest = await canonicalHash(["scenurgy.recipe.v1", data], {
    ...assetRecipeLimits,
    maxBytes: n * 416,
    maxArrayItems: n,
    maxNodes: n * 24,
  });
  return validateBuiltAsset(
    { ...data, digest },
    { schemaVersion: 1, recipe: digest, level: r.facts.LOD, geometry },
    bridgeShellBudget,
  );
}
