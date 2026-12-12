import { hiddenSections } from "./signed-sections";
import { providerBatch } from "./raster-edges";
import { Ray } from "@babylonjs/core/Culling/ray";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import {
  siteSurfaceBehavior,
  type SiteBatch,
  type SitePoint,
  type SitePartRange,
} from "@scenurgy/settlement-pack";

/** @param batches - Live render membership. Parked and pending blocks are not
 * participants. @param eye - The actual local camera position. @param direction -
 * Unit sight axis. @param range - Query distance in metres.
 * @returns Nearest **opaque** indexed run, not the first paint layer. Inspect only
 * on explicit input. Reuse active typed buffers instead of retaining a second
 * signed map or rebuilding all contact data on every handoff. */
export function inspectResident(
  batches: ReadonlyMap<AbstractMesh, SiteBatch>,
  eye: SitePoint,
  direction: SitePoint,
  range: number,
): SitePartRange | null {
  if (![...eye, ...direction, range].every(Number.isFinite) || range <= 0 || range > 512)
    return null;
  const aim = new Vector3(...direction);
  if (aim.lengthSquared() <= 1e-20) return null;
  const ray = new Ray(new Vector3(...eye), aim.normalize(), range);
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3();
  let best: SitePartRange | null = null;
  for (const [mesh, draw] of batches) {
    if (mesh.isDisposed() || !mesh.isEnabled() || !mesh.isVisible || !(mesh.visibility > 0))
      continue;
    const bounds = mesh.getBoundingInfo().boundingBox;
    if (!ray.intersectsBoxMinMax(bounds.minimumWorld, bounds.maximumWorld)) continue;
    const hidden = hiddenSections(mesh, draw);
    const page = providerBatch(draw);
    const world = mesh.getWorldMatrix();
    const point = (index: number, to: Vector3) => {
      const k = 3 * Number(page.indices[index]);
      Vector3.TransformCoordinatesFromFloatsToRef(
        Number(page.positions[k]),
        Number(page.positions[k + 1]),
        Number(page.positions[k + 2]),
        world,
        to,
      );
    };
    for (const p of page.parts) {
      if (hidden?.(p) || !siteSurfaceBehavior(page.material, p.part).opaque) continue;
      for (let i = p.firstFace * 3, end = (p.firstFace + p.faceCount) * 3; i < end; i += 3) {
        point(i, a);
        point(i + 1, b);
        point(i + 2, c);
        const hit = ray.intersectsTriangle(a, b, c);
        if (hit && hit.distance >= 0.025 && hit.distance < ray.length) {
          best = p;
          ray.length = hit.distance;
        }
      }
    }
  }
  return best;
}
