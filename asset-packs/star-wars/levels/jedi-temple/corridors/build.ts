import {
  GallerySurfaceMapBudget,
  type AssetConstruction,
  type GalleryMesh,
} from "@scenurgy/asset-sdk";
import { passageAttachment } from "@scenurgy/levels-pack";
import { fixed } from "../../shared/assembly";
import { local, key } from "./identity";
import { planTempleCorridor } from "./plan";
import { Mason } from "./stock";
import { fabricate } from "./passage";
import type { Detail, Edits } from "./controls";

/** The reference modules stay well below this ceiling. The inspected model
 * is charged before cutaway so no hidden construction evades admission. */
export const templeCorridorBudget = {
  maxTriangles: 85000,
  maxBytes: 12 * 1024 * 1024,
  maxRecords: 10000,
  maxDraws: 13,
};
/** @param m - One intact PBR draw. @returns Survey projection retaining
 * unmoved vertex charts and exact surviving occurrence identities. */
function survey(m: GalleryMesh): GalleryMesh[] {
  const ranges = m.surfaces?.filter((r) => !/(?:^|\.)(?:roof|east|exit)(?:\.|$)/u.test(r.part));
  if (!ranges?.length) return [];
  const indices = new Uint16Array(ranges.reduce((n, r) => n + r.indexCount, 0));
  let start = 0;
  const surfaces = ranges.map((r) => {
    const firstIndex = start;
    indices.set(m.indices.subarray(r.firstIndex, r.firstIndex + r.indexCount), firstIndex);
    start += r.indexCount;
    return { ...r, firstIndex };
  });
  return [{ ...m, surfaces, indices }];
}

/** @param lod - Requested visual detail. @param edits - Merged designer
 * controls. @returns Complete optical and physical streams, an optional
 * visual cutaway, measured costs and actual room-facing Levels sockets. */
export async function buildTempleCorridor(lod: Detail = 0, edits: Edits = {}) {
  const p = planTempleCorridor({ ...edits, lod }),
    w = new Mason(p, lod);
  const complete = w.draw(() => {
    fabricate(w);
  });
  const contact = new Float32Array(w.contact);
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", contact)), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
  const ports = p.sockets.map((s) => passageAttachment("walk", "walk." + s.via, s));
  const maps = new GallerySurfaceMapBudget();
  let bytes = 0,
    triangles = 0;
  for (const m of complete) {
    triangles += m.indices.length / 3;
    bytes +=
      m.positions.byteLength +
      (m.normals?.byteLength ?? 0) +
      m.indices.byteLength +
      (m.colors?.byteLength ?? 0) +
      maps.bytes(m.surfaceMap, m.positions.length / 3);
  }
  const lim = templeCorridorBudget;
  if (
    !triangles ||
    triangles > lim.maxTriangles ||
    bytes > lim.maxBytes ||
    complete.length > lim.maxDraws ||
    ports.length + w.parts.length + w.slots.length > lim.maxRecords
  )
    throw RangeError("Temple corridor exceeds construction budget");
  const exact = [...new Set(w.slots.map((s) => s.part))];
  const construction: AssetConstruction = {
    schemaVersion: 1,
    accuracy: "conservative",
    bounds: { min: [-p.half, 0, 0], max: [p.half, p.c.height + p.rise, p.length] },
    parts: w.parts,
    slots: w.slots,
    attachments: ports,
    supports: [],
    body: { kind: "static" },
    fracture: { kind: "none", reason: key("fixed") },
    colliders: [
      {
        id: local("walk.shell"),
        part: local("walk"),
        pose: fixed,
        response: "solid",
        shape: { kind: "mesh", digest },
      },
    ],
    lods: [0, 0.08, 0.18].map((deviation, level) => ({
      level,
      deviation,
      maxBytes: lim.maxBytes,
      maxTriangles: lim.maxTriangles,
      ports: ports.map((o) => o.id),
      exactParts: lod === level ? exact : [],
    })),
  };
  const meshes = p.c.cutaway ? complete.flatMap(survey) : complete;
  const facts = {
    LOD: lod,
    Triangles: triangles,
    "Drawing bytes": bytes,
    "Contact triangles": contact.length / 9,
    "Semantic parts": w.parts.length,
    "Passage mouths": ports.length,
    "Rise (m)": Number(p.rise.toFixed(4)),
    "Length (m)": Number(p.length.toFixed(4)),
    Lamps: w.lights.length,
  };
  return {
    plan: p,
    sockets: p.sockets,
    ports,
    construction,
    contact,
    complete,
    meshes,
    facts,
    triangles,
    bytes,
  };
}
