import type { SitePoint } from "./stream";

/** @param source - Read-only indices in the original tree's unit frame.
 * @param points - Transformed tree already in local survey metres.
 * @param normals - Inverse-transpose directions, including the local lift.
 * @returns The same faces and part ranges with the TreeMesh front-face rule
 * evaluated in FINAL coordinates. Smooth normals cross sector boundaries;
 * winding against their sum before a non-uniform stretch is not equivalent.
 * Never mutate the source batch; the optical path and the contact observer
 * both consume the same loop. Preserve the existing indices if no face flips. */
export function fittedWinding(
  source: Uint16Array | Uint32Array,
  points: readonly SitePoint[],
  normals: readonly SitePoint[],
) {
  let ordered = source;
  for (let i = 0; i < source.length; i += 3) {
    const ia = Number(source[i]),
      ib = Number(source[i + 1]),
      ic = Number(source[i + 2]);
    const a = points[ia],
      b = points[ib],
      c = points[ic],
      u = normals[ia],
      v = normals[ib],
      w = normals[ic];
    if (!a || !b || !c || !u || !v || !w) throw Error("Missing directional leaf or limb");
    const x = b[0] - a[0],
      y = b[1] - a[1],
      z = b[2] - a[2];
    const dx = c[0] - a[0],
      dy = c[1] - a[1],
      dz = c[2] - a[2];
    const orientation =
      (y * dz - z * dy) * (u[0] + v[0] + w[0]) +
      (z * dx - x * dz) * (u[1] + v[1] + w[1]) +
      (x * dy - y * dx) * (u[2] + v[2] + w[2]);
    if (orientation < 0) {
      if (ordered === source) ordered = source.slice();
      ordered[i + 1] = ic;
      ordered[i + 2] = ib;
    }
  }
  return ordered;
}
