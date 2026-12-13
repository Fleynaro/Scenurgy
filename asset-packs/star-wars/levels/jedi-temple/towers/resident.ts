import type { AssetConstruction, AttachmentPort } from "@scenurgy/asset-sdk";
import { fixed } from "../../shared/assembly";
import { id, symbol } from "./identity";
import { at, type Frame, type Stock } from "./stock";

export const towerBudget = {
  maxTriangles: 98000,
  maxBytes: 6800000,
  maxRecords: 8192,
  maxDraws: 40,
};

/** @param key - Stable chair mount. @param f - World-aligned mount frame.
 * @param plug - The module-side plug faces the opposite way when seated.
 * @returns The convention is +X forward, with relative rotation about Y. */
export function seatMount(key: string, f: Frame, plug = false): AttachmentPort {
  const a = (f.angle + (plug ? Math.PI : 0)) / 2;
  return {
    id: id(key),
    part: id("tower"),
    contract: symbol("seatMount"),
    version: 1,
    required: true,
    tolerance: 0.0001,
    pose: { position: f.origin, rotation: [0, Math.sin(a), 0, Math.cos(a)] },
  };
}

/** @param stock - A fresh instance per worker request. @param draw - Pure
 * geometry script, evaluated in size and write modes. @param ports - Admitted
 * physical connections. @returns Unmodified construction even on a cutaway. */
export async function resident(stock: Stock, draw: () => void, ports: readonly AttachmentPort[]) {
  const result = stock.finishRoom(draw),
    { complete, contact } = result;
  const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", contact)), (v) =>
    v.toString(16).padStart(2, "0"),
  ).join("");
  const min: [number, number, number] = [Infinity, Infinity, Infinity],
    max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const p of [contact, ...complete.map((m) => m.positions)])
    for (let i = 0; i < p.length; i += 3)
      for (const j of [0, 1, 2] as const) {
        const v = at(p[i + j]);
        if (!Number.isFinite(v)) throw RangeError("Invalid tower vertex");
        min[j] = Math.min(min[j], v);
        max[j] = Math.max(max[j], v);
      }
  const exact = [...new Set(stock.slots.map((s) => s.part))];
  const bytes = complete.reduce(
    (n, m) => n + m.positions.byteLength + m.indices.byteLength + at(m.normals).byteLength,
    0,
  );
  const triangles = complete.reduce((n, m) => n + m.indices.length / 3, 0);
  const { maxBytes, maxTriangles, maxRecords, maxDraws } = towerBudget;
  const records = stock.parts.length + stock.slots.length + ports.length + 4;
  if (
    !contact.length ||
    bytes > maxBytes ||
    triangles > maxTriangles ||
    records > maxRecords ||
    complete.length > maxDraws
  )
    throw RangeError("Tower build exceeds resident budget");
  const construction: AssetConstruction = {
    schemaVersion: 1,
    accuracy: "conservative",
    parts: stock.parts,
    slots: stock.slots,
    attachments: ports,
    supports: [],
    bounds: { min, max },
    body: { kind: "static" },
    fracture: { kind: "none", reason: symbol("fixed") },
    colliders: [
      {
        id: id("tower.structure"),
        part: id("tower"),
        pose: fixed,
        response: "solid",
        shape: { kind: "mesh", digest },
      },
    ],
    lods: [0, 0.14, 0.46].map((deviation, level) => ({
      level,
      deviation,
      maxBytes,
      maxTriangles,
      ports: ports.map((p) => p.id),
      exactParts: level === stock.lod ? exact : [],
    })),
  };
  const facts = {
    LOD: stock.lod,
    Triangles: triangles,
    "Resident bytes": bytes,
    "Intact draws": complete.length,
    "Semantic parts": stock.parts.length,
    "Construction records": records,
    "Contact triangles": contact.length / 9,
  };
  return { ...result, construction, facts };
}
