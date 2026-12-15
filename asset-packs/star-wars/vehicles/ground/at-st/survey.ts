import {
  rigidSkin,
  type GalleryMesh,
  type GalleryGeometryQuality as Quality,
} from "@scenurgy/asset-sdk";
import { parseLocalId, type Vec3 } from "@scenurgy/contracts";
import { groups, encoded } from "./survey-stock";
import { jointTable } from "./survey-motion";
import { cabinDetail, roofPivot, travel, type CabinSettings } from "./layout";

type Tag = (typeof groups)[number][0];
export const doorPart = "at-st.roof.lid";
export const rgb = (n: number): Vec3 => [
  (n >>> 16) / 255,
  ((n >>> 8) & 255) / 255,
  (n & 255) / 255,
];
/** The same map drives the initial recipe pose and the scripted access check. */
export function hatchPoint([x, y, z]: Vec3, open: number, normal = false): Vec3 {
  const y0 = normal ? 0 : roofPivot[1],
    z0 = normal ? 0 : roofPivot[2];
  const angle = travel * open,
    c = Math.cos(angle),
    s = Math.sin(angle);
  return [x, y0 + (y - y0) * c - (z - z0) * s, z0 + (y - y0) * s + (z - z0) * c];
}
function id(tag: Tag, joint: number) {
  if (tag === "roof-hatch") return doorPart;
  const name = jointTable[joint]?.[0]?.toLowerCase().replace(/[^a-z0-9]+/g, "-") ?? "root";
  return "at-st." + tag + "." + name;
}
/** Prototype faces are grouped by rigid owner, never by a per-frame pose.
 * Vertices at actual openings stay on the measured perimeter at every LOD.
 * A spatial weld is applied only within one material/rigid owner; a foot
 * and an ankle must not share a moving vertex even when coincident at rest. */
export function survey(
  settings: CabinSettings,
  quality: Quality,
  animated: boolean,
): GalleryMesh[] {
  const p = settings,
    s = p.scale,
    result: GalleryMesh[] = [];
  const d = cabinDetail(p.lod, quality);
  const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
  const data = new DataView(bytes.buffer);
  let offset = 0;
  for (const [tag, bone, vertices, count] of groups) {
    const part = id(tag, bone),
      moving = part === doorPart;
    const faceStart = offset + 9 * vertices;
    const xyz: number[] = [],
      normals: number[] = [],
      colors: number[] = [],
      indices: number[] = [];
    const weld = new Map<string, number>();
    const route = new Uint32Array(vertices);
    const pitch =
      moving || bone === 11 || bone === 17 || bone === 18
        ? 0
        : p.lod === 2
          ? 0.145
          : p.lod === 1
            ? 0.067
            : d.tier === 1
              ? 0.028
              : 0;
    const alloy = tag === "ankle" || tag === "upper-link" || tag === "roof-grille";
    const recessed = tag === "fittings" || bone === 15 || bone === 16;
    const tint = recessed ? p.machineTint : alloy ? p.railTint : p.hullTint;
    for (let i = 0; i < vertices; i++, offset += 9) {
      const v: Vec3 = [
        data.getInt16(offset, true) / 3200,
        data.getInt16(offset + 2, true) / 3200,
        data.getInt16(offset + 4, true) / 3200,
      ];
      const n: Vec3 = [
        data.getInt8(offset + 6),
        data.getInt8(offset + 7),
        data.getInt8(offset + 8),
      ];
      const [x, y, z] = moving ? hatchPoint(v, p.hatch) : v;
      const [nx, ny, nz] = moving ? hatchPoint(n, p.hatch, true) : n;
      const cell = pitch
        ? Math.round(x / pitch) + ":" + Math.round(y / pitch) + ":" + Math.round(z / pitch)
        : undefined;
      const cached = cell === undefined ? undefined : weld.get(cell);
      if (cached !== undefined) {
        route[i] = cached;
        continue;
      }
      const j = xyz.length / 3;
      route[i] = j;
      if (cell !== undefined) weld.set(cell, j);
      const k = 1 / Math.hypot(nx, ny, nz);
      xyz.push(x * s, y * s, z * s);
      normals.push(nx * k, ny * k, nz * k);
      // Vary the metal from the actual facet direction, local seams and
      // height. All noise is tied to the bind surface, never to camera or
      // light direction. There are no atlas references or copied UV maps.
      const bands = Math.sin(3.17 * v[0] + 1.1 * v[1]) * Math.cos(4.6 * v[2] + v[1]);
      const tone =
        1 +
        p.seamStrength * (0.09 * bands - (0.32 * Math.abs(n[2])) / 127) -
        p.wear * (0.044 + 0.22 * Math.max(0, 1 - v[1] / 2.3));
      colors.push(tone, tone, tone * 1.01, 1);
    }
    for (let j = 0; j < count; j += 3) {
      const at = faceStart + j * 2;
      const a = Number(route[data.getUint16(at, true)]),
        b = Number(route[data.getUint16(at + 2, true)]),
        c = Number(route[data.getUint16(at + 4, true)]);
      if (a === b || b === c || a === c) continue;
      indices.push(a, b, c);
    }
    offset = faceStart + 2 * count;
    if (!indices.length) continue;
    const slot = parseLocalId(part + "." + tag, "");
    result.push({
      part,
      material: "star-wars:atSt." + (recessed ? "recess" : alloy ? "rail" : "plates"),
      surfaces: [{ part, slot, firstIndex: 0, indexCount: indices.length }],
      positions: Float32Array.from(xyz),
      normals: Float32Array.from(normals),
      indices: Uint16Array.from(indices),
      color: rgb(tint),
      colors: Float32Array.from(colors),
      metallic: alloy ? 0.64 : 0.39,
      roughness: 0.62 + p.wear * 0.16 - p.gloss * 0.38,
      weathering: p.wear,
      weatheringScale: 4.75 / s,
      clearFinish: 0.22 * p.gloss,
      ...(animated
        ? { skin: rigidSkin(xyz.length / 3, bone) }
        : { stock: "metal" as const, stockStrength: 0.42 }),
    });
  }
  if (offset !== bytes.byteLength) throw Error("AT-ST packed survey corrupt");
  return result;
}
