import type { Vec3 } from "@scenurgy/contracts";
import { Structure, type Paint, type Profile } from "./modules";

export type Plinth = Readonly<{
  id: string;
  atY: number;
  height: number;
  caps: readonly Profile[];
  /** Closed, counterclockwise XZ boundary, without duplicate end point. */
  rim: readonly (readonly [number, number])[];
  /** Edges whose structural face is supplied by a surveyed bulkhead. */
  shared: ReadonlySet<number>;
  top: Paint;
  sides: Paint;
}>;

/** Parameterized floor-seated curb/ledge. Cap slices meet along their
 * cross-section; only the outside boundary gets a wall, and its base is
 * supplied by the deck. No end caps inside the mitre and no duplicate
 * bottom against the deck. */
export function plinthModule(w: Structure, p: Plinth) {
  if (!(p.height > 0) || p.rim.length < 3) throw new RangeError("Invalid plinth dimensions");
  const top = p.atY + p.height;
  const quad = (id: string, paint: Paint, a: Vec3, b: Vec3, c: Vec3, d: Vec3) => {
    w.stockFace(id, paint, a, b, c);
    w.stockFace(id, paint, a, c, d);
  };
  for (const [s, f] of p.caps.entries()) {
    const [a, b, z0, z1, z2, z3] = f;
    quad(p.id + ".cap.s" + s, p.top, [a, top, z0], [a, top, z1], [b, top, z3], [b, top, z2]);
  }
  for (const [s, a] of p.rim.entries()) {
    if (p.shared.has(s)) continue;
    const b = p.rim[(s + 1) % p.rim.length]!;
    quad(
      p.id + ".riser.s" + s, p.sides,
      [a[0], p.atY, a[1]], [a[0], top, a[1]], [b[0], top, b[1]], [b[0], p.atY, b[1]],
    );
  }
}

/** East 0161 bay. Dimensions are authored from the visible geometric
 * section, not a copy of its triangulation. Straight stock, short return,
 * 45° run and clipped end are separate adjoining cap profiles. */
export function measuredEastPlinth(scale: number, o: Vec3): Plinth {
  const x = (v: number) => (v - o[0]) * scale;
  const z = (v: number) => (v - o[2]) * scale;
  const cap = (a: number, b: number, c: number, d: number, e: number, f: number): Profile =>
    [x(a), x(b), z(c), z(d), z(e), z(f)];
  const rim: readonly (readonly [number, number])[] = [
    [4824, -3680], [5224, -3680], [5224, -3656], [4848, -3656], [4848, -3424],
    [5224, -3048], [5224, -3032], [5208, -3032], [4824, -3416],
  ];
  return {
    id: "structure.plinth.east-bay",
    atY: (8 - o[1]) * scale,
    height: (64 - 8) * scale,
    caps: [
      cap(4824, 4848, -3680, -3416, -3680, -3392),
      cap(4848, 5224, -3680, -3656, -3680, -3656),
      cap(4848, 5208, -3424, -3392, -3064, -3032),
      cap(5208, 5224, -3064, -3032, -3048, -3032),
    ],
    rim: rim.map(([u, v]) => [x(u), z(v)] as const),
    shared: new Set([0, 8]),
    top: "ledge-cap",
    sides: "frame",
  };
}
