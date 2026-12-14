import type { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { substrate } from "./contour-measure";

type Cut = ReturnType<typeof substrate>;
type Face = Cut["facets"][number];

/** @param f - Submitted triangle. @returns Twice its signed, projected area,
 * lateral gradient and parent interpolation. Never calls the terrain sampler. */
function plane(f: Face) {
  const u = f.b.subtract(f.a),
    v = f.c.subtract(f.a);
  const n = u.cross(v);
  if (!(n.y > 0)) throw Error("Inverted station");
  const x = n.x / n.y,
    z = n.z / n.y;
  return {
    area: n.y,
    grade: Math.hypot(x, z),
    read(p: Vector3) {
      const dx = p.x - f.a.x,
        dz = p.z - f.a.z;
      const s = (dz * v.x - dx * v.z) / n.y,
        t = (u.z * dx - u.x * dz) / n.y;
      if (Math.min(s, t, 1 - s - t) < -0.0001) throw Error("Cut crossed a previous facet");
      return f.a.y - x * dx - z * dz - p.y;
    },
  };
}

/** @param current - Transferred near or far terrain.
 * @param old - Same address from the uncut installation. @param pitch - Survey metres.
 * @returns Actual lowered supports and adverse controls. Preserved winding
 * and ordered physical triangles make the correspondence unambiguous:
 * a retired face must be partitioned into seven, never disappear. */
export function readGrooves(current: Cut, old: Cut, pitch: number) {
  let first = 0,
    extreme = 0,
    easy = 0,
    peak = 0,
    minGrade = Infinity,
    maxGrade = 0;
  const changed: Vector3[] = [];
  for (const f of old.facets) {
    const q = current.facets[first],
      base = plane(f);
    if (q?.a.equals(f.a) && q.b.equals(f.b) && q.c.equals(f.c)) {
      if (base.grade >= 4.5) extreme++;
      if (base.grade <= 1) easy++;
      first++;
      continue;
    }
    if (base.grade < 0.9999 || base.grade > 4.5001) throw Error("Changed easy or severe grade");
    let area = 0,
      walls = 0;
    const axis = f.a.x === f.b.x ? "z" : "x";
    const lo = Math.min(f.a[axis], f.b[axis]),
      hi = Math.max(f.a[axis], f.b[axis]);
    for (let j = 0; j < 7; j++) {
      const t = current.facets[first++];
      if (!t) throw Error("Short run of facets");
      const measured = plane(t);
      area += measured.area;
      minGrade = Math.min(minGrade, measured.grade);
      maxGrade = Math.max(maxGrade, measured.grade);
      const pts = [t.a, t.b, t.c],
        offset = pts.map((p) => base.read(p));
      if (Math.min(...offset) < -0.0001) throw Error("Broke the original canopy envelope");
      const depth = Math.max(...offset);
      if (depth < 0.0001) continue;
      peak = Math.max(peak, depth);
      if (!pts.every((v) => Math.min(v[axis] - lo, hi - v[axis]) > 0.371 * pitch))
        throw Error("Moved a bearing collar");
      walls++;
      changed.push(
        t.a
          .add(t.b)
          .add(t.c)
          .scale(1 / 3),
      );
    }
    if (walls !== 3 || Math.abs(area - base.area) > pitch * pitch * 0.00005)
      throw Error("Incomplete slope partition");
  }
  if (first !== current.facets.length) throw Error("Extra support");
  return { changed, extreme, easy, peak, minGrade, maxGrade };
}
