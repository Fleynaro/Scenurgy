import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import { orbitPoint, projectOffset } from "./placement";
import type { PlannedBody } from "./placement";
import type { SpaceSystemRequest } from "./request";

/** Optional atlas annotation, never a collision proxy or a physical ring.
 * Sampling eccentric anomaly rather than time keeps a highly elliptical
 * trajectory from skipping over periapsis at the coarsest tessellation. */
export function orbitGuide(
  entry: PlannedBody,
  request: SpaceSystemRequest,
): GalleryMesh | undefined {
  const orbit = entry.body.orbit;
  if (!orbit || !request.showOrbits) return;
  const n = request.lod === "near" ? 192 : request.lod === "far" ? 48 : 96;
  const positions = new Float32Array(6 * n);
  const indices = new Uint16Array(6 * n);
  const { pivot } = entry;
  for (let i = 0; i < n; i++) {
    const eccentric = (i * 2 * Math.PI) / n;
    const mean = eccentric - (orbit.eccentricity ?? 0) * Math.sin(eccentric);
    const point = projectOffset(pivot, orbitPoint(orbit, (mean * 180) / Math.PI), request);
    // A radial strip remains coplanar under every allowed overview transform.
    // Thin, translucent, single sheet: Gallery renders both faces.
    for (let j = 0; j < 2; j++) {
      const k = j === 0 ? 0.997 : 1.003;
      positions[6 * i + 3 * j] = pivot[0] + k * (point[0] - pivot[0]);
      positions[6 * i + 3 * j + 1] = pivot[1] + k * (point[1] - pivot[1]);
      positions[6 * i + 3 * j + 2] = pivot[2] + k * (point[2] - pivot[2]);
    }
    const a = i * 2,
      b = ((i + 1) % n) * 2;
    indices.set([a, a + 1, b, b, a + 1, b + 1], i * 6);
  }
  const part = entry.body.id + ".orbit-guide";
  return {
    part,
    material: "orbit-guide",
    color: [0.42, 0.58, 0.73],
    opacity: 0.3,
    unlit: true,
    positions,
    indices,
    surfaces: [
      { part, slot: parseLocalId(part, "orbit"), firstIndex: 0, indexCount: indices.length },
    ],
  };
}
