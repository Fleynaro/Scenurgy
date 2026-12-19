import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";

type Bounds = { lo: Vec3; hi: Vec3 };
type Triangle = { vertices: readonly [Vec3, Vec3, Vec3]; box: Bounds };
type Part = { id: string; ts: Triangle[]; box: Bounds };
const axes = [0, 1, 2] as const;
const aabb = (v: readonly Vec3[]): Bounds => ({
  lo: axes.map((k) => Math.min(...v.map((p) => p[k]))) as unknown as Vec3,
  hi: axes.map((k) => Math.max(...v.map((p) => p[k]))) as unknown as Vec3,
});
const tris = (vertices: Triangle["vertices"]): Triangle => ({ vertices, box: aabb(vertices) });
const overlap = (a: Bounds, b: Bounds) =>
  axes.every((k) => a.lo[k] <= b.hi[k] && b.lo[k] <= a.hi[k]);
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
// Both signs of det are intentional; opaque skins need not all have the
// same winding. Require a real interior crossing, not two mating edges.
function segment(a: Vec3, b: Vec3, t: Triangle) {
  const [x, y, z] = t.vertices,
    d = sub(b, a),
    e = sub(y, x),
    f = sub(z, x);
  const h = cross(d, f),
    det = dot(e, h);
  if (Math.abs(det) < 1e-10) return false;
  const delta = sub(a, x),
    u = dot(delta, h) / det;
  if (u < -1e-6 || u > 1 + 1e-6) return false;
  const q = cross(delta, e),
    v = dot(d, q) / det;
  if (v < -1e-6 || u + v > 1 + 1e-6) return false;
  const s = dot(f, q) / det;
  return s > 1e-5 && s < 1 - 1e-5;
}
function crosses(a: Triangle, b: Triangle) {
  return (
    overlap(a.box, b.box) &&
    (axes.some((k) => segment(a.vertices[k], a.vertices[(k + 1) % 3]!, b)) ||
      axes.some((k) => segment(b.vertices[k], b.vertices[(k + 1) % 3]!, a)))
  );
}
const parts = (meshes: readonly GalleryMesh[]) => {
  const out = new Map<string, Triangle[]>();
  for (const m of meshes)
    for (const s of m.surfaces ?? []) {
      const obj = out.get(s.part) ?? [];
      const pt = (i: number): Vec3 => {
        const k = m.indices[i]! * 3;
        return [m.positions[k]!, m.positions[k + 1]!, m.positions[k + 2]!];
      };
      for (let i = s.firstIndex; i < s.firstIndex + s.indexCount; i += 3)
        obj.push(tris([pt(i), pt(i + 1), pt(i + 2)]));
      out.set(s.part, obj);
    }
  return [...out].map(([id, ts]): Part => ({ id, ts, box: aabb(ts.flatMap((t) => t.vertices)) }));
};
const family = (id: string) =>
  id.startsWith("live.stick") ? "stick" : id.startsWith("live.throttle") ? "throttle" : null;
const tested = (id: string) =>
  family(id) !== null ||
  /^(crt\.|annunciator\.|live\.(screen|lamp)\.|pursuit\.|patrol\.|carrier\.|throttle\.quadrant)/.test(
    id,
  ) ||
  /^(port|starboard)\.service/.test(id);
const obstacles = (id: string) =>
  /^(pod$|liner$|window(\.|$)|chair|(?:port|starboard)Bank|wall[LR]|column)/.test(id);
const parentCRT = (id: string) =>
  /^crt\.|^live\.screen\./.test(id) ? id.split(".")[id.startsWith("live") ? 2 : 1] : null;
const parentLamp = (id: string) =>
  /^annunciator\.|^live\.lamp\./.test(id) ? id.split(".").at(-1) : null;
function allowed(a: string, b: string) {
  if (family(a) && family(a) === family(b)) return true;
  if ((a === "live.stick" && b === "column") || (b === "live.stick" && a === "column")) return true; // bearing meets shaft
  if (parentCRT(a) && parentCRT(a) === parentCRT(b)) return true; // retainer and cabinet enclose their own glass
  if (parentLamp(a) && parentLamp(a) === parentLamp(b)) return true; // lens is seated into housing
  // Pedestals and shelf fittings physically mount to the shelf; test their
  // intersection with any unrelated hardware as well as aircraft structure.
  if (
    (a.endsWith(".mount") && /Bank(?:\.bed)?$/.test(b)) ||
    (b.endsWith(".mount") && /Bank(?:\.bed)?$/.test(a))
  )
    return true;
  if (
    /^(port|starboard)\.service/.test(a) &&
    (/Bank(?:\.bed)?$/.test(b) || b.startsWith(a.split(".").slice(0, 2).join(".") + "."))
  )
    return true;
  if (
    /^(port|starboard)\.service/.test(b) &&
    (/Bank(?:\.bed)?$/.test(a) || a.startsWith(b.split(".").slice(0, 2).join(".") + "."))
  )
    return true;
  return false;
}
const moved = (p: Part, pivot: Vector3, q: Quaternion): Part => {
  const transform = (v: Vec3): Vec3 =>
    Vector3.FromArray(v)
      .subtractInPlace(pivot)
      .rotateByQuaternionToRef(q, new Vector3())
      .addInPlace(pivot)
      .asArray() as unknown as Vec3;
  const ts = p.ts.map((t) =>
    tris([transform(t.vertices[0]), transform(t.vertices[1]), transform(t.vertices[2])]),
  );
  return { ...p, ts, box: aabb(ts.flatMap((t) => t.vertices)) };
};
const axesSamples = [-1, 0, 1];
const states = axesSamples.flatMap((pitch) =>
  axesSamples.flatMap((yaw) => axesSamples.map((roll) => [pitch, yaw, roll] as const)),
);
const throttleSamples = [-0.12, 0, 0.265, 0.53];
const checks = (a: Part, b: Part) =>
  !allowed(a.id, b.id) &&
  overlap(a.box, b.box) &&
  a.ts.some((x) => b.ts.some((y) => crosses(x, y)));
export function cockpitCrossings(meshes: readonly GalleryMesh[], eye: Vec3) {
  const all = parts(meshes),
    active = all.filter((p) => tested(p.id)),
    fixed = all.filter((p) => !family(p.id) && (tested(p.id) || obstacles(p.id))),
    faults = new Map<string, string>();
  const record = (a: Part, b: Part, state: string) => {
    const pair = [a.id, b.id].sort().join(" / ");
    if (!faults.has(pair) && checks(a, b)) faults.set(pair, state);
  };
  const still = active.filter((p) => !family(p.id));
  for (const a of still) for (const b of fixed) if (a.id !== b.id) record(a, b, "static");
  const controls = (kind: "stick" | "throttle") => {
    const ps = active.filter((p) => family(p.id) === kind),
      bounds = aabb(ps.flatMap((p) => [p.box.lo, p.box.hi]));
    const pivot = new Vector3(
      (bounds.lo[0] + bounds.hi[0]) / 2,
      bounds.lo[1],
      (bounds.lo[2] + bounds.hi[2]) / 2,
    );
    return (q: Quaternion) => ps.map((p) => moved(p, pivot, q));
  };
  const stick = controls("stick"),
    throttle = controls("throttle");
  const rays = still
    .filter((p) => p.id.startsWith("live.screen."))
    .flatMap((p) =>
      p.ts.flatMap((t) => {
        const centre = axes.map((k) =>
          t.vertices.reduce((s, v) => s + v[k] / 3, 0),
        ) as unknown as Vec3;
        // Preserve the artwork's peripheral band as well as a readable centre.
        // These samples remain inside the cut glass, behind its physical rim.
        const points = [
          centre,
          ...t.vertices.map(
            (v) => axes.map((k) => 0.62 * centre[k] + 0.38 * v[k]) as unknown as Vec3,
          ),
        ];
        return points.map((point) => ({ point, box: aabb([eye, point]), id: p.id }));
      }),
    );
  function testReadability(p: Part, state: string) {
    for (const ray of rays)
      if (
        overlap(ray.box, p.box) &&
        p.ts.some((t) => overlap(ray.box, t.box) && segment(eye, ray.point, t))
      ) {
        const pair = ray.id + " occluded by " + p.id;
        if (!faults.has(pair)) faults.set(pair, state);
      }
  }
  const levers = throttleSamples.map((angle) => ({
    angle,
    ps: throttle(Quaternion.RotationYawPitchRoll(0, angle, 0)),
  }));
  for (const lever of levers)
    for (const a of lever.ps) {
      testReadability(a, "throttle=" + lever.angle);
      for (const b of fixed) record(a, b, "throttle=" + lever.angle);
    }
  for (const [pitch, yaw, roll] of states) {
    const ps = stick(
      Quaternion.RotationYawPitchRoll(roll * 0.15, pitch * 0.3, yaw * 0.28 + roll * 0.18),
    );
    for (const a of ps) {
      testReadability(a, "stick=" + [pitch, yaw, roll].join(","));
      for (const b of fixed) record(a, b, "stick=" + [pitch, yaw, roll].join(","));
      for (const lever of levers)
        for (const b of lever.ps)
          record(a, b, "stick=" + [pitch, yaw, roll].join(",") + " throttle=" + lever.angle);
    }
  }
  return [...faults].map(([pair, pose]) => pair + " @ " + pose).sort();
}
