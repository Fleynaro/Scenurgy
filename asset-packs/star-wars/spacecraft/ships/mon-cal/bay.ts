import { checked } from "./checked";
import { add, cross, mul, sub, type Detail } from "../../shared/sheet-metal";
import type { Vec3 } from "@scenurgy/contracts";
import { type LoftStock, loft, quad, type Finish } from "./loft";
import { monCalBay, point, stationAt, type CruiseProfile } from "./surface";

/** Build the chamber and entry on measured hull coordinates. A grille at
 * the back wall is not a substitute for an entrance. The registration is
 * identical across material qualities and across all LODs.
 * @param stock - Shared output batch collector.
 * @param p - Normalized registration for the single side entrance.
 * @param lod - Distance tier. @param field - Optical layer presence. */
export function inlet(stock: LoftStock, p: CruiseProfile, lod: Detail, field: boolean) {
  const bay = monCalBay(p);
  const { opening } = p;
  stock.add("bay", "bay-floor", bay.chamber);
  if (field) stock.add("bay-field", "hangar-field", bay.field);
  const unit = (v: Vec3) => mul(v, 1 / Math.hypot(...v));
  const plus = (p: Vec3, x: number): Vec3 => [p[0] + x, p[1], p[2]];
  const trim = (a: Vec3, b: Vec3, r: number, finish: Finish, owner: string) => {
    const axis = unit(sub(b, a));
    const tangent = unit(cross(axis, Math.abs(axis[0]) > 0.95 ? [0, 1, 0] : [1, 0, 0]));
    const normal = cross(axis, tangent);
    stock.add(
      owner,
      finish,
      loft(1, lod === 0 ? 10 : 6, (u, t) =>
        add(u ? b : a, add(mul(tangent, r * Math.cos(t)), mul(normal, r * Math.sin(t)))),
      ),
    );
  };
  for (let i = 0; i < bay.field.vertices.length; i += 4) {
    const v = bay.field.vertices;
    const a = checked(v, i),
      b = checked(v, i + 1),
      c = checked(v, i + 2),
      d = checked(v, i + 3);
    const pairs: [Vec3, Vec3][] = [
      [a, d],
      [b, c],
    ];
    if (i === 0) pairs.push([a, b]);
    if (i + 4 === v.length) pairs.push([c, d]);
    for (const [l, h] of pairs) {
      trim(l, h, 0.176, "inset", "bay-sill");
      if (lod !== 2) trim(plus(l, 0.088), plus(h, 0.088), 0.114, "rim-metal", "bay-bevel");
      if (field) trim(plus(l, 0.2), plus(h, 0.2), 0.061, "bay-rim", "bay-light");
    }
  }
  if (lod === 2) return;
  const n = lod === 0 ? 15 : 6;
  for (let i = 1; i < n; i++) {
    const z = opening.aft + ((opening.fore - opening.aft) * i) / n;
    const row = stationAt(p.stations, z);
    const foot = point(row, -opening.halfAngle),
      roof = point(row, opening.halfAngle);
    const inner = p.bulkhead * row[1];
    trim([inner + 0.04, foot[1], z], [inner + 0.04, roof[1], z], 0.052, "rim-metal", "bay-rib");
    trim(
      [inner, roof[1] - 0.03, z],
      [roof[0] - 0.25, roof[1] - 0.03, z],
      0.05,
      "rim-metal",
      "bay-ceiling",
    );
    if (i % 2 === 1)
      trim(
        [inner + 0.13, roof[1] - 0.31, z - 0.09],
        [inner + 0.13, roof[1] - 0.31, z + 0.09],
        0.042,
        "window",
        "bay-spot",
      );
    const x = inner + 1.15;
    stock.add(
      "bay-mark",
      "plate",
      quad(
        [x, foot[1] + 0.03, z],
        [x, foot[1] + 0.03, z + 0.044],
        [foot[0] - 0.53, foot[1] + 0.03, z + 0.044],
        [foot[0] - 0.53, foot[1] + 0.03, z],
      ),
    );
  }
}
