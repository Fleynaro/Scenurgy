import { Ray } from "@babylonjs/core/Culling/ray";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Scene } from "@babylonjs/core/scene";
import type { restoreCrossing } from "../../apps/client/crossing/generation";
import type { CrossingRenderLayer, CrossingRenderLease } from "../../apps/client/crossing/render";
import type { CrossingFrame } from "./crossing-review-camera";

type Crossing = NonNullable<Awaited<ReturnType<typeof restoreCrossing>>>;
const layers = ["land", "river", "west", "bridge", "east"] as const;
type Part = { readonly id: string; readonly firstIndex: number; readonly indexCount: number };

/** Confirm what the native meshes retained, not merely what the adapter promised to upload.
 * @param value - Committed cold geometry. @param lease - Actual five Babylon meshes.
 * @returns True only for a byte-equivalent XYZ/normal stream, a full invertible permutation of
 * every oriented triangle and the expected native material on every original surface. */
export function exactCrossingUpload(value: Crossing, lease: CrossingRenderLease): boolean {
  const { site, deck } = value;
  const sources = {
    land: site.tile.geometry,
    river: site.water,
    west: site.west.geometry,
    bridge: deck.geometry,
    east: site.east.geometry,
  };
  return layers.every((layer) => {
    const src = sources[layer],
      mesh = lease.meshes[layer],
      native = mesh.getIndices();
    const same = (expected: Float32Array, read: ArrayLike<number> | null) =>
      read !== null &&
      read.length === expected.length &&
      expected.every((v, i) => Object.is(v, read[i]));
    if (
      !same(src.positions, mesh.getVerticesData("position")) ||
      !same(src.normals, mesh.getVerticesData("normal")) ||
      native === null ||
      native.length !== src.indices.length
    )
      return false;
    const seen = new Set<number>();
    for (const sub of mesh.subMeshes) {
      for (let i = sub.indexStart; i < sub.indexStart + sub.indexCount; i += 3) {
        const face = lease.sourceFaceAt(layer, i / 3);
        if (face === undefined || seen.has(face)) return false;
        seen.add(face);
        for (let j = 0; j < 3; j++) if (native[i + j] !== src.indices[3 * face + j]) return false;
        const expected =
          "surfaces" in src
            ? src.surfaces.find(
                (p) => p.firstIndex <= 3 * face && 3 * face < p.firstIndex + p.indexCount,
              )?.slot
            : "water";
        if (!expected || sub.getMaterial()?.name !== "crossing:" + expected) return false;
      }
    }
    return seen.size === src.indices.length / 3;
  });
}

/** Probe the nearest actual geometry on both faces of each seam, across the promised passage,
 * not just a decorative centre line. River and bank controls use the same native pick.
 * These are independent visual observations, not a substitute for swept-volume collision tests.
 * @param scene - Rendered native scene. @param lease - Handles for owner/part attribution.
 * @param value - Cold materials and provider part-index tables.
 * @param frame - Measured deck placement.
 * @returns Native first contacts, with mesh-layer, picked source part and frame-space coordinates. */
export function readCrossingPicks(
  scene: Scene,
  lease: CrossingRenderLease,
  value: Crossing,
  frame: CrossingFrame,
) {
  const { floor, westX, eastX, centerZ } = frame,
    { site, deck } = value;
  const owners: Record<CrossingRenderLayer, readonly Part[]> = {
    land: [],
    river: [],
    west: site.west.parts,
    bridge: deck.parts,
    east: site.east.parts,
  };
  const pick = (from: Vector3, direction: Vector3, length: number, owner?: CrossingRenderLayer) => {
    const hit = scene.pickWithRay(
      new Ray(from, direction, length),
      owner === undefined ? undefined : (m) => m === lease.meshes[owner],
    );
    if (!hit?.hit || !hit.pickedPoint)
      throw Error("Native crossing probe missed: " + from.toString());
    const layer = layers.find((k) => hit.pickedMesh === lease.meshes[k]);
    if (layer === undefined) throw Error("Unowned native crossing pick");
    const face = lease.sourceFaceAt(layer, hit.faceId);
    if (face === undefined) throw Error("Picked triangle has no source");
    const part = owners[layer].find(
      (p) => p.firstIndex <= 3 * face && 3 * face < p.firstIndex + p.indexCount,
    );
    const p = hit.pickedPoint;
    return { layer, part: part?.id ?? null, x: p.x, y: p.y, z: p.z };
  };
  const down = (x: number, z: number, y = floor + 4) =>
    pick(new Vector3(x, y, z), new Vector3(0, -1, 0), 32);
  const mid = (westX + eastX) / 2,
    delta = 1 / 32;
  const stations = [
    westX - 0.75,
    westX - delta,
    westX + delta,
    (westX + mid) / 2,
    mid,
    (mid + eastX) / 2,
    eastX - delta,
    eastX + delta,
    eastX + 2.25,
  ];
  const path = stations.map((x) => [-1.25, 0, 1.25].map((dz) => down(x, centerZ + dz)));
  // Seeing water from above along the centre of a rendered bridge would be a hole. Enter BELOW
  // its lowest cross-tie first; from above, the identical XZ must have hit the deck instead.
  const under = down(mid, centerZ, floor - 1),
    open = down(mid, centerZ + 3.5);
  const bed = down(mid, centerZ + 3.5, open.y - 0.05);
  const dry = [
    down(site.wet.minXmm / 1000 - 0.75, centerZ + 3.5),
    down(site.wet.maxXmm / 1000 + 0.75, centerZ + 3.5),
  ];
  // The two end seats are embedded in dry terrain; explicitly isolate the structural mesh for
  // these two attribution controls. They do NOT claim the buried masonry is visible to a player.
  const seat = (dx: number) =>
    pick(new Vector3(mid, floor - 0.875, centerZ), new Vector3(dx, 0, 0), 32, "bridge");
  return { path, under, open, bed, dry, buriedSeats: [seat(-1), seat(1)] };
}
