import { makeBeveledBox } from "@scenurgy/base-pack";
import { parseLocalId } from "@scenurgy/contracts";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Provider, ResolveRequest } from "../contracts";
import { assetResult, rejection } from "../resolver/assets";

/** The landing sits one shallow step higher than the surrounding pavers.
 * Keep both at a common grade along a street, even across different LODs. */
// 8 cm finished roadway above soil + 15 cm native Roads sidewalk.
export const pavementRise = 0.23;

/** @param r - Public footprint and finish context.
 * @returns Native graded kerb and paving courses. They are disjoint strips
 * of the same bearing plane, never a floating decal on the carriageway. */
function forecourt(r: ResolveRequest) {
  const { width, depth, rise } = r.params ?? {};
  if (
    Object.keys(r.params ?? {}).some((k) => !["width", "depth", "rise"].includes(k)) ||
    typeof width !== "number" ||
    typeof depth !== "number" ||
    typeof rise !== "number" ||
    !Number.isFinite(width + depth + rise) ||
    width < 1 ||
    width > 60 ||
    depth < 1 ||
    depth > 45 ||
    rise < 0.05 ||
    rise > 0.25
  )
    return rejection(
      r,
      "unsupported",
      "Public paving needs a finite 1–60 m by 1–45 m footprint and 5–25 cm rise",
    );
  const historic = r.context?.era === "medieval";
  const widthOfKerb = historic ? 0.22 : 0.28;
  const meshes: GalleryMesh[] = [];
  const courses = r.lod === 2 ? 1 : Math.min(8, Math.max(1, Math.round(width / 3.5)));
  function strip(
    name: string,
    size: readonly [number, number, number],
    x: number,
    z: number,
    colour: readonly [number, number, number],
    kerb: boolean,
  ) {
    const id = parseLocalId(name, "/paving");
    const block = makeBeveledBox({
      id,
      slot: id,
      size,
      materialScale: 1,
      radius: r.lod === 2 ? 0 : 0.012,
      steps: 1,
      pose: { position: [x, size[1] * 0.5, z], rotation: [0, 0, 0, 1] },
    });
    meshes.push({
      part: id,
      material: kerb ? "paving-edge" : "paving",
      stock: kerb ? "stone" : historic ? "ashlar" : "paving",
      color: colour,
      metallic: 0.01,
      roughness: kerb ? 0.75 : 0.88,
      positions: block.positions,
      normals: block.normals,
      indices: block.indices,
      surfaces: block.surfaces.map((s) => ({ ...s, part: id })),
    });
  }
  const pitch = width / courses;
  for (let i = 0; i < courses; i++) {
    strip(
      "flag" + String(i),
      [pitch, rise, depth - widthOfKerb],
      (i + 0.5) * pitch - width * 0.5,
      -widthOfKerb * 0.5,
      historic ? [0.65, 0.57, 0.44] : [0.59, 0.605, 0.606],
      false,
    );
  }
  strip(
    "kerb",
    [width, rise, widthOfKerb],
    0,
    (depth - widthOfKerb) * 0.5,
    historic ? [0.42, 0.39, 0.33] : [0.36, 0.39, 0.4],
    true,
  );
  return assetResult(r, "base.public-paving", { width, depth, rise }, meshes, 0, {
    x: 0,
    y: 0,
    z: 0,
  });
}
export const pavingProvider: Provider = {
  id: "base.public-paving",
  classes: ["public-paving"],
  build: (r) => Promise.resolve(forecourt(r)),
};
