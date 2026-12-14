import { encoded } from "./cage";

/** Shared topology for fitting anatomical charts. +Y up, +Z front, +X the
 * character's left. Metres in the 1.76 m reference frame, not an avatar's
 * final stature. UVs are per *index corner* to preserve welded positions. */
export interface StudioStock {
  readonly positions: Float32Array;
  readonly indices: Uint16Array;
  readonly uvs: Float32Array;
  /** Native sculpt region per triangle, in the shared canonical order. */
  readonly groups: Uint8Array;
}

/** Decode an owned sculpt cage. The input level is always the native cage;
 * the fitted rig's own surface sampler selects its rendering LOD later.
 * @param sex - One of the two authored deformation endpoints.
 * @param level - Base topology, without a Multires displacement.
 * @returns Job-owned buffers. No I/O or runtime dependency on Blender. */
export function studioStock(sex: "male" | "female", level = 0): StudioStock {
  if (level !== 0) throw Error("Unknown Studio cage");
  const bytes = atob(encoded);
  const raw = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) raw[i] = bytes.charCodeAt(i);
  const data = new DataView(raw.buffer);
  const vertices = data.getUint16(0, true);
  const charts = data.getUint16(2, true);
  const corners = data.getUint16(4, true);
  const chartStart = 6 + 12 * vertices;
  const indexStart = chartStart + 8 * charts;
  const regionStart = indexStart + 2 * corners;
  if (regionStart + corners / 3 !== data.byteLength) throw Error("Truncated Studio cage");
  const positions = new Float32Array(3 * vertices);
  const female = sex === "female";
  for (let i = 0, p = 6 + (female ? 6 * vertices : 0); i < vertices; i++, p += 6) {
    positions[3 * i] = data.getInt16(p, true) / 64000;
    positions[3 * i + 1] = data.getUint16(p + 2, true) / 36000;
    positions[3 * i + 2] = data.getInt16(p + 4, true) / 150000;
  }
  const indices = new Uint16Array(corners);
  const uvs = new Float32Array(2 * corners);
  for (let i = 0; i < corners; i++) {
    const record = chartStart + data.getUint16(indexStart + 2 * i, true) * 8;
    indices[i] = data.getUint16(record, true);
    uvs[i * 2] =
      (data.getUint16(record + 2, true) + (female ? data.getInt8(record + 6) : 0)) / 7200;
    uvs[i * 2 + 1] =
      (data.getUint16(record + 4, true) + (female ? data.getInt8(record + 7) : 0)) / 16000;
  }
  return { positions, indices, uvs, groups: new Uint8Array(data.buffer.slice(regionStart)) };
}
