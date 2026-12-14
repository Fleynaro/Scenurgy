import type { SiteMaterial, SitePoint } from "../../builders/site/stream";
import type { SitePlan } from "../../site/model";
import { cell } from "../../site/lattice";
import {
  deckChamfer,
  roadClearance,
  roadSection,
  roadSurface,
  type RoadSectionProfile,
} from "../../site/road-profile";
import { ensure } from "../site/survey";

export interface Panel {
  readonly part: "path" | "bridge-deck";
  readonly material: SiteMaterial;
  readonly corners: readonly SitePoint[];
}

/** Independent running-surface contract, not a second mesher. Enumerate only the
 * required upward caps and split strips, in metres. Side walls, paint, plants,
 * railings and the rest of the scene cannot witness a missing walking face.
 * @param plan - Measured single-level stations. @param route - Simple ordered walk.
 * @param profile - Pinned running-surface section, not a property read from the mesh.
 * @param emit - Consumer of a mandatory oriented fan. */
export function panels(
  plan: SitePlan,
  route: readonly number[],
  profile: RoadSectionProfile | undefined,
  emit: (panel: Panel) => void,
) {
  const step = plan.cellSize,
    { pathHalf, deckHalf } = roadSection(step);
  for (const [j, i] of route.entries()) {
    const tile = plan.tiles[i];
    ensure(tile?.road);
    const [x, z] = cell(i, plan.size),
      cx = (x + 0.5 - plan.size / 2) * step,
      cz = (z + 0.5 - plan.size / 2) * step;
    const h = tile.bridge ? deckHalf : pathHalf,
      y = roadSurface(tile.y, tile.bridge);
    const fan = (...corners: SitePoint[]) => {
      emit({
        corners,
        part: tile.bridge ? "bridge-deck" : "path",
        material: tile.bridge
          ? plan.style.period > 0.6
            ? "metal"
            : "wood"
          : plan.style.period > 0.39
            ? "stone"
            : "earth",
      });
    };
    const cap = (u: number, v: number): SitePoint => [cx + u, y, cz + v];
    if (tile.bridge) {
      // The slab is chamfered rather than a square. A full-width rectangle
      // with holes at the intermediate corners is not the certified cap.
      const b = h - deckChamfer(h, profile);
      // For a convex cap the narrowest transverse section is at the rim.
      // Check both ends on each axis in the same binary32 coordinates the
      // two independent indexed streams must exhibit, not just nominal h.
      if (profile === "clear-rim/v1")
        for (const centre of [cx, cz])
          ensure(
            centre - Math.fround(centre - b) >= roadClearance &&
              Math.fround(centre + b) - centre >= roadClearance,
            "RejectedAssignment",
          );
      fan(
        cap(-h, -b),
        cap(-h, b),
        cap(-b, h),
        cap(b, h),
        cap(h, b),
        cap(h, -b),
        cap(b, -h),
        cap(-b, -h),
      );
    } else fan(cap(-h, -h), cap(-h, h), cap(h, h), cap(h, -h));

    for (const peer of [route[j - 1], route[j + 1]]) {
      if (peer === undefined) continue;
      const other = plan.tiles[peer];
      ensure(other?.road);
      const [px, pz] = cell(peer, plan.size),
        dx = px - x,
        dz = pz - z;
      ensure(Math.abs(dx) + Math.abs(dz) === 1);
      const k = other.bridge ? deckHalf : pathHalf,
        rise = roadSurface(other.y, other.bridge) - y;
      const theta = Math.atan2(dx, dz),
        c = Math.cos(theta),
        s = Math.sin(theta);
      // Measure *both* half arms at every join. They may have different rim
      // widths. Their seam is halfway between stations, not between rims.
      const point = (lateral: number, v: number): SitePoint => {
        const r = (v - h) / (step - h - k),
          u = lateral * (1 + r * (k / h - 1));
        return [cx + u * c + v * s, y + rise * r, cz - u * s + v * c];
      };
      for (const l of [-h, 0]) {
        const r = l + h;
        fan(point(l, h), point(l, step / 2), point(r, step / 2), point(r, h));
      }
    }
  }
}
