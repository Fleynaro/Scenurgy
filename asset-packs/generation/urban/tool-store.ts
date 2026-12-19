import { makeBeveledBox } from "@scenurgy/base-pack";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import type { Provider, ResolveRequest } from "../contracts";
import { dice } from "../core/geometry";
import { assetResult, rejection } from "../resolver/assets";

type Colour = readonly [number, number, number];
const id = "urban.garden-tool-store";

/** A person-scale service shed for a private rear walk, not a second dwelling
 * or a garage. The long wall boards and pitched metal roof are actual native
 * stock; HD adds battens and latch/hinges, Far retains door and roof silhouette. */
export function toolStore(r: ResolveRequest) {
  const { width: w, depth: d, height: h } = r.params ?? {};
  if (
    r.context?.region !== "russia" ||
    (r.context?.era ?? "modern") !== "modern" ||
    r.classId !== "garden-tool-store" ||
    typeof w !== "number" ||
    typeof d !== "number" ||
    typeof h !== "number" ||
    !Number.isFinite(w + d + h) ||
    w < 1.6 ||
    w > 3.1 ||
    d < 1.5 ||
    d > 3.1 ||
    h < 1.8 ||
    h > 2.65
  )
    return rejection(
      r,
      "unsupported",
      "A modern Russian tool store needs a measured garden footprint.",
    );
  const tint = dice(r.seed, r.id + ":yard weather");
  const wooden = dice(r.seed, r.id + ":yard sheathing") < 0.63;
  const roof: Colour = wooden ? [0.36, 0.4, 0.41] : [0.42, 0.34, 0.29];
  const wall: Colour = wooden
    ? [0.46 + tint * 0.16, 0.33 + tint * 0.13, 0.22 + tint * 0.12]
    : [0.4, 0.48, 0.41];
  const outline: Colour = [wall[0] * 0.78, wall[1] * 0.77, wall[2] * 0.74];
  const gable = h - 0.23,
    slope = Math.atan(0.32 / d),
    side = d / 2;
  const meshes: GalleryMesh[] = [];
  function batch(
    name: string,
    stock: GalleryMesh["stock"],
    build: (
      box: (
        x: number,
        y: number,
        z: number,
        ww: number,
        hh: number,
        dd: number,
        colour: Colour,
        angle?: number,
      ) => void,
    ) => void,
  ) {
    const part = parseLocalId(name, "/tool-store"),
      positions: number[] = [],
      normals: number[] = [],
      indices: number[] = [],
      colors: number[] = [];
    build((x, y, z, ww, hh, dd, colour, angle = 0) => {
      const m = makeBeveledBox({
        id: part,
        slot: part,
        materialScale: 1,
        radius: 0,
        steps: 1,
        pose: { position: [x, y, z], rotation: [Math.sin(angle / 2), 0, 0, Math.cos(angle / 2)] },
        size: [ww, hh, dd],
      });
      const n = positions.length / 3;
      positions.push(...m.positions);
      normals.push(...m.normals);
      for (const i of m.indices) indices.push(i + n);
      for (let j = 0; j < m.positions.length; j += 3) colors.push(...colour, 1);
    });
    meshes.push({
      part,
      material: part,
      color: [1, 1, 1],
      positions: Float32Array.from(positions),
      normals: Float32Array.from(normals),
      ...(stock && { stock }),
      indices: Uint16Array.from(indices),
      colors: Float32Array.from(colors),
    });
  }
  batch("tool-plinth", "concrete", (box) =>
    box(0, 0.045, 0, w + 0.08, 0.09, d + 0.08, [0.41, 0.4, 0.36]),
  );
  batch("tool-walls", wooden ? "timber" : "metal", (box) => {
    // Upper stock follows the roof on both sidewalls rather than leaving
    // a bright gap under the dip of a tilted decorative rectangle.
    box(0, gable / 2 + 0.055, 0, w, gable - 0.08, d, wall);
    const step = d / 8;
    for (let st = 0; st < 8; st++) {
      const z = step * (st + 0.5) - side;
      const rise = 0.04 + ((st + 0.5) / 8) * 0.32;
      for (const hand of [-1, 1])
        box((hand * (w - 0.08)) / 2, gable + rise / 2 - 0.025, z, 0.085, rise, step + 0.003, wall);
    }
    box(0, gable + 0.135, side - 0.04, w, 0.36, 0.08, wall);
    box(0, gable - 0.005, -side + 0.047, w, 0.089, 0.09, wall);
    box(0, 0.92, side + 0.013, 0.91, 1.66, 0.08, outline);
    if (r.lod < 2) {
      const samples = Math.floor(w / (wooden ? 0.215 : 0.155));
      for (let n = 0; n < samples; n++) {
        const x = ((n + 0.5) * w) / samples - w / 2;
        if (Math.abs(x) < 0.51) continue;
        box(x, gable * 0.51, side + 0.008, 0.026, gable - 0.09, 0.019, outline);
      }
      for (const j of [-0.47, 0.47]) box(j, 0.96, side + 0.045, 0.074, 1.83, 0.07, wall);
      box(0, 1.89, side + 0.045, 1.0, 0.072, 0.07, wall);
    }
  });
  batch("tool-roof", "metal", (box) => {
    const y = gable + 0.206,
      len = (d + 0.26) / Math.cos(slope);
    box(0, y, 0, w + 0.21, 0.068, len, roof, -slope);
    if (r.lod < 2) {
      const bays = Math.floor((w + 0.17) / 0.235);
      for (let k = 1; k < bays; k++)
        box((k / bays - 0.5) * (w + 0.17), y + 0.036, 0, 0.027, 0.039, len - 0.035, roof, -slope);
    }
    if (r.lod === 0) box(0.31, 0.98, side + 0.086, 0.14, 0.045, 0.045, [0.21, 0.23, 0.22]);
  });
  return assetResult(
    r,
    id,
    { width: w, depth: d, height: h, cladding: wooden ? "boards" : "metal" },
    meshes,
    0,
    { x: 0, y: 0, z: 0 },
  );
}
export const toolStoreProvider: Provider = {
  id,
  classes: ["garden-tool-store"],
  eras: ["modern"],
  pinnedOnly: true,
  build: (r) => Promise.resolve(toolStore(r)),
};
