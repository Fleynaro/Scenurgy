import type { Vec3 } from "@scenurgy/contracts";
import { type Frame } from "../../../shared/deck-vehicle/skin";
import type { Paint } from "../../../shared/deck-vehicle/identity";
import {
  cabinFloor,
  deck,
  halfWidth,
  halfLength,
  slab,
  cockpitBase,
  roundHatch,
  type Cabinet,
} from "./layout";

/** A closed cylinder, with both faces visible from inside the compartment. */
export function spindle(
  m: Cabinet,
  paint: Paint,
  f: Frame,
  radius: number,
  depth: number,
  count: number,
) {
  const v = depth / 2;
  m.ring(paint, f, [radius, radius, -v], [radius, radius, v], count);
  m.disc(paint, f, radius, v, count);
  m.disc(paint, { ...f, n: [-f.n[0], -f.n[1], -f.n[2]] }, radius, v, count);
}

/** Drawing stations fit the narrowing measured head. The footwell remains
 * level while the ceiling follows the actual forward slope of the roof. */
export function cabinPoint([x, y, z]: Vec3): Vec3 {
  return [
    x * (0.505 - 0.056 * z + 0.03 * y),
    cockpitBase + 0.864 * y - 0.29 * Math.max(z, 0) * Math.max(0, y - 1.54),
    0.505 + 0.69 * z,
  ];
}
/** Apply the inverse transpose of the taper Jacobian, including the low
 * brow at the front. Position and normal inputs are still in drawing metres. */
export function shapeLiner(points: Float32Array, normals?: Float32Array) {
  for (let i = 0; i < points.length; i += 3) {
    const x = Number(points[i]),
      y = Number(points[i + 1]),
      z = Number(points[i + 2]);
    if (normals) {
      const nx = Number(normals[i]) / (0.505 - 0.056 * z + 0.03 * y);
      const ny =
        (Number(normals[i + 1]) - 0.03 * x * nx) / (0.864 - (y > 1.54 ? 0.29 * Math.max(z, 0) : 0));
      const nz =
        (Number(normals[i + 2]) +
          0.056 * x * nx +
          (z > 0 ? 0.29 * Math.max(y - 1.54, 0) * ny : 0)) /
        0.69;
      const scale = 1 / Math.hypot(nx, ny, nz);
      normals.set([nx * scale, ny * scale, nz * scale], i);
    }
    points.set(cabinPoint([x, y, z]), i);
  }
}

/** The two axes of the round mouth are shared by the liner, loft, contact and
 * access path. Its sections are horizontal: the source plate slopes over a
 * vertical climb, so the steel coaming joins different heights at front/back. */
type Face = [paint: Paint, normal: Vec3, a: Vec3, b: Vec3, c: Vec3, d: Vec3];
function roundMouth(emit: (part: string, ...f: Face) => void) {
  const [cx, cy, cz] = roundHatch.center;
  const v = (cz - 0.505) / 0.69;
  const nominalWidth = 0.56;
  const circleAngles = Array.from(
    { length: roundHatch.sides },
    (_, i) => (i * 2 * Math.PI) / roundHatch.sides,
  );
  // Add the four perimeter corners to avoid cutting their tips off when a
  // strip changes from the front wall to the side wall at a nonuniform angle.
  for (const x of [-halfWidth, halfWidth])
    for (const z of [-halfLength, halfLength]) {
      const a = Math.atan2((z - v) * 0.69, x * nominalWidth);
      circleAngles.push(a < 0 ? a + 2 * Math.PI : a);
    }
  const angles = [...new Set(circleAngles)].sort((a, b) => a - b);
  const inverseX = (y: number, z: number) => 0.505 - 0.056 * z + 0.03 * y;
  const section = (a: number) => {
    const dx = Math.cos(a),
      dz = Math.sin(a);
    const outer = (y: number): Vec3 => {
      const u = dx / nominalWidth,
        w = dz / 0.69;
      const reach = Math.min(
        halfWidth / Math.max(Math.abs(u), 1e-8),
        (halfLength - Math.sign(w) * v) / Math.max(Math.abs(w), 1e-8),
      );
      return [u * reach, y, v + w * reach];
    };
    // A slightly inward ring closes any gap when a finer tessellation
    // meets the measured stock cut. It is never used as the lid.
    const x = cx + roundHatch.linerRadius * dx;
    const zw = cz + roundHatch.linerRadius * dz;
    const z = (zw - 0.505) / 0.69;
    const stockY = cy + roundHatch.slope * (zw - cz);
    const forward = 0.29 * Math.max(z, 0);
    const unshapeY = (y: number) => (y - cockpitBase - 1.54 * forward) / (0.864 - forward);
    const lower = Math.min(deck - slab, unshapeY(stockY - 0.092));
    const upper = Math.min(deck, unshapeY(stockY - 0.037));
    const topY = unshapeY(stockY - 0.002);
    return {
      lowerInner: [x / inverseX(lower, z), lower, z] as Vec3,
      upperInner: [x / inverseX(upper, z), upper, z] as Vec3,
      topInner: [x / inverseX(topY, z), topY, z] as Vec3,
      lowerOuter: outer(deck - slab),
      upperOuter: outer(deck),
    };
  };
  let a = section(0),
    from = 0;
  for (const to of [...angles.slice(1), 2 * Math.PI]) {
    const b = section(to);
    const mid = (from + to) / 2;
    const inward: Vec3 = [-Math.cos(mid), 0, -Math.sin(mid)];
    emit("roof", "shell", [0, -1, 0], a.lowerInner, b.lowerInner, b.lowerOuter, a.lowerOuter);
    emit("roof", "shell", [0, 1, 0], a.upperInner, b.upperInner, b.upperOuter, a.upperOuter);
    // Full wall height includes the inner faces of the overhead deck; one
    // watertight collider boundary, not two overlapping thin walls.
    emit("roof.rim", "trim", inward, a.lowerInner, b.lowerInner, b.topInner, a.topInner);
    a = b;
    from = to;
  }
}
export function roundRoofContact() {
  const faces: number[] = [];
  roundMouth((_part, _paint, normal, a, b, c, d) => {
    const u: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
      v: Vec3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const cross: Vec3 = [
      u[1] * v[2] - u[2] * v[1],
      u[2] * v[0] - u[0] * v[2],
      u[0] * v[1] - u[1] * v[0],
    ];
    if (cross[0] * normal[0] + cross[1] * normal[1] + cross[2] * normal[2] > 0)
      faces.push(...a, ...b, ...c, ...a, ...c, ...d);
    else faces.push(...a, ...c, ...b, ...a, ...d, ...c);
  });
  return faces;
}
/** The original circle is the only articulated external plate. The ladder
 * spans the hatch laterally while its tread plane sits behind the climb
 * axis, leaving room to descend vertically rather than slide off-axis. */
export function drawRoof(m: Cabinet) {
  roundMouth((part, paint, normal, a, b, c, d) => {
    m.partId(part, part === "roof" ? "ceiling" : "collar");
    m.face(paint, normal, a, b, c, d);
  });
  m.partId("ladder", "rungs");
  const z = (roundHatch.center[2] - roundHatch.rungSetback - 0.505) / 0.69;
  const rise = deck - slab - cabinFloor;
  for (const sign of [-1, 1])
    m.box([sign * 0.385, cabinFloor + rise / 2, z], [0.052, rise, 0.045], "strut", true);
  for (let i = 1; i <= m.p.stepCount; i++) {
    m.partId("ladder.rung." + i, "rungs");
    const y = cabinFloor + (rise * i) / (m.p.stepCount + 0.35);
    m.box([0, y, z], [0.77, 0.048, 0.042], "strut", true);
    if (m.lod < 2) m.box([0, y + 0.025, z], [0.61, 0.009, 0.039], "joint");
  }
}
