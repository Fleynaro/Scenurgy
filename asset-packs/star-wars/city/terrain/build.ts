import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { survey, type TerrainRequest } from "./survey";
import { planTerraces } from "./terraces";
import { fabricate } from "./fabricate";

/** @param meshes - Worker-local emitted triangles, already rounded to float32.
 * @param x - East. @param z - North.
 * @returns Highest upward-facing point, including sloping crossings and
 * removable roof plant. This is a mesh probe for preview placement, not
 * collision evidence. Vertical faces have zero XZ area and are skipped. */
function upperSurface(meshes: readonly GalleryMesh[], x: number, z: number): number | undefined {
  let best = -Infinity;
  // At 30 km the local vertex format can displace a point by ~1 mm. This
  // small plan tolerance includes mathematically shared edges at that limit.
  const tol = 0.0015;
  for (const { positions: p, indices: t } of meshes) {
    for (let i = 0; i < t.length; i += 3) {
      const a = (t[i] ?? 0) * 3,
        b = (t[i + 1] ?? 0) * 3,
        c = (t[i + 2] ?? 0) * 3;
      const ax = p[a] ?? 0,
        az = p[a + 2] ?? 0;
      const bx = p[b] ?? 0,
        bz = p[b + 2] ?? 0,
        cx = p[c] ?? 0,
        cz = p[c + 2] ?? 0;
      if (
        x < Math.min(ax, bx, cx) - tol ||
        x > Math.max(ax, bx, cx) + tol ||
        z < Math.min(az, bz, cz) - tol ||
        z > Math.max(az, bz, cz) + tol
      )
        continue;
      // +Y normal corresponds to negative signed area on the XZ drawing.
      const det = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
      if (det >= 0) continue;
      const u = ((x - ax) * (cz - az) - (z - az) * (cx - ax)) / det;
      const v = ((z - az) * (bx - ax) - (x - ax) * (bz - az)) / det;
      // Convert the distance tolerance into the corresponding area fraction.
      if (
        u * det > tol * Math.hypot(cx - ax, cz - az) ||
        v * det > tol * Math.hypot(bx - ax, bz - az) ||
        (1 - u - v) * det > tol * Math.hypot(cx - bx, cz - bz)
      )
        continue;
      const s = Math.max(0, u),
        r = Math.max(0, v),
        q = Math.max(0, 1 - u - v);
      best = Math.max(
        best,
        (q * (p[a + 1] ?? 0) + s * (p[b + 1] ?? 0) + r * (p[c + 1] ?? 0)) / (q + s + r),
      );
    }
  }
  return Number.isFinite(best) ? best : undefined;
}

/** Compile one static urban ground plate. The caller owns the tower recipes,
 * time and sky, and sends only meshes to the browser. Placement queries are
 * worker-local; keep the ID map for O(1) mounts rather than sampling a grid.
 * @param request - Optional terrain bricks plus explicitly reserved plazas.
 * @returns Reusable terrain model, independent of World and building IDs. */
export function buildCityTerrain(request: TerrainRequest) {
  const input = survey(request);
  const plan = planTerraces(input);
  const meshes = fabricate(input, plan);
  const byId = new Map(input.pads.map((p) => [p.id, p]));
  return {
    meshes,
    pads: input.pads,
    spans: plan.spans,
    terraces: plan.decks,
    padById: (id: string) => byId.get(id),
    heightAt: (x: number, z: number) =>
      Math.abs(x) > input.x || Math.abs(z) > input.z ? undefined : upperSurface(meshes, x, z),
  };
}
