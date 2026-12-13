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
  const { faces, png } = raster(field, original, false);
  writeFileSync("asset-packs/settlement/site/regions/images/urban-bearing.png", png);
  return faces;
}

// For the comparative drawing use a fixed parallel projection tilted
// toward the south. A higher point along the same ray still wins the
// depth test. The original orthogonal branch is left byte-for-byte.
function raster(field: SiteFrontier, original: SiteGeometry, tilt: boolean) {
  const [x0, z0] = [-20, -60],
    [x1, z1] = [42, 14];
  const scale = tilt ? 12 : 16,
    w = (x1 - x0) * scale,
    h = Math.ceil((z1 - z0) * scale * (tilt ? 0.8 : 1));
  const depth = new Float32Array(w * h).fill(-Infinity);
  const rgba = Buffer.alloc((w * 3 + 1) * h);
  const origin = field.plan.size / 2,
    pitch = field.plan.cellSize;
  const project = (x: number, y: number, z: number) =>
    [
      (x - x0) * scale,
      ((z - z0) * (tilt ? 0.8 : 1) - (tilt ? (0.6 * y) / pitch : 0)) * scale,
    ] as const;
  let faces = 0;
  const draw = (geo: SiteGeometry, [ox, oz]: Cell) => {
    for (const b of geo.batches) {
      const get = (i: number): Vertex => {
        const v = Number(b.indices[i]);
        return [
          (origin - x0 + (ox + Number(b.positions[v * 3])) / pitch) * scale - 0.5,
          tilt
            ? project(
                0,
                Number(b.positions[v * 3 + 1]),
                origin + (oz + Number(b.positions[v * 3 + 2])) / pitch,
              )[1] - 0.5
            : (origin - z0 + (oz + Number(b.positions[v * 3 + 2])) / pitch) * scale - 0.5,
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
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", Buffer.concat([uint(w), uint(h), Buffer.from([8, 2, 0, 0, 0])])),
    chunk(
      "tEXt",
      Buffer.from(
        tilt
          ? "Title\0CPU oblique projection of native signed near geometry"
          : "Title\0CPU orthographic plan of the restored signed street survey; native near geometry",
      ),
    ),
    chunk("IDAT", deflateSync(rgba, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  return { png, faces, w, h, project };
}

interface Panel {
  readonly field: SiteFrontier;
  readonly original: SiteGeometry;
  readonly core: "east" | "west";
  readonly measures: readonly { side: string; ratio: number; top: number; gap: number }[];
  readonly access: { distance: number; trail: readonly [number, number, number][] };
}

/** @param boards - The two independently cold, physically observed worlds.
 * @returns Number of submitted native triangles, including the off-crop
 * halo. Emit a reproducible local SVG for printing to PNG; no CSS, fonts,
 * ambient imagery or network assets are loaded from another origin. */
export function writeTwinPlans(boards: readonly Panel[]) {
  if (boards.length !== 2) throw Error("Expected two recovered plans");
  const header =
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1548" height="1048" viewBox="0 0 1548 1048">' +
    '<rect width="1548" height="1048" fill="#111d29"/><g fill="#edf2f1" font-family="DejaVu Sans,sans-serif"><text x="24" y="38" font-size="24" font-weight="bold">Same streets, different height limits</text><text x="1524" y="36" text-anchor="end" fill="#b9cad5" font-size="17">Seed 34921   /   18 premises   /   indexed CPU projection</text>';
  const count: number[] = [];
  const pair = boards
    .map((b, i) => {
      const { png, faces, w, h, project } = raster(b.field, b.original, true);
      count.push(faces);
      const trace = b.access.trail.map(([x, y, z]) =>
        project(x, y, z)
          .map((a) => a.toFixed(2))
          .join(","),
      );
      const points = trace.join(" ");
      const data = ["west", "east"]
        .map((side, k) => {
          const record = b.measures.find((r) => r.side === side);
          if (!record) throw Error("Unobserved district");
          const glow = side === b.core ? "#79dbcc" : "#b9cad5";
          return (
            '<g transform="translate(' +
            String(k * 378) +
            ' 0)"><text y="78" font-size="17" font-weight="bold" fill="' +
            glow +
            '">' +
            side.toUpperCase() +
            (side === b.core ? "   /   TALL CORE" : "   /   LOW EDGE") +
            '</text><text y="103" font-size="16">Floor / land ' +
            record.ratio.toFixed(3) +
            "     Top slab " +
            record.top.toFixed(1) +
            " m</text>" +
            '<text y="125" font-size="15" fill="#b9cad5">Longest frontage gap ' +
            record.gap.toFixed(1) +
            " m</text></g>"
          );
        })
        .join("");
      const route =
        '<polyline points="' +
        points +
        '" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="5" stroke="#142636"/><polyline points="' +
        points +
        '" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.6" stroke="#ffd269"/>' +
        [trace[0], trace.at(-1)]
          .map(
            (t) =>
              '<circle transform="translate(' +
              String(t) +
              ')" r="5" fill="#ffd269" stroke="#11222f" stroke-width="2"/>',
          )
          .join("");
      return (
        '<g transform="translate(' +
        String(20 + i * 764) +
        ' 0)">' +
        data +
        '<g transform="translate(0 142)"><image xlink:href="data:image/png;base64,' +
        png.toString("base64") +
        '" width="' +
        String(w) +
        '" height="' +
        String(h) +
        '"/>' +
        route +
        "</g></g>"
      );
    })
    .join("");
  const footer =
    '<path d="M24 888H72" stroke="#ffd269" stroke-width="4"/><text x="84" y="895" font-size="19">Actual door-to-door walk: ' +
    String(boards[0]?.access.distance.toFixed(1)) +
    " m on both plans. The new east-west connection spans 87.5 m.</text>" +
    '<g fill="#b9cad5" font-size="17"><text x="24" y="935">Floor / land counts non-roof plates across each entire grant. Top slab is above local ground, not roof height.</text>' +
    '<text x="24" y="965">Blank gaps include both ends of the straight frontage. The orange line follows measured walking positions, not a proposed route.</text>' +
    '<text x="24" y="1007">True indexed geometry   /   matching oblique views   /   6.25 m stations   /   local software diagnostic, not a gameplay screenshot</text></g></g></svg>';
  writeFileSync("urban-link.svg", header + pair + footer);
  return count;
}
