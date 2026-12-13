import type { SiteGeometry, SitePoint } from "@scenurgy/settlement-pack";
import type { SiteDeckStack, SiteCoreCut } from "@scenurgy/settlement-pack/fit-out";
import { deck } from "./interior/plan";
import type { Apartment } from "./parameters";

type Axis = 0 | 1 | 2;
interface Panel {
  /** Fixed coordinate. Use (Y,Z), (Z,X), (X,Y) for a right-handed area. */
  axis: Axis;
  sign: number;
  a: SitePoint;
  b: SitePoint;
  /** Four corner bits. Two valid triangles share exactly one diagonal. */
  corners: number;
}
const tol = 0.00003;

/** @param p - Unstretched native recipe. @param h - Granted root-local datums.
 * @param cut - Only the accepted through-hole. @param mesh - Actual transferred stock.
 * @returns Whether EVERY required triangle of the paired leaves, frame,
 * deck edges, soffit and aperture rim exists exactly once. Counting faces
 * alone cannot detect diagonal duplicates or a shifted opening. Floating
 * point tolerance is 30 µm on the 32 m local envelope, never a snap grid. */
export function measuredCore(p: Apartment, h: SiteDeckStack, cut: SiteCoreCut, mesh: SiteGeometry) {
  const faces = new Map<string, Panel[]>();
  const panel = (id: string, axis: Axis, sign: number, a: SitePoint, b: SitePoint) => {
    const list = faces.get(id) ?? [];
    list.push({ axis, sign, a, b, corners: 0 });
    faces.set(id, list);
  };
  /** A rectangular prism may share a part with disjoint neighbours. */
  const box = (id: string, x: number, X: number, y: number, Y: number, z: number, Z: number) => {
    panel(id, 0, -1, [x, y, z], [x, Y, Z]);
    panel(id, 0, 1, [X, y, z], [X, Y, Z]);
    panel(id, 1, -1, [x, y, z], [X, y, Z]);
    panel(id, 1, 1, [x, Y, z], [X, Y, Z]);
    panel(id, 2, -1, [x, y, z], [X, Y, z]);
    panel(id, 2, 1, [x, y, Z], [X, Y, Z]);
  };
  const [x, X, z, Z] = cut;
  const [, ground, mouth] = h.entry.pose.position;
  const half = p.doorWidth / 2,
    head = ground + 2.25;
  const entry = "w0.f0.e0.entry.";
  // Independent of finish: beam/metal frames share the same clear
  // section. Both 60 mm leaves must be parked beyond the 100 mm jambs.
  for (const sign of [-1, 1]) {
    const a = sign * half;
    box(
      entry + "frame",
      a + (sign < 0 ? -0.12 : 0),
      a + (sign > 0 ? 0.12 : 0),
      ground,
      head,
      mouth,
      mouth + 0.1,
    );
    box(
      entry + (sign < 0 ? "left" : "right"),
      Math.min(a, a * 2),
      Math.max(a, a * 2),
      ground,
      head,
      mouth + 0.1,
      mouth + 0.16,
    );
  }
  box(entry + "frame", -half - 0.12, half + 0.12, head, head + 0.12, mouth, mouth + 0.1);
  for (let i = 0; i <= p.floors; i++) {
    const roof = i === p.floors;
    const id = roof ? "w0.roof.slab" : "w0.f" + String(i) + ".slab";
    const margin = p.wallThickness + (roof ? 0 : i ? p.ledge : 0.08);
    const w = h.halfWidth + margin,
      l = h.halfDepth + margin;
    const Y = ground + i * p.storeyHeight,
      y = Y - deck;
    if ((!i && !h.seat) || roof) {
      box(id, -w, w, y, Y, -l, l);
      continue;
    }
    const seat = h.seat;
    if (
      seat &&
      (!Number.isFinite(seat.ends[i]) ||
        Math.abs(Number(seat.ends[i]) - l) > tol ||
        X - x <= 2 * seat.insetM)
    )
      return false;
    if (!i && seat) {
      // The guest fills one patch of the top skin. Checking that exact
      // patch here prevents a mistaken guest verifier from accepting a
      // missing first tread or a duplicate floor over the entrance pad.
      const top = (a: number, b: number, c: number, e: number, key = id) => {
        panel(key, 1, 1, [a, Y, c], [b, Y, e]);
      };
      const first = Z - (Z - z) / seat.count;
      top(-w, x, -l, l);
      top(X, w, -l, l);
      top(x, X, -l, first);
      top(x, x + seat.insetM, first, Z);
      top(X - seat.insetM, X, first, Z);
      top(x + seat.insetM, X - seat.insetM, first, Z, "stride.0.tread.0");
      top(x, X, Z, l, "stride.0.origin");
      panel(id, 1, -1, [-w, y, -l], [w, y, l]);
    } else {
      // Only the underside and top are split. The four exterior fascias
      // and the four inward-facing well reveals close a continuous manifold.
      const rear = seat ? "stride." + String(i - 1) + ".tread." + String(seat.count) : id;
      const front = seat && i + 1 < p.floors ? "stride." + String(i) + ".origin" : id;
      for (const [a, b, c, d, key] of [
        [-w, x, -l, l, id],
        [X, w, -l, l, id],
        [x, X, -l, z, rear],
        [x, X, Z, l, front],
      ] as const) {
        panel(key, 1, 1, [a, Y, c], [b, Y, d]);
        panel(id, 1, -1, [a, y, c], [b, y, d]);
      }
    }
    for (const [u, v, r, s, normal] of [
      [-w, w, -l, l, 1],
      [x, X, z, Z, -1],
    ] as const) {
      if (!i && normal === -1) continue; // No hole in the ground soffit.
      panel(id, 0, -normal, [u, y, r], [u, Y, s]);
      panel(id, 0, normal, [v, y, r], [v, Y, s]);
      panel(id, 2, -normal, [u, y, r], [v, Y, r]);
      panel(id, 2, normal, [u, y, s], [v, Y, s]);
    }
  }
  for (const batch of mesh.batches) {
    const point = (i: number): SitePoint => {
      const j = batch.indices[i];
      if (j === undefined) throw RangeError("Missing slab index");
      const x = batch.positions[3 * j],
        y = batch.positions[3 * j + 1],
        z = batch.positions[3 * j + 2];
      if (x === undefined || y === undefined || z === undefined || !Number.isFinite(x + y + z))
        throw RangeError("Missing slab vertex");
      return [x, y, z];
    };
    for (const run of batch.parts) {
      const needed = faces.get(
        run.part === "stride.0.tread.0" ? run.part : run.part.slice(0, run.part.lastIndexOf(".")),
      );
      if (!needed) continue;
      for (let i = 3 * run.firstFace; i < 3 * (run.firstFace + run.faceCount); i += 3) {
        const a = point(i),
          b = point(i + 1),
          c = point(i + 2);
        if (
          !needed.some((f) => {
            const u = ((f.axis + 1) % 3) as Axis,
              v = ((f.axis + 2) % 3) as Axis;
            if (
              f.corners === 15 ||
              ((b[u] - a[u]) * (c[v] - a[v]) - (b[v] - a[v]) * (c[u] - a[u])) * f.sign <= 0
            )
              return false;
            let bits = 0;
            for (const q of [a, b, c]) {
              if (Math.abs(q[f.axis] - f.a[f.axis]) > tol) return false;
              let k = 0;
              if (Math.abs(q[u] - f.b[u]) <= tol) k += 1;
              else if (Math.abs(q[u] - f.a[u]) > tol) return false;
              if (Math.abs(q[v] - f.b[v]) <= tol) k += 2;
              else if (Math.abs(q[v] - f.a[v]) > tol) return false;
              bits |= 1 << k;
            }
            // 0110 and 1001 are diagonals in the two-coordinate bit grid.
            if (f.corners && (f.corners & bits) !== 6 && (f.corners & bits) !== 9) return false;
            f.corners |= bits;
            return true;
          })
        )
          return false;
      }
    }
  }
  return [...faces.values()].every((panel) => panel.every((face) => face.corners === 15));
}
