import { writeFileSync } from "node:fs";
import { crc32, deflateSync } from "node:zlib";
import type { Cell, SiteGeometry } from "@scenurgy/settlement-pack";
import {
  buildFrontierBlock,
  frontierOrigin,
  frontierSide,
  type SiteFrontier,
} from "@scenurgy/settlement-pack/frontier";

function uint(n: number) {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32BE(n);
  return bytes;
}
function chunk(name: string, data: Buffer) {
  const body = Buffer.concat([Buffer.from(name), data]);
  return Buffer.concat([uint(data.length), body, uint(crc32(body))]);
}

// Inspection only. No estimated parcel boxes, implied road links, generated
// placeholder stock, or RGB classification. Depth and tint come directly
// from indexed triangles, including the actual split-owner pieces.
type Vertex = readonly [number, number, number, number, number, number];
const encoded = (n: number) =>
  Math.round(255 * Math.min(1, n <= 0.0031308 ? 12.92 * n : 1.055 * n ** (1 / 2.4) - 0.055));

/** @param field - Actual recovered district with the registered stock.
 * @param original - Local survey in centred metres; signed pages do not
 * own its interior. Include it to show where both public arms originate.
 * @returns The number of submitted near-detail triangles in the CPU plan.
 * The crop and sample scale are fixed for the documented reproduction.
 * This is an offline orthographic inspection, not a GPU performance gate. */
export function writeBearingPlan(field: SiteFrontier, original: SiteGeometry) {
  const [x0, z0] = [-20, -60],
    [x1, z1] = [42, 14];
  const scale = 16,
    w = (x1 - x0) * scale,
    h = (z1 - z0) * scale;
  const depth = new Float32Array(w * h).fill(-Infinity);
  const rgba = Buffer.alloc((w * 3 + 1) * h);
  const origin = field.plan.size / 2,
    pitch = field.plan.cellSize;
  let faces = 0;
  const draw = (geo: SiteGeometry, [ox, oz]: Cell) => {
    for (const b of geo.batches) {
      const get = (i: number): Vertex => {
        const v = Number(b.indices[i]);
        return [
          (origin - x0 + (ox + Number(b.positions[v * 3])) / pitch) * scale - 0.5,
          (origin - z0 + (oz + Number(b.positions[v * 3 + 2])) / pitch) * scale - 0.5,
          Number(b.positions[v * 3 + 1]),
          Number(b.colors[v * 4]),
          Number(b.colors[v * 4 + 1]),
          Number(b.colors[v * 4 + 2]),
        ];
      };
      faces += b.indices.length / 3;
      for (let i = 0; i < b.indices.length; i += 3) {
        const a = get(i),
          p = get(i + 1),
          q = get(i + 2);
        const dx = p[0] - a[0],
          dz = p[1] - a[1],
          ex = q[0] - a[0],
          ez = q[1] - a[1],
          area = dx * ez - dz * ex;
        if (Math.abs(area) < 1e-9) continue;
        const left = Math.max(0, Math.ceil(Math.min(a[0], p[0], q[0]))),
          right = Math.min(w - 1, Math.floor(Math.max(a[0], p[0], q[0])));
        const top = Math.max(0, Math.ceil(Math.min(a[1], p[1], q[1]))),
          bottom = Math.min(h - 1, Math.floor(Math.max(a[1], p[1], q[1])));
        // Fixed side light from the upper left, independent of assembler order.
        const nx = (((p[2] - a[2]) * ez - (q[2] - a[2]) * dz) * scale) / (pitch * area),
          nz = (((q[2] - a[2]) * dx - (p[2] - a[2]) * ex) * scale) / (pitch * area);
        const light =
          0.44 + 0.76 * Math.max(0, (0.68 + 0.6 * nx + 0.42 * nz) / Math.hypot(1, nx, nz));
        for (let y = top; y <= bottom; y++)
          for (let x = left; x <= right; x++) {
            const t = ((x - a[0]) * ez - (y - a[1]) * ex) / area,
              u = ((y - a[1]) * dx - (x - a[0]) * dz) / area;
            if (t < -1e-7 || u < -1e-7 || t + u > 1 + 1e-7) continue;
            const k = y * w + x,
              altitude = a[2] * (1 - t - u) + p[2] * t + q[2] * u;
            if (altitude <= Number(depth[k])) continue;
            depth[k] = altitude;
            const j = y * (w * 3 + 1) + 1 + x * 3;
            for (const ch of [3, 4, 5] as const)
              rgba[j + ch - 3] = encoded((a[ch] * (1 - t - u) + p[ch] * t + q[ch] * u) * light);
          }
      }
    }
  };
  draw(original, [0, 0]);
  // Read one halo for triangles whose owner is outside the crop. Release
  // each page after drawing it, not after constructing a second whole city.
  for (let z = Math.floor(z0 / frontierSide) - 1; z <= Math.floor(z1 / frontierSide) + 1; z++) {
    for (let x = Math.floor(x0 / frontierSide) - 1; x <= Math.floor(x1 / frontierSide) + 1; x++) {
      const page: Cell = [x, z],
        mesh = buildFrontierBlock(field, page).geometry;
      if (mesh) draw(mesh, frontierOrigin(field.plan, page));
    }
  }
  if (depth.some((v) => !Number.isFinite(v))) throw Error("Uncovered street plan pixel");
  writeFileSync(
    "asset-packs/settlement/site/regions/images/urban-bearing.png",
    Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk("IHDR", Buffer.concat([uint(w), uint(h), Buffer.from([8, 2, 0, 0, 0])])),
      chunk(
        "tEXt",
        Buffer.from(
          "Title\0CPU orthographic plan of the restored signed street survey; native near geometry",
        ),
      ),
      chunk("IDAT", deflateSync(rgba, { level: 9 })),
      chunk("IEND", Buffer.alloc(0)),
    ]),
  );
  return faces;
}
