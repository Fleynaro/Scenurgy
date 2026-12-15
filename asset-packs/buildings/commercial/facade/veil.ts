import type { V } from "../../houses/draft";
import { grid } from "./glazing";
import type { Elevation, Opening } from "./wall";

/**
 * @param wall - Floor-relative frame with its outside skin at depth zero.
 * @param cut - One existing window, never a door or bridge mouth.
 * @param index - Order in the floor sweep.
 * @param owner - Glazing unit or shared compact carrier.
 * @returns Whether this window uses sculpted reveals instead of louvers.
 *
 * Four sloping planes span between an outer rectangular flange and a raised
 * oculus. This is a perforated screen, not an opaque mural. Align it with the
 * real window grid; no detached new mesh or collision body for each facet.
 */
export function veil(wall: Elevation, cut: Opening, index: number, owner: string): boolean {
  const { edge, p, d } = wall;
  if (!p.galleryVeil || !edge.floor) return false;
  const { modules, step, pier } = grid(cut, wall.compact);
  const a = (step - pier) / 2;
  const b = (cut.head - cut.sill) / 2;
  const y = (cut.sill + cut.head) / 2;
  const outward: V = [Math.sin(wall.yaw), 0, Math.cos(wall.yaw)];
  // The aperture leaves at least 14% of a half-bay around all four edges,
  // even after the wavy offset. Relative dimensions also fit short bevels.
  const fraction = 0.79 - 0.38 * p.galleryVeil;
  const reach = Math.min(a, b, 0.12 + 0.34 * p.galleryVeil);
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ] as const;
  for (let i = 0; i < modules; i++) {
    const u = cut.u + (i - (modules - 1) / 2) * step;
    const drift = 0.07 * Math.sin(u * 0.43 + edge.floor * 0.87);
    const key = owner + ".veil" + String(index) + (wall.compact ? "" : "." + String(i));
    const rim = corners.map(([x, v]) => wall.at(u + a * x, y + b * v, 0));
    const lip = corners.map(([x, v]) =>
      wall.at(u + a * (x * fraction + drift), y + b * (v * fraction - drift), reach),
    );
    // The lip and flange are parallel lines on each side. At Near fold a
    // short dark return into the reveal for a physical edge seen obliquely.
    const back =
      d.level === 0
        ? corners.map(([x, v]) =>
            wall.at(u + a * (x * fraction + drift), y + b * (v * fraction - drift), reach * 0.62),
          )
        : [];
    for (const [j, [x, v]] of corners.entries()) {
      const k = (j + 1) % 4;
      d.face(
        key,
        "SunScreen",
        "trim",
        outward,
        [rim[j] as V, rim[k] as V, lip[k] as V, lip[j] as V],
        { parent: owner },
      );
      if (!back.length) continue;
      const inward: V =
        j % 2 === 0 ? [0, -v, 0] : [-x * Math.cos(wall.yaw), 0, x * Math.sin(wall.yaw)];
      d.face(
        key,
        "SunScreen",
        "dark",
        inward,
        [lip[j] as V, lip[k] as V, back[k] as V, back[j] as V],
        { parent: owner },
      );
    }
  }
  return true;
}
