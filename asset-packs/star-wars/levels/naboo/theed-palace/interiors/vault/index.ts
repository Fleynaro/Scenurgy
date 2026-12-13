import { type PalaceKit } from "../kit/stock";
import type { InteriorControls } from "../controls";
import type { Vec3 } from "@scenurgy/contracts";

/** Two intersecting parabolic barrels share an analytic lower spring line.
 * @returns Intrados height at a wall-relative X,Z point. The shoulders dip
 * at corner spandrels; the long axis never has a hole between bays. */
export function vaultHeight(c: InteriorControls, x: number, z: number) {
  const u = Math.min(1, Math.abs((2 * x) / c.width));
  const along = (z / c.depth + 0.5) * c.bays;
  const v = Math.abs(2 * (along - Math.floor(along)) - 1);
  return c.height + c.crown * (1 - u * u) * (0.66 + 0.34 * (1 - v * v));
}
/** @param k - Roof chart. A fixed collision sampling follows the actual
 * crown. Raised ribs below it are cosmetic; closing walls fill each end. */
export function appendPalaceVault(k: PalaceKit) {
  const c = k.c,
    X = c.width / 2,
    Z = c.depth / 2,
    n = c.crown ? 20 : 2,
    m = c.crown ? 6 : 1,
    d = c.depth / c.bays;
  const roof = (i: number, z: number, dy = 0): Vec3 => {
    const x = -X + (c.width * i) / n;
    return [x, vaultHeight(c, x, z) + dy, z];
  };
  for (let bay = 0; bay < c.bays; bay++) {
    const start = -Z + bay * d;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        const z = start + (d * j) / m,
          z1 = start + (d * (j + 1)) / m;
        // Curved tensor-product patches are triangulated explicitly: unequal
        // corner heights would give a twisted quad an incorrect shared normal.
        const a = roof(i, z),
          b = roof(i + 1, z),
          e = roof(i + 1, z1),
          f = roof(i, z1);
        k.face("vault." + String(bay), "vault", "vault", a, b, e, undefined, true);
        k.face("vault." + String(bay), "vault", "vault", a, e, f, undefined, true);
      }
    if (c.ribs && k.lod !== 2)
      for (let i = 0; i < n; i++) {
        const rise = -0.11 * c.ribs;
        k.face(
          "vault.rib." + String(bay),
          "rib",
          c.crown ? "edge" : "dark",
          roof(i, start, rise),
          roof(i + 1, start, rise),
          roof(i + 1, start + 0.087, rise),
          roof(i, start + 0.087, rise),
        );
        k.face(
          "vault.bead." + String(bay),
          "springer",
          "field",
          roof(i, start + 0.087, rise),
          roof(i + 1, start + 0.087, rise),
          roof(i + 1, start + 0.087),
          roof(i, start + 0.087),
        );
      }
  }
  if (!c.crown) return;
  for (const s of [-1, 1])
    for (let i = 0; i < n; i++) {
      const z = s * Z,
        a = roof(i, z),
        b = roof(i + 1, z),
        u: Vec3 = [a[0], c.height, z],
        v: Vec3 = [b[0], c.height, z];
      const name = "vault.end." + String(s);
      if (i < n - 1) k.face(name, "clerestory", "vault", u, v, b, undefined, true);
      if (i > 0) k.face(name, "clerestory", "vault", u, b, a, undefined, true);
    }
}
