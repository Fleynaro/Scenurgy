import type { GalleryMesh, GalleryTextureQuality, GeometryBatch } from "@scenurgy/asset-sdk";
import { parseLocalId, type QualifiedSymbol } from "@scenurgy/contracts";
import type { Controls } from "./index";
import { axleZ, rotating } from "./layout";
import { stock } from "./stock";

type Surface = NonNullable<GalleryMesh["surfaces"]>[number];
interface Binding {
  part: string;
  z: number;
}
function plate(id: number): Binding[] {
  if (id === 44 || id === 50)
    return axleZ.map((z, index) => ({ part: rotating(index, id === 44 ? -1 : 1), z }));
  if (id >= 54) return [{ part: rotating(id >= 59 ? 63 - id : id - 54, id >= 59 ? 1 : -1), z: 0 }];
  const major = [
    "cab.shell",
    "mast.crown",
    "mast.tower",
    "stern.step",
    "saloon.shell",
    "frame.spine",
    "frame.joint",
  ];
  const hint =
    major[id] ?? (id < 17 ? "mount" : id < 28 ? "trim" : id < 34 ? "axle" : "spring") + String(id);
  return [{ part: "a6." + hint, z: 0 }];
}

/** Read quantised XYZ / normal / index streams. Allocate by paint and retain
 * exact occurrence ranges, so a ten-wheel assembly is cheap to pick or pose.
 * A carrier's local shift happens only once, never in the rolling animation. */
export function eachPlate(
  level: number,
  read: (id: number, paint: string, bindings: Binding[], encoded: string) => void,
) {
  for (const [id, paint, encoded] of stock) {
    if (level > 0 && id >= 44 && id < 54) continue;
    if (level === 2 && (id === 6 || id === 3 || (id >= 7 && id <= 16) || id >= 34)) continue;
    read(id, paint, plate(id), encoded);
  }
}
export function platework(p: Controls, level: number): GeometryBatch[] {
  const byPaint = new Map<
    string,
    { view: DataView; count: number; at: number; binding: Binding }[]
  >();
  eachPlate(level, (_id, paint, bindings, encoded) => {
    const raw = atob(encoded),
      bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0)),
      view = new DataView(bytes.buffer);
    const count = view.getUint16(0, true),
      at = 2 + count * 9;
    const entries = byPaint.get(paint) ?? [];
    for (const binding of bindings) entries.push({ view, count, at, binding });
    byPaint.set(paint, entries);
  });
  return Array.from(byPaint, ([paint, entries]) => {
    const vertices = entries.reduce((n, e) => n + e.count, 0);
    if (vertices > 65535) throw RangeError("A6 plating index overflow");
    const positions = new Float32Array(vertices * 3),
      normals = new Float32Array(vertices * 3),
      indices = new Uint16Array(entries.reduce((n, e) => n + (e.view.byteLength - e.at) / 2, 0));
    const surfaces: Surface[] = [];
    let base = 0,
      offset = 0;
    for (const {
      view,
      count,
      at,
      binding: { part, z },
    } of entries) {
      for (let i = 0; i < count; i++) {
        const a = 2 + 6 * i,
          b = 2 + 6 * count + 3 * i,
          d = 3 * (base + i);
        positions[d] = view.getInt16(a, true) * p.width * 0.001;
        positions[d + 1] = view.getInt16(a + 2, true) * 0.001;
        positions[d + 2] = view.getInt16(a + 4, true) * 0.001 + z;
        const x = view.getInt8(b) / p.width,
          y = view.getInt8(b + 1),
          nz = view.getInt8(b + 2),
          s = 1 / Math.hypot(x, y, nz);
        normals[d] = x * s;
        normals[d + 1] = y * s;
        normals[d + 2] = nz * s;
      }
      const firstIndex = offset;
      for (let i = at; i < view.byteLength; i += 2)
        indices[offset++] = base + view.getUint16(i, true);
      surfaces.push({
        slot: parseLocalId(part + "." + paint, ""),
        part,
        firstIndex,
        indexCount: offset - firstIndex,
      });
      base += count;
    }
    return {
      id: parseLocalId("plating." + paint, ""),
      positions,
      normals,
      indices,
      surfaces,
      mapping: { kind: "triplanar" as const, metresPerUnit: 7 },
    };
  });
}

export type Finish =
  | "hull"
  | "trim"
  | "stripe"
  | "hub"
  | "rubber"
  | "lining"
  | "seat"
  | "instrument"
  | "steel"
  | "glass"
  | "amber"
  | "red"
  | "green"
  | "bulb"
  | "display"
  | "floor";
function hash(x: number, y: number, seed: number) {
  const n = Math.imul(x ^ seed, 107351) + Math.imul(y, 539261);
  const h = Math.imul(n ^ (n >>> 13), 0x7feb352d);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
/** One deterministic chipped panel chart. It changes the pigment, not the
 * illumination. All faces are projected in the body's original bind frame. */
function pigment(p: Controls, q: GalleryTextureQuality) {
  const width = { eco: 128, standard: 256, hd: 512, ultra: 1024 }[q],
    rgba = new Uint8Array(width * width * 4);
  for (let y = 0; y < width; y++)
    for (let x = 0; x < width; x++) {
      const a = (y / width) * 4,
        b = (x / width) * 3 + (Math.floor(a) % 2) * 0.39;
      const u = b % 1,
        v = a % 1,
        age = hash(Math.floor(a), Math.floor(b) % 3, p.seed);
      const noise = hash(x, y, p.seed),
        water = hash(Math.floor((x / width) * 115), Math.floor(a), p.seed);
      const distance = Math.min(u / 3, (1 - u) / 3, v / 4, (1 - v) / 4);
      const seam = Math.min(1, Math.max(0, 0.5 + (0.0014 - distance) * width));
      const edge = Math.max(0, 1 - distance * 75);
      const chips = Math.max(0, edge + noise * 0.61 - 1.06) * p.wear;
      const dust = p.dust * v * (0.16 + 0.23 * water);
      const brightness =
        0.99 - 0.12 * age - 0.38 * seam - 0.6 * chips + 0.075 * (noise - 0.5) * p.wear;
      const i = 4 * (y * width + x);
      for (let c = 0; c < 3; c++)
        rgba[i + c] = Math.min(
          255,
          Math.max(0, Math.round(255 * (brightness - dust * (0.68 + 0.11 * c)))),
        );
      rgba[i + 3] = 255;
    }
  return { rgba, width, height: width, repeatV: true as const };
}
export function paint(
  batches: GeometryBatch[],
  p: Controls,
  q: GalleryTextureQuality,
  semantics: (
    part: string,
    paint: string,
  ) => { partType: QualifiedSymbol; substance: QualifiedSymbol },
): GalleryMesh[] {
  const palette: Record<Finish, number> = {
    hull: p.hull,
    trim: p.trim,
    stripe: p.stripe,
    hub: p.hub,
    rubber: p.rubber,
    lining: p.lining,
    seat: p.seat,
    instrument: p.instrument,
    steel: 0x71767b,
    glass: 0x27313e,
    amber: 0xe5a348,
    red: 0xff4634,
    green: 0x51efab,
    bulb: 0xfff3dc,
    display: 0x172c56,
    floor: 0x30353d,
  };
  const chart = pigment(p, q);
  return batches.map(({ id, positions, normals, indices, surfaces }) => {
    const f = id.slice(id.lastIndexOf(".") + 1) as Finish;
    const shell = f === "hull" || f === "stripe",
      soft = f === "seat" || f === "rubber",
      clear = f === "glass";
    const rgb = palette[f],
      color = [(rgb >>> 16) / 255, ((rgb >> 8) & 255) / 255, (rgb & 255) / 255] as const;
    const mesh: GalleryMesh = {
      part: id,
      material: "a6." + f,
      color,
      positions,
      normals,
      indices,
      surfaces: surfaces.map((range) => {
        const part = range.slot.slice(0, -f.length - 1);
        return { ...range, part, ...semantics(part, f) };
      }),
      stock: clear ? "glass" : soft ? "rubber" : shell ? "enamel" : "metal",
      stockStrength: clear ? 0.18 : soft ? 0.7 : p.wear,
      metallic: clear || soft ? 0 : f === "steel" ? 0.7 : shell ? 0.21 : 0.28,
      roughness: clear ? 0.19 : soft ? 0.82 : 0.66 - p.gloss * 0.36,
      ...(clear && { opacity: 0.34, clearFinish: 0.76 }),
      ...(shell && { clearFinish: p.gloss, weathering: p.wear }),
      emission:
        f === "bulb" || f === "red"
          ? p.light * 2.35
          : f === "instrument" || f === "green"
            ? 2.6 * p.consoleGlow
            : f === "display"
              ? 0.64 * p.consoleGlow
              : 0,
    };
    if (!shell) return mesh;
    const uv = new Float32Array((2 * positions.length) / 3);
    for (let i = 0, j = 0; i < positions.length; i += 3) {
      const nx = Math.abs(normals[i] ?? 0),
        ny = Math.abs(normals[i + 1] ?? 0),
        nz = Math.abs(normals[i + 2] ?? 0);
      const top = ny > Math.max(nx, nz);
      uv[j++] = (positions[i + (!top && nx > nz ? 2 : 0)] ?? 0) / 8;
      uv[j++] = -(positions[i + (top ? 2 : 1)] ?? 0) / 8;
    }
    return { ...mesh, surfaceMap: { ...chart, uv } };
  });
}
