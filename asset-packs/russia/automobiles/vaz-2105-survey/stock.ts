import type { Car, Paint, Pen, V } from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import type { SurveyParameters } from "./parameters";
import { surfaces } from "./surfaces";

type Stream = readonly [finish: Paint, sourceMeshes: readonly number[], encoded: string];
export type SurveyPiece = readonly [
  owner: string,
  kind: string,
  last: number,
  datum: V,
  streams: readonly Stream[],
];
interface Axle {
  readonly side: number;
  readonly z: number;
}
interface Patch {
  readonly points: V[];
  readonly normals: V[];
  readonly indices: number[];
}

/** @param id - Exact station owner. @param car - Fitted running gear.
 * @returns Undefined on chassis parts. Side is the driver's positive X. */
function station(id: string, car: Car): Axle | undefined {
  const match = /^(front|rear)(Left|Right)\./u.exec(id);
  return match
    ? { side: match[2] === "Left" ? 1 : -1, z: match[1] === "front" ? car.d.front : car.d.rear }
    : undefined;
}

/** @param encoded - Survey packet generated offline; no USD decoder, fetch or texture lookup.
 * @param point - Position transfer in metres. @param stretch - Local scale of the running gear.
 * @returns Positions and inverse-transpose normals for this part. Decoded only on demand. */
function unpack(encoded: string, point: (x: number, y: number, z: number) => V, stretch: V): Patch {
  const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
  const raw = new DataView(bytes.buffer);
  const count = raw.getUint16(0, true);
  const points: V[] = [],
    normals: V[] = [],
    indices: number[] = [];
  let off = 2;
  for (let i = 0; i < count; i++, off += 9) {
    points.push(
      point(
        raw.getInt16(off, true) / 10000,
        raw.getInt16(off + 2, true) / 10000,
        raw.getInt16(off + 4, true) / 10000,
      ),
    );
    normals.push([
      raw.getInt8(off + 6) / stretch[0],
      raw.getInt8(off + 7) / stretch[1],
      raw.getInt8(off + 8) / stretch[2],
    ]);
  }
  for (; off < bytes.length; off += 2) indices.push(raw.getUint16(off, true));
  return { points, normals, indices };
}

/** @param patch - Split-normal tyre or stamped rim.
 * @param axisY - Hub height after tuning. @param axisZ - Axle station.
 * @returns Four triangles for each original face in the close Ultra tier.
 * The donor's rolling circumference has only 24 stations. Bisect edges in
 * cylindrical space at the outer bead; fade into planar bisection at the
 * bolt recesses so the vents stay punched and hub faces do not balloon.
 * Interpolate by edge rather than triangle so duplicated chart boundaries
 * meet exactly on both sides. Rotation continues to use the original axis. */
function turnBead(patch: Patch, axisY: number, axisZ: number): Patch {
  const { points, normals, indices } = patch;
  const cells: number[] = [];
  const seen = new Map<number, number>();
  const stride = points.length;
  const mid = (a: number, b: number) => {
    const key = Math.min(a, b) * stride + Math.max(a, b);
    const existing = seen.get(key);
    if (existing !== undefined) return existing;
    const [x, y, z] = points[a]!,
      [w, v, u] = points[b]!;
    const cy = (y + v) / 2 - axisY,
      cz = (z + u) / 2 - axisZ;
    const ar = Math.hypot(y - axisY, z - axisZ),
      br = Math.hypot(v - axisY, u - axisZ);
    const radius = Math.hypot(cy, cz);
    const amount = Math.min(1, Math.max(0, (Math.min(ar, br) / axisY - 0.41) * 9));
    const scale = radius > 0 ? 1 + amount * ((ar + br) / (2 * radius) - 1) : 1;
    const added = points.length;
    points.push([(x + w) / 2, axisY + cy * scale, axisZ + cz * scale]);
    const A = normals[a]!,
      B = normals[b]!;
    const n: V = [A[0] + B[0], A[1] + B[1], A[2] + B[2]];
    normals.push(Math.hypot(...n) > 0 ? n : A);
    seen.set(key, added);
    return added;
  };
  for (let j = 0; j < indices.length; j += 3) {
    const a = indices[j]!,
      b = indices[j + 1]!,
      c = indices[j + 2]!;
    const u = mid(a, b),
      v = mid(b, c),
      w = mid(c, a);
    cells.push(a, u, w, u, b, v, w, v, c, u, v, w);
  }
  return { points, normals, indices: cells };
}

/** @param m - Dry/wet mesh writer. @param paint - Selected intrinsic pigment.
 * @param patch - Indexed stock, with sharp boundaries preserved at split normals.
 * Recompute the winding reference from positions, not a quantised corner normal. */
function emit(m: Pen, paint: Paint, { points, normals, indices }: Patch) {
  for (let i = 0; i < indices.length; i += 3) {
    const ia = indices[i]!,
      ib = indices[i + 1]!,
      ic = indices[i + 2]!;
    const a = points[ia]!,
      b = points[ib]!,
      c = points[ic]!;
    const u = b[0] - a[0],
      v = b[1] - a[1],
      w = b[2] - a[2];
    const x = c[0] - a[0],
      y = c[1] - a[1],
      z = c[2] - a[2];
    m.face(
      paint,
      [v * z - w * y, w * x - u * z, u * y - v * x],
      a,
      b,
      c,
      undefined,
      (q) => normals[q === a ? ia : q === b ? ib : ic]!,
    );
  }
}

/** @param id - Semantic owner. @param stock - Survey role. @param p - Garage assignments.
 * @returns A role known to both the shared impact model and the shader palette. */
function pigment(id: string, stock: Paint, p: SurveyParameters): Paint {
  if (id === "bonnet" && p.contrastBonnet) return "accent";
  if (id === "engineBay.engine.cover")
    return p.engineCover === "painted" ? "body" : p.engineCover === "black" ? "black" : "disc";
  if (id.endsWith(".reverse")) return "reflector";
  if (id === "cabin.dash.cluster150") return "trim";
  return stock;
}

/** @param m - Distant representation. @param car - Shared dimensions.
 * @param axle - Position and side. @param tyre - Keep tyre and rim separately pickable.
 * A twelve-station wheel retains the four cardinal points and the original road height.
 * The steel centre projects 1 mm outboard of the sidewall so the two caps cannot fight. */
function distantWheel(m: Pen, car: Car, axle: Axle, tyre: boolean) {
  const { track, tyre: width, r } = car.d;
  const out = (x: number): V => [axle.side * (track + x), r, axle.z];
  if (tyre) m.rod("tyre", out(-width / 2), out(width / 2), r, 12);
  else m.rod("rim", out(width / 2 - 0.009), out(width / 2 + 0.001), r * 0.617, 12);
}

/** @param car - Native automobile declaration. @param p - Validated measurements.
 * Near and Mid share calibrated coordinates, not two separately fitted bodies.
 * The packet holds no mechanism state. Each build owns its optional decode cache
 * for the Pen sizing and emission passes, and a dry catalog walk creates none. */
export function addStock(car: Car, p: SurveyParameters) {
  const { track, r, tyre } = car.d;
  const lift = p.ride / 1000;
  for (const [id, kind, last, datum, streams] of surfaces) {
    if (!p.mirrorPair && id.startsWith("rightFrontDoor.mirror")) continue;
    if (!p.headrests && /\.(?:rest|rods)$/u.test(id)) continue;
    if (!p.handbrake && id === "cabin.interior.handbrake") continue;
    const axle = station(id, car);
    const stretch: V = axle ? [tyre / 0.185, r / 0.3, r / 0.3] : [1, 1, 1];
    const fit = (x: number, y: number, z: number): V =>
      axle
        ? [
            axle.side * track + (x - axle.side * 0.676) * stretch[0],
            y * stretch[1],
            axle.z + (z - axle.z) * stretch[2],
          ]
        : [x, y + lift, z];
    const at: V = axle && kind === "Tyre" ? [axle.side * track, r, axle.z] : fit(...datum);
    const groups = streams.map(([stock, , encoded]) => {
      const paint = pigment(id, stock, p);
      let patch: Patch | undefined;
      return {
        paint,
        draw: (m: Pen) => {
          if (!patch) {
            patch = unpack(encoded, fit, stretch);
            if (
              axle &&
              m.level === 0 &&
              m.geometryQuality === "ultra" &&
              (kind === "WheelRim" || kind === "Tyre")
            )
              patch = turnBead(patch, r, axle.z);
          }
          emit(m, paint, patch);
        },
      };
    });
    car.add(
      id,
      kind,
      at,
      groups.map((group) => group.paint),
      (m) => {
        if (m.level === 2 && axle) {
          distantWheel(m, car, axle, kind === "Tyre");
          return;
        }
        for (const group of groups) group.draw(m);
      },
      id === "cabin.dash.steering" || id === "cabin.dash" ? 2 : last,
    );
  }
}
