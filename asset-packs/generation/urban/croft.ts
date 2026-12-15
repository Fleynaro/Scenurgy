import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { makeBeveledBox } from "@scenurgy/base-pack";
import { parseLocalId } from "@scenurgy/contracts";
import type { Provider, ResolveRequest } from "../contracts";
import { dice } from "../core/geometry";
import { assetResult, rejection } from "../resolver/assets";

type Colour = readonly [number, number, number];

/** @param r - The small cultivated rectangle, not the entire lease. A clear
 * side lane and a cross passage are physically outside even its broad bounds.
 * @returns Two-sided hurdles, walking furrows and raised herb rows. Neither
 * ownership nor the assembly changes if the orchard tree is on another page. */
function croft(r: ResolveRequest) {
  const { width: w, depth: d, side } = r.params ?? {};
  if (
    r.context?.era !== "medieval" ||
    r.context.tradition !== "timber-merchant" ||
    typeof w !== "number" ||
    typeof d !== "number" ||
    !Number.isFinite(w + d) ||
    w < 6.8 ||
    w > 10.7 ||
    d < 3.5 ||
    d > 4.7 ||
    (side !== 1 && side !== -1) ||
    Object.keys(r.params ?? {}).some((k) => !["width", "depth", "side"].includes(k))
  )
    return rejection(
      r,
      "unsupported",
      "Merchant gardens need a 6.8–10.7 m frontage, 3.5–4.7 m depth and the free side of the passage.",
    );
  const hand = side;
  const roll = (s: string) => dice(r.seed, "garden:" + s);
  const meshes: GalleryMesh[] = [];
  // A few role batches, not one draw per hurdle, post or plant. Individual
  // leaves and rails share the material and parent of their crop or screen.
  function batch(part: string, stock?: GalleryMesh["stock"]) {
    const xyz: number[] = [],
      normals: number[] = [],
      indices: number[] = [],
      colors: number[] = [];
    const id = parseLocalId(part, "/croft");
    function box(
      x: number,
      y: number,
      z: number,
      width: number,
      height: number,
      depth: number,
      tint: Colour,
    ) {
      const m = makeBeveledBox({
        id,
        slot: id,
        size: [width, height, depth],
        materialScale: 1,
        radius: 0,
        steps: 1,
        pose: { position: [x * hand, y, z], rotation: [0, 0, 0, 1] },
      });
      const begin = xyz.length / 3;
      xyz.push(...m.positions);
      normals.push(...m.normals);
      for (const ix of m.indices) indices.push(ix + begin);
      for (let j = 0; j < m.positions.length; j += 3) colors.push(...tint, 1);
    }
    function leaf(
      x: number,
      y: number,
      z: number,
      angle: number,
      length: number,
      height: number,
      tint: Colour,
    ) {
      // Two tapered sides meet at a raised centre vein. The leaves are
      // silhouettes at every zoom; there are no opaque impostor rectangles.
      const k = xyz.length / 3,
        dx = Math.cos(angle),
        dz = Math.sin(angle);
      const a = dx * length,
        b = dz * length;
      xyz.push(
        x,
        y,
        z,
        x + 0.44 * a - 0.32 * b,
        y + 0.56 * height,
        z + 0.44 * b + 0.32 * a,
        x + 0.52 * a,
        y + 0.82 * height,
        z + 0.52 * b,
        x + 0.44 * a + 0.32 * b,
        y + 0.56 * height,
        z + 0.44 * b - 0.32 * a,
        x + a,
        y + height,
        z + b,
      );
      const l = Math.hypot(height, length);
      for (let j = 0; j < 5; j++) {
        normals.push((-dx * height) / l, length / l, (-dz * height) / l);
        // A young inner vein and a worn outer blade differ in pigment,
        // not illumination. The batch carries linear vertex colour.
        const tone = (j === 0 ? 0.74 : j === 2 ? 1.16 : 0.96) + 0.14 * Math.sin(angle + z * 7);
        colors.push(tint[0] * tone, tint[1] * tone, tint[2] * tone, 1);
      }
      indices.push(k, k + 1, k + 2, k, k + 2, k + 3, k + 1, k + 4, k + 2, k + 2, k + 4, k + 3);
    }
    function close() {
      if (!indices.length) return;
      meshes.push({
        part: id,
        material: "croft:" + part,
        ...(stock && { stock, stockStrength: stock === "gravel" ? 0.46 : 0.72 }),
        color: [1, 1, 1],
        roughness: 0.93,
        positions: new Float32Array(xyz),
        normals: new Float32Array(normals),
        indices: new Uint16Array(indices),
        colors: new Float32Array(colors),
      });
    }
    return { box, leaf, close };
  }
  const rail = batch("split-rails", "timber"),
    bed = batch("furrows", "gravel"),
    herbs = batch("kitchen-herbs");
  const post: Colour = [0.137, 0.072, 0.031],
    board: Colour = [0.22, 0.134, 0.063];
  const snow = r.context.snow ?? 0,
    cold = snow > 0.6;
  const rear = -d / 2 + 0.09,
    wall = w / 2 - 0.1,
    height = 0.69 + roll("stake") * 0.24;
  // Leave the house side and gate side completely open. End posts are
  // counted once at their common corner. Never extend to the plot line.
  const frame = (back: boolean, w: number, d: number) => {
    const length = back ? w - 0.2 : d - 0.18;
    const count = Math.ceil(length / 1.74);
    for (let i = back ? 0 : 1; i <= count; i++) {
      const h = height + 0.07 + 0.13 * roll(String(back) + ":" + String(i));
      rail.box(
        back ? -wall + (i * length) / count : wall,
        h / 2,
        back ? rear : rear + (i * length) / count,
        0.111,
        h,
        0.111,
        post,
      );
    }
    const tiers = r.lod === 2 ? 1 : roll("rails") < 0.58 ? 2 : 3;
    for (let j = 0; j < tiers; j++) {
      const h = (height * (j + 1)) / tiers;
      rail.box(
        back ? 0 : wall - 0.083,
        h,
        back ? rear + 0.083 : 0,
        back ? length : 0.061,
        0.105,
        back ? 0.061 : length,
        board,
      );
    }
  };
  frame(true, w, d);
  frame(false, w, d);
  // The fruit tree roots remain in undisturbed soil at the far end. Four
  // metres for the crown plus a hand-width of clearance around the beds.
  const span = w - 4.48,
    count = Math.max(2, Math.floor(span / 1.28)),
    pitch = span / count;
  const length = d - 0.86;
  const growth = (1 - snow) * (r.context.plantCover ?? 1) * (r.context.urbanDetail ?? 1);
  for (let i = 0; i < count; i++) {
    const x = -w / 2 + 0.12 + pitch * (i + 0.5),
      width = pitch - 0.37;
    const high = 0.103 + 0.055 * roll("bank" + String(i));
    const loam = 0.83 + 0.34 * roll("turn:" + String(i));
    const soil: Colour = [0.102 * loam, 0.052 * loam, 0.022 * loam];
    bed.box(x, high / 2, 0.13, width, high, length, cold ? [0.78, 0.765, 0.72] : soil);
    if (r.lod < 2) {
      for (const edge of [-1, 1])
        rail.box(x + edge * (width / 2 + 0.027), 0.093, 0.13, 0.054, 0.186, length + 0.1, board);
      for (const end of [-1, 1])
        rail.box(x, 0.093, 0.13 + end * (length / 2 + 0.025), width, 0.186, 0.05, board);
    }
    if (!growth || r.lod === 2) continue;
    const rows = r.lod === 0 ? 2 : 1,
      stations = Math.floor(length / (r.lod === 0 ? 0.46 : 0.68));
    const warm = roll("green:" + String(i)) > 0.5;
    const tint: Colour = warm ? [0.061, 0.159, 0.018] : [0.032, 0.124, 0.044];
    for (let row = 0; row < rows; row++)
      for (let k = 0; k < stations; k++) {
        const u = roll([i, row, k].join(":"));
        if (u > growth) continue;
        const root = x + (row - (rows - 1) / 2) * width * 0.45;
        const z = 0.13 + length * ((k + 0.4 + 0.2 * u) / stations - 0.5);
        const petals = r.lod === 0 ? 5 : 3;
        for (let n = 0; n < petals; n++)
          herbs.leaf(
            root * side,
            high - 0.006,
            z,
            (Math.PI * 2 * (n + u)) / petals,
            Math.min(width * 0.23, 0.208),
            0.112 + 0.19 * u,
            tint,
          );
      }
  }
  rail.close();
  bed.close();
  herbs.close();
  return assetResult(
    r,
    "urban.croft",
    { width: w, depth: d, side, beds: count, stakeHeight: height },
    meshes,
    0,
    { x: 0, y: 0, z: 0 },
  );
}

export const croftProvider: Provider = {
  id: "urban.croft",
  eras: ["medieval"],
  classes: ["kitchen-garden"],
  build: (r) => Promise.resolve(croft(r)),
};
