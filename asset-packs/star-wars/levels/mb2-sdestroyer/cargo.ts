import type { Vec3 } from "@scenurgy/contracts";
import { Structure, type Detail, type Paint } from "./modules";

/** Change an individual cargo module without changing the room around it.
 * Datum is floor centre in metres. Dimensions are a closed outer envelope,
 * including skid rails. Fit support/budget policies do not use raw models. */
export interface CargoCase {
  readonly id: string;
  readonly at: Vec3;
  readonly width: number;
  readonly height: number;
  readonly depth: number;
  readonly yaw: number;
  readonly bevel: number;
  readonly finish: Paint;
  readonly hardware: boolean;
}
type P2 = readonly [number, number];

/** Independent modular case builder. Its skids and lid establish the
 * original AABB; recessed body and hardware stay inside it at every LOD.
 * Cosmetic hardware never changes the solid collision stream. */
export function cargoModule(w: Structure, c: CargoCase, lod: Detail) {
  const { at, id, yaw, width, height, depth, finish, bevel, hardware } = c;
  if (
    !(
      width >= 0.3 &&
      depth >= 0.3 &&
      height >= 0.25 &&
      bevel > 0 &&
      bevel < Math.min(width, depth) * 0.2
    ) ||
    ![...at, yaw, width, height, depth, bevel].every(Number.isFinite)
  )
    throw new RangeError("Invalid cargo stock");
  const cos = Math.cos(yaw),
    sin = Math.sin(yaw),
    h = width / 2,
    k = depth / 2;
  const point = (x: number, y: number, z: number): Vec3 => [
    at[0] + cos * x + sin * z,
    at[1] + y,
    at[2] - sin * x + cos * z,
  ];
  const chamfer = (u: number, v: number, s: number): readonly P2[] => [
    [-u + s, -v],
    [u - s, -v],
    [u, -v + s],
    [u, v - s],
    [u - s, v],
    [-u + s, v],
    [-u, v - s],
    [-u, -v + s],
  ];
  const wall = (part: string, paint: Paint, p: readonly P2[], a: number, b: number) => {
    const B = point(0, a, 0),
      T = point(0, b, 0);
    p.forEach(([x, z], i) => {
      const q = p[(i + 1) % p.length];
      if (!q) throw Error("Open cargo perimeter");
      const [u, v] = q;
      const A = point(x, a, z),
        C = point(u, a, v),
        H = point(x, b, z),
        J = point(u, b, v);
      // +XZ winding on lower face is -Y. Oppose it on upper stock.
      w.stockFace(part, paint, B, A, C);
      w.stockFace(part, paint, T, J, H);
      w.stockFace(part, paint, A, H, J);
      w.stockFace(part, paint, A, J, C);
    });
  };
  // A lip projects 1.8 cm; both lid and lower skids exist at Far so the
  // worst-case silhouette, floor contact, and puzzle clearances don’t pop.
  const lip = 0.018,
    skid = 0.045,
    cap = 0.055;
  const box = (
    part: string,
    paint: Paint,
    x: number,
    z: number,
    dx: number,
    dz: number,
    y: number,
    dy: number,
    solid: boolean,
  ) => {
    w.prism(
      part,
      paint,
      [x - dx / 2, x + dx / 2, z - dz / 2, z + dz / 2, z - dz / 2, z + dz / 2],
      (u, v, d) => point(u, y - d, v),
      dy,
      true,
      solid,
    );
  };
  for (const s of [-1, 1]) {
    box(
      id + (s < 0 ? ".skid.left" : ".skid.right"),
      "frame",
      s * h * 0.66,
      0,
      h * 0.45,
      depth - 2 * bevel,
      skid,
      skid,
      true,
    );
  }
  wall(id + ".body", finish, chamfer(h - lip, k - lip, bevel), skid, height - cap);
  wall(id + ".lid", "frame", chamfer(h, k, bevel), height - cap, height);
  if (!hardware || lod === 2) return;
  for (const side of [-1, 1] as const) {
    const z = side * (k - lip / 2);
    const part = id + (side < 0 ? ".face.front" : ".face.back");
    box(part + ".band", "frame", 0, z, width * 0.62, lip / 2, height * 0.35, 0.057, false);
    if (lod !== 0) continue;
    for (const flange of [-1, 1]) {
      const x = flange * h * 0.46;
      box(
        part + ".latch." + (flange < 0 ? "left" : "right"),
        "conduit",
        x,
        z,
        width * 0.084,
        lip / 2,
        height * 0.76,
        0.087,
        false,
      );
      box(
        part + ".fastener." + (flange < 0 ? "left" : "right"),
        "sill",
        x,
        z + side * 0.004,
        width * 0.028,
        0.005,
        height * 0.7,
        0.024,
        false,
      );
    }
  }
}

/** Three measured authored crate occurrences in the workroom. The third
 * sits 0.0125 m inside the floor exactly as the source, not floating. New
 * chamfers, latches and skid stock remain independent parameters. The
 * current sample does not assert surveyed yaw or reproduce imported paint. */
export function measuredCargo(scale: number, origin: Vec3): readonly CargoCase[] {
  const boxes = [
    [191, 3045, 3102, 8, 66, -4600, -4542],
    [192, 3205, 3262, 8, 66, -4896, -4838],
    [193, 2790, 2848, 7, 65, -4933, -4875],
  ] as const;
  return boxes.map(([n, x0, x1, y0, y1, z0, z1]) => ({
    id: "structure.cargo.c" + String(n).padStart(4, "0"),
    at: [
      ((x0 + x1) / 2 - origin[0]) * scale,
      (y0 - origin[1]) * scale,
      ((z0 + z1) / 2 - origin[2]) * scale,
    ],
    width: (x1 - x0) * scale,
    height: (y1 - y0) * scale,
    depth: (z1 - z0) * scale,
    yaw: 0,
    bevel: 0.061,
    finish: n === 192 ? "cargo-charcoal" : "cargo-olive",
    hardware: true,
  }));
}
