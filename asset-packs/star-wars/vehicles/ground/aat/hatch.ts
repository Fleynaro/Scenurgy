import { side, top } from "../../../shared/deck-vehicle/skin";
import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { local, type Kit } from "./shell";

/** Surveyed cap centre, fixed coaming top and transverse axle. Mount on
 * the forward land: nothing sweeps back across the two tall roof masts. */
export const centre = -5.15,
  land = 3.9683,
  pivot = local(0, 4.014, centre + 0.585);
const qualitySides = { eco: 16, standard: 32, high: 48, ultra: 64 };
/** @param m - Registered occurrence. @param quality - Local device budget.
 * The cap and the original circular land have already been emitted from
 * the source islands. Add only the missing interior wall, seal and fittings. */
export function access(m: Kit, quality: GalleryGeometryQuality) {
  const n = m.lod === 2 ? 12 : m.lod === 1 ? 16 : qualitySides[quality];
  const [x, y, z] = local(0, land, centre);
  const plane = top([x, y, z]);
  // The true cylindrical throat sits a little inside the faceted 490 mm
  // cut. Its inner radius leaves a clear 0.90 m inspection opening.
  m.partId("roof.rim.wall", "rim");
  m.ring("strut", plane, [0.453, 0.453, -0.225], [0.453, 0.453, -0.023], n);
  // The gasket's bevel bridges the stationary ring and the inset wall,
  // without inserting another circular disk in the clear throat.
  m.ring("joint", plane, [0.507, 0.507, -0.002], [0.468, 0.468, -0.002], n);
  m.ring("joint", plane, [0.468, 0.468, -0.002], [0.453, 0.453, -0.023], n);
  const underside = { ...plane, n: [0, -1, 0] as Vec3 };
  m.ring("strut", underside, [0.453, 0.453, 0.225], [0.517, 0.517, 0.225], n);
  // The visible underside nests above the seal. The 515 mm dome from
  // the survey owns this material stack, so every part moves on one axis.
  m.partId("roof.lid.seal", "seal");
  m.ring("joint", underside, [0.512, 0.512, -0.001], [0.427, 0.427, -0.001], n);
  m.partId("roof.lid.liner", "lining");
  m.disc("strut", underside, 0.428, -0.002, n);
  m.ring("dark", underside, [0.38, 0.38, 0.001], [0.34, 0.34, 0.001], n);
  m.partId("roof.hinge", "hinge");
  for (const k of [-1, 1]) {
    m.box(local(k * 0.183, 3.97, centre + 0.599), [0.077, 0.12, 0.122], "trim");
    const cap = side([k * 0.232, pivot[1], pivot[2]], k);
    m.disc("dark", cap, 0.045, 0, n);
    m.ring("gloss", cap, [0.045, 0.045, 0], [0.045, 0.045, -0.05], n);
  }
  m.partId("roof.lid.link", "hinge");
  m.box(local(0, 4.015, centre + 0.528), [0.266, 0.04, 0.126], "detail");
  const axis = side(pivot, 1);
  m.ring("strut", axis, [0.036, 0.036, -0.145], [0.036, 0.036, 0.145], n);
  if (m.lod === 2) return;
  m.partId("roof.lid.grip", "handle");
  for (const k of [-1, 1]) {
    m.box(local(k * 0.106, 4.102, centre - 0.29), [0.035, 0.091, 0.05], "trim");
    m.box(local(k * 0.083, 3.941, centre - 0.16), [0.022, 0.064, 0.035], "dark");
  }
  m.box(local(0, 4.144, centre - 0.29), [0.25, 0.036, 0.05], "strut");
  m.box(local(0, 3.91, centre - 0.16), [0.184, 0.021, 0.035], "gloss");
  if (m.lod === 1 || quality === "eco") return;
  // Twelve separate pickable studs belong to the moving lining. The
  // handle clears them by over 100 mm, even at its corner posts.
  for (let i = 0; i < 12; i++) {
    const angle = (i * Math.PI) / 6;
    const stud = {
      ...underside,
      o: local(0.36 * Math.cos(angle), land - 0.002, centre + 0.36 * Math.sin(angle)),
    };
    m.partId("roof.lid.stud" + String(i), "panel");
    m.disc("gloss", stud, 0.012, 0.004, n / 4);
    m.ring("strut", stud, [0.012, 0.012, -0.001], [0.012, 0.012, 0.004], n / 4);
  }
}
