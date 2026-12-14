import { parseLocalId } from "@scenurgy/contracts";
import type { GeometryBatch, SurfaceRange } from "@scenurgy/asset-sdk";
import { coverParts } from "./parts";
import type { CoverForm, CoverLevel } from "./parts";
import { coverRadius } from "./geometry";

/** @param form - Independently requested stock, not worker metadata.
 * @param level - Requested LOD. @param packet - Four transferred arrays.
 * @returns SDK batch with locally reconstructed optical ranges. A forged
 * index crossing between shoots is rejected even though both shoots share
 * the same buffer. SDK checks additionally validate normals and winding. */
export function bindCover(form: CoverForm, level: CoverLevel, packet: unknown): GeometryBatch {
  if (!Array.isArray(packet) || packet.length !== 4) throw Error("Expected ground stock");
  const [p, n, c, t] = packet as readonly unknown[];
  if (
    !(p instanceof Float32Array) ||
    !(n instanceof Float32Array) ||
    !(c instanceof Float32Array) ||
    !(t instanceof Uint16Array)
  )
    throw Error("Invalid cover channels");
  const channels = [p, n, c, t];
  if (
    channels.some(
      (v) => !(v.buffer instanceof ArrayBuffer) || v.byteLength !== v.buffer.byteLength,
    ) ||
    new Set(channels.map((v) => v.buffer)).size !== 4
  )
    throw Error("Shared ground stock");
  const surfaces: SurfaceRange[] = [];
  let firstIndex = 0,
    base = 0;
  for (const { key, rays, rings } of coverParts(form, level)) {
    const end = base + 2 + rings * rays,
      indexCount = 6 * rays * rings;
    for (let i = firstIndex; i < firstIndex + indexCount; i++) {
      const k = t[i];
      if (k === undefined || k < base || k >= end) throw Error("Ground stock crossed a part");
    }
    surfaces.push({ slot: parseLocalId(key, "/slot"), firstIndex, indexCount });
    firstIndex += indexCount;
    base = end;
  }
  if (
    p.length !== base * 3 ||
    p.length !== n.length ||
    c.length !== base * 4 ||
    t.length !== firstIndex ||
    !c.every((v, i) => (i % 4 === 3 ? v === 1 : v >= 0 && v <= 1))
  )
    throw Error("Unexpected cover budget");
  for (let i = 0; i < p.length; i += 3)
    if (!(Math.hypot(Number(p[i]), Number(p[i + 2])) <= coverRadius))
      throw Error("Outside accepted cover");
  return {
    id: parseLocalId("ground-cover", "/id"),
    positions: p,
    normals: n,
    colors: c,
    indices: t,
    surfaces,
    mapping: { kind: "triplanar", metresPerUnit: 1 },
  };
}
