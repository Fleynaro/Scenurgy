import type { FractureDelta, FractureHit } from "@scenurgy/asset-runtime";
import type { FractureRecipe, GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { supportSurvey, type Bearing } from "./bearing";

/** Worker to viewer only. The geometry session remains entirely body-local. */
export interface BodyResponse {
  /** Centre of surviving stock in original model coordinates. */
  readonly centre: Vec3;
  /** Change of centre velocity in local model units per second. */
  readonly velocity: Vec3;
  /** Change of angular velocity in local radians per second. */
  readonly spin: Vec3;
  /** Contact planes of the remaining surface, only for a supported stage. */
  readonly bearing?: Bearing;
}

/** @param a - Already admitted stream. @param i - Required coordinate or index.
 * @returns Its value. Never invent a vertex at zero if given a malformed draw. */
function read(a: ArrayLike<number>, i: number) {
  const value = a[i];
  if (value === undefined) throw RangeError("Missing stock coordinate");
  return value;
}

/** @param recipe - Builder thickness, not a density or physical mass.
 * @param stock - Admitted original draws including any concealed structure.
 * @param supported - The installed display has a horizontal receiver.
 * @returns A worker-local cache of four mass scalars per original draw. A shared
 * lining is new visual surface, not newly created weight. Neither it nor
 * the background may move the pivot. No vertex work in the render loop. */
export function bodyBalance(
  recipe: FractureRecipe,
  stock: readonly GalleryMesh[],
  supported = false,
) {
  // An anchored presentation never allocates the mass survey or responds
  // with whole-model drift. Released pieces still carry their own motion.
  if (recipe.body === "anchored") return () => undefined;
  const survey = supported ? supportSurvey(stock) : undefined;
  const { scale } = recipe;
  // Thin open sheets must still have inertia in the preview. Normalize by
  // span so uniformly resizing an asset preserves its apparent motion.
  const gauges = new Map(
    recipe.components.map((c) => [c.part, Math.max(0.0001, c.thickness / scale)]),
  );

  /** @param mesh - A single batch, possibly with multiple physical owners.
   * @returns Relative plate weight and its first moments. Integrating actual
   * triangle area avoids giving finely tessellated trim undue leverage. */
  function weigh(mesh: GalleryMesh) {
    const result = { weight: 0, x: 0, y: 0, z: 0 };
    if (mesh.background) return result;
    const { positions: p, indices: ids } = mesh;
    for (const range of mesh.surfaces ?? [
      { part: mesh.part, firstIndex: 0, indexCount: ids.length },
    ]) {
      const thickness = gauges.get(range.part);
      if (!thickness) continue;
      const factor = thickness / (2 * scale * scale);
      for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i += 3) {
        const a = read(ids, i) * 3,
          b = read(ids, i + 1) * 3,
          c = read(ids, i + 2) * 3;
        const x = read(p, a),
          y = read(p, a + 1),
          z = read(p, a + 2);
        const u = read(p, b) - x,
          v = read(p, b + 1) - y,
          w = read(p, b + 2) - z;
        const U = read(p, c) - x,
          V = read(p, c + 1) - y,
          W = read(p, c + 2) - z;
        const weight = factor * Math.hypot(v * W - w * V, w * U - u * W, u * V - v * U);
        result.weight += weight;
        result.x += weight * (x + (u + U) / 3);
        result.y += weight * (y + (v + V) / 3);
        result.z += weight * (z + (w + W) / 3);
      }
    }
    return result;
  }
  const batches = stock.map(weigh);

  /** @param delta - Accepted local revision, before any resident map stripping.
   * @param hit - Contact in that same frame. @param power - Unitless strength.
   * @returns Only a displayed response, never a rigid-body simulation. */
  return (delta: FractureDelta, hit: FractureHit, power: number): BodyResponse | undefined => {
    if (!delta.changed.length) return;
    for (const { mesh, index } of delta.changed)
      if (index < batches.length) batches[index] = weigh(mesh);
    const bearing = survey?.(delta.changed);
    let mass = 0,
      x = 0,
      y = 0,
      z = 0;
    for (const batch of batches) {
      mass += batch.weight;
      x += batch.x;
      y += batch.y;
      z += batch.z;
    }
    if (!(mass > 0 && power > 0)) return;
    const centre: Vec3 = [x / mass, y / mass, z / mass];
    // The pick normal points back towards the viewer. Soften the inverse
    // weight near zero to prevent a surviving sliver crossing the frame.
    const speed = (-0.044 * delta.radius * power) / (0.65 + mass / 0.015);
    let vx = hit.normal[0] * speed,
      vy = hit.normal[1] * speed,
      vz = hit.normal[2] * speed;
    // Only real detached assemblies exchange momentum with the remainder.
    // The spark/chip count is a presentation budget, not a mass estimate.
    for (const section of delta.detached ?? []) {
      let released = 0;
      for (const [i, mesh] of section.meshes.entries()) {
        const source = section.sources[i];
        if (source !== undefined && source < batches.length) released += weigh(mesh).weight;
      }
      const ratio = released / Math.max(mass, 0.0001);
      vx -= ratio * section.velocity[0];
      vy -= ratio * section.velocity[1];
      vz -= ratio * section.velocity[2];
    }
    // Lever arm × response, using one span-relative scalar inertia. An axial
    // contact through the centre must not invent a preferred axis of spin.
    const a = hit.point[0] - centre[0],
      b = hit.point[1] - centre[1],
      c = hit.point[2] - centre[2];
    const k = 6 / (scale * scale);
    return {
      ...(bearing && { bearing }),
      centre,
      velocity: [vx, vy, vz],
      spin: [(b * vz - c * vy) * k, (c * vx - a * vz) * k, (a * vy - b * vx) * k],
    };
  };
}
