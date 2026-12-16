import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { metricChart } from "../../../shared/metric-uv";
import { PalaceStoneAtlas } from "../../theed-palace/interiors/kit/materials";
import type { Finish } from "../identity";
import type { OriginalControls } from "./controls";

/** A periodic mineral field in mapped *physical* space. All layers are
 * pigment variation, never a sun direction, shadow, halo or light probe.
 * The live renderer still owns PBR response and derivative micrograin. */
function quarry(n: number) {
  const samples = new Float32Array(n * n);
  let state = 259;
  for (let i = 0; i < samples.length; i++) {
    state = Math.imul(state, 1664525) + 1013904223;
    samples[i] = (state >>> 0) / 2147483648 - 1;
  }
  const get = (x: number, y: number) => Number(samples[(y & (n - 1)) * n + (x & (n - 1))]);
  return (u: number, v: number, f: number) => {
    const x = u * f,
      y = v * f,
      i = Math.floor(x),
      j = Math.floor(y),
      a = x - i,
      b = y - j;
    const X = a * a * (3 - 2 * a),
      Y = b * b * (3 - 2 * b),
      k = (i + 1) & (f - 1),
      l = (j + 1) & (f - 1);
    return (
      (get(i, j) * (1 - X) + get(k, j) * X) * (1 - Y) + (get(i, l) * (1 - X) + get(k, l) * X) * Y
    );
  };
}
/** The inspection kit reuses the palace vein family on columns. Terrace
 * paving and the exterior ashlar need larger tile joints and fossil pockets.
 * Every draw receives one chart; no allocations per block or per window. */
export function architectureFinish(c: OriginalControls) {
  const stone = new PalaceStoneAtlas();
  return (key: Finish, m: GalleryMesh): GalleryMesh => {
    const lod = c.lod === 0 ? 0 : 1;
    if (!m.normals || c.lod === 2 || !c.grit) return m;
    if (key === "column") {
      const slab = stone.slab("vein", m.color, c.grit * 0.76, 47, lod);
      return {
        ...m,
        color: slab.color,
        surfaceMap: { ...slab.pixels, uv: metricChart(m.positions, m.normals, 4.5) },
      };
    }
    if (key !== "wall" && key !== "paving") return m;
    const flag = key === "paving",
      n = 512 >> lod,
      rows = flag ? 6 : 12,
      cols = flag ? 6 : 5;
    const field = quarry(256);
    const rgba = new Uint8Array(n * n * 4);
    const gain = c.grit;
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n,
          v = (j + 0.5) / n;
        const broad = field(u, v, 4),
          banding = field(u, v, 16);
        const grain = field(u, v, 128),
          fine = field(u, v, 64);
        const cutY = v * rows + 0.016 * grain,
          row = Math.floor(cutY);
        const cutX = u * cols + 0.013 * fine + (row % 2 === 0 || flag ? 0 : 0.5);
        const col = Math.floor(cutX);
        const dy = Math.abs(cutY - row - 0.5),
          dx = Math.abs(cutX - col - 0.5);
        const seam = Math.min((0.5 - dy) / rows, (0.5 - dx) / cols);
        const mortar = Math.max(0, 1 - n * seam * 0.9);
        const hue = Math.sin(174.13 * ((col + cols) % cols) + 119.23 * ((row + rows) % rows));
        const s =
          1 +
          gain *
            (0.084 * broad +
              0.042 * banding +
              0.054 * fine +
              0.033 * grain +
              0.06 * hue -
              (flag ? 0.29 : 0.24) * mortar);
        const calcite = Math.max(0, 0.41 - Math.abs(5 * banding + 3 * broad + fine * 0.7)) * 0.14;
        const tint = flag
          ? [s + 0.01 * hue, s, s + 0.02 * broad]
          : [s, s + 0.023 * hue, s + 0.04 * hue];
        const offset = (j * n + i) * 4;
        for (let k = 0; k < 3; k++)
          rgba[offset + k] = 255 * Math.min(1, 0.89 * (Number(tint[k]) + gain * calcite));
        rgba[offset + 3] = 255;
      }
    const channel = (x: number) => Math.min(1, x / 0.89);
    return {
      ...m,
      color: [channel(m.color[0]), channel(m.color[1]), channel(m.color[2])],
      surfaceMap: {
        width: n,
        height: n,
        rgba,
        repeatV: true,
        grain: gain,
        uv: metricChart(m.positions, m.normals, flag ? 5.16 : 5.88),
      },
    };
  };
}
