import type { GalleryStage } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { Structure, type Detail, type Paint, type Profile } from "./modules";

/** An orthogonal pipe across one service ceiling, then a quarter elbow.
 * Coordinates are metre offsets; radius is the tube’s outer radius, not the
 * elbow centre-line radius. At the surveyed elbow they are equal. */
export interface Conduit {
  readonly id: string;
  readonly start: Vec3;
  readonly bendCentre: Vec3;
  readonly endZ: number;
  readonly bend: number;
  readonly radius: number;
  readonly ceilingY: number;
  readonly supports: readonly Vec3[];
}
type Ring = Readonly<{ at: Vec3; radialX: number; radialZ: number }>;
type XZ = readonly [x: number, z: number];

/** An asymmetric chamfer in the same convention as a rectangular coffer.
 * Order is increasing polar angle from the north-west horizontal edge;
 * each station is a paired ring. No source triangulation is preserved. */
export interface Coffer {
  readonly id: string;
  readonly border: readonly XZ[];
  readonly lens: readonly XZ[];
  readonly underY: number;
  readonly lensY: number;
  readonly mountY: number;
}
/** A downward-facing panel below opaque structural stock. Width and length
 * are known independently from coffer and pipe clearances. */
export interface Soffit {
  readonly id: string;
  readonly p: Profile;
  readonly y: number;
  readonly thickness: number;
}
export interface Systems {
  readonly soffit: Soffit;
  readonly conduit: Conduit;
  readonly coffer: Coffer;
}

/** Private handoff data: two orthogonal measured cylinder axes, one swept
 * quarter arc, mounted to the contiguous Y=384 ceiling plane recovered
 * from the original 13 coplanar triangles. Hangers are clean new stock,
 * not inferred screw geometry; mount sites were probed at this ceiling. */
export function measuredSystems(metresPerUnit: number, surveyOrigin: Vec3): Systems {
  const mm = (n: number) => n * metresPerUnit;
  const p = ([x, y, z]: Vec3): Vec3 => [
    mm(x - surveyOrigin[0]),
    mm(y - surveyOrigin[1]),
    mm(z - surveyOrigin[2]),
  ];
  const flat = ([x, z]: XZ): XZ => [mm(x - surveyOrigin[0]), mm(z - surveyOrigin[2])];
  const [x0, z0] = flat([2256, -5272]),
    [x1, z1] = flat([3744, -4136]);
  const y = p([0, 384, 0])[1];
  return {
    soffit: { id: "structure.soffit.service", p: [x0, x1, z0, z1, z0, z1], y, thickness: 0.14 },
    conduit: {
      id: "structure.pipe.elbow",
      start: p([2264, 336, -4456]),
      bendCentre: p([3648, 336, -4488]),
      endZ: p([0, 336, -5264])[2],
      bend: mm(32),
      radius: mm(32),
      ceilingY: y,
      supports: [
        p([2432, 336, -4456]),
        p([2783, 336, -4456]),
        p([3129, 336, -4456]),
        p([3475, 336, -4456]),
        p([3680, 336, -4682]),
        p([3680, 336, -4973]),
      ],
    },
    coffer: {
      id: "structure.luminaire.workroom",
      border: (
        [
          [2616, -5120],
          [3384, -5120],
          [3576, -4936],
          [3576, -4672],
          [3392, -4480],
          [2624, -4480],
          [2432, -4664],
          [2432, -4928],
        ] satisfies XZ[]
      ).map(flat),
      lens: (
        [
          [2616, -5104],
          [3384, -5104],
          [3560, -4936],
          [3560, -4672],
          [3392, -4496],
          [2624, -4496],
          [2448, -4664],
          [2448, -4928],
        ] satisfies XZ[]
      ).map(flat),
      underY: p([0, 368, 0])[1],
      lensY: p([0, 376, 0])[1],
      mountY: y,
    },
  };
}

/** Compute arc stations with exact end tangents, even at Far. Stem and
 * outgoing run own endpoint rings; the bend owns only intermediate spans.
 * Ring normals point away from the centre of the turn, keeping seams
 * rotationally aligned and the curved side of the elbow outside. */
export function elbows(q: Conduit, count: number): readonly Ring[] {
  if (!(Number.isInteger(count) && count >= 2 && count <= 32 && q.bend >= q.radius && q.radius > 0))
    throw new RangeError("Unsupported conduit section");
  const [x, y, z] = q.bendCentre;
  const arc = Array.from({ length: count + 1 }, (_, i) => {
    const s = i === 0 ? 0 : i === count ? 1 : Math.sin(((i / count) * Math.PI) / 2);
    const c = i === 0 ? 1 : i === count ? 0 : Math.cos(((i / count) * Math.PI) / 2);
    return { at: [x + s * q.bend, y, z + c * q.bend] as Vec3, radialX: s, radialZ: c };
  });
  return [
    { at: q.start, radialX: 0, radialZ: 1 },
    ...arc,
    { at: [x + q.bend, y, q.endZ], radialX: 1, radialZ: 0 },
  ];
}
/** One sweep section point. The y term and outward direction span a
 * perpendicular ring with the same section phase at every bend station. */
function sample(r: Ring, radius: number, index: number, count: number): Vec3 {
  // Angle zero is physically up at all levels; include it in each profile.
  const t = (2 * Math.PI * (index % count)) / count,
    d = Math.sin(t) * radius;
  return [r.at[0] + d * r.radialX, r.at[1] + Math.cos(t) * radius, r.at[2] + d * r.radialZ];
}
/** Unit surface normal from the transported circular profile. Ring phase at
 * the bend endpoints is exactly the straight leg phase, avoiding a shading
 * discontinuity between pieces even when the paint or LOD changes. */
export function conduitNormal(r: Ring, index: number, count: number): Vec3 {
  const t = (2 * Math.PI * (index % count)) / count;
  return [r.radialX * Math.sin(t), Math.cos(t), r.radialZ * Math.sin(t)];
}
function section(
  w: Structure,
  id: string,
  a: Ring,
  b: Ring,
  radius: number,
  n: number,
  paint: Paint,
) {
  for (let j = 0; j < n; j++)
    w.curvedPanel(
      id,
      paint,
      [
        sample(a, radius, j, n),
        sample(a, radius, j + 1, n),
        sample(b, radius, j + 1, n),
        sample(b, radius, j, n),
      ],
      [
        conduitNormal(a, j, n),
        conduitNormal(a, j + 1, n),
        conduitNormal(b, j + 1, n),
        conduitNormal(b, j, n),
      ],
    );
}

/** Build a smooth bounded-radius ribbon pipe with deterministic curved-ring
 * tessellation. Each collar owns its own geometry and pylon. No lighting
 * or route collider is inferred from the pipe’s raw UV material. */
export function conduitModule(w: Structure, q: Conduit, lod: Detail) {
  // For a 0.4 m radius, 32 subdivisions give <2 mm maximum chord error.
  const n = ([32, 12, 8] as const)[lod],
    path = elbows(q, ([16, 8, 4] as const)[lod]);
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i];
    if (!a || !b) continue;
    section(
      w,
      q.id + (i === 1 ? ".inlet" : i === path.length - 1 ? ".outlet" : ".bend"),
      a,
      b,
      q.radius,
      n,
      "conduit",
    );
  }
  const first = path[0],
    last = path.at(-1);
  if (!first || !last) throw new Error("Empty conduit");
  for (let i = 0; i < n; i++) {
    w.facet(
      q.id + ".cap.in",
      "frame",
      first.at,
      sample(first, q.radius, i + 1, n),
      sample(first, q.radius, i, n),
    );
    w.facet(
      q.id + ".cap.out",
      "frame",
      last.at,
      sample(last, q.radius, i, n),
      sample(last, q.radius, i + 1, n),
    );
  }
  const band = 0.052,
    plate = 0.076,
    rib = q.radius + 0.016,
    rod = 0.034; // millimetre-sized fabricated fasteners
  for (const [i, at] of q.supports.entries()) {
    const [x, y, z] = at,
      runsAlongX = x < q.bendCentre[0],
      iPath = q.id + ".hanger.h" + i;
    const A: Ring = {
      at: [x - (runsAlongX ? band : 0), y, z + (runsAlongX ? 0 : band)],
      radialX: runsAlongX ? 0 : 1,
      radialZ: runsAlongX ? 1 : 0,
    };
    const B: Ring = {
      at: [x + (runsAlongX ? band : 0), y, z - (runsAlongX ? 0 : band)],
      radialX: A.radialX,
      radialZ: A.radialZ,
    };
    section(w, iPath + ".collar", A, B, rib, n, "frame");
    for (let j = 0; j < n; j++) {
      w.panel(
        iPath + ".collar.front",
        "frame",
        sample(A, q.radius, j, n),
        sample(A, rib, j, n),
        sample(A, rib, j + 1, n),
        sample(A, q.radius, j + 1, n),
      );
      w.panel(
        iPath + ".collar.back",
        "frame",
        sample(B, q.radius, j + 1, n),
        sample(B, rib, j + 1, n),
        sample(B, rib, j, n),
        sample(B, q.radius, j, n),
      );
    }
    const mountTo = q.ceilingY,
      mountFrom = y + q.radius + 0.005;
    if (!(mountTo > mountFrom + 0.018)) throw new RangeError("Conduit hanger has no clearance");
    // Seat the threaded rod slightly into collar stock, and terminate the
    // mounting plate at the actual ceiling. A decorative chain would float.
    const lift =
      (half: number) =>
      (u: number, v: number, d: number): Vec3 => [u, v, z + d - half];
    const rect = (a: number, b: number, c: number, d: number): Profile => [a, b, c, d, c, d];
    w.prism(
      iPath + ".rod",
      "frame",
      rect(x - rod, x + rod, mountFrom, mountTo),
      lift(rod),
      2 * rod,
      true,
      false,
    );
    w.prism(
      iPath + ".plate",
      "frame",
      rect(x - plate, x + plate, mountTo - 0.018, mountTo),
      lift(plate),
      2 * plate,
      true,
      false,
    );
  }
}

/** A panel of physical ceiling stock, extending up into its opaque side,
 * not down into floor clearance. The lower normal points toward the room. */
export function soffitModule(w: Structure, s: Soffit) {
  w.prism(s.id, "bulkhead", s.p, (u, v, d) => [u, s.y + d, v], s.thickness, false);
}
const vertex = ([x, z]: XZ, y: number): Vec3 => [x, y, z];

/** Build per-edge sockets and a separate luminous sheet. Use stock rims
 * instead of representing a light as floating alpha imagery. The face is
 * downward-facing because the 2D XZ sweep has a positive signed area. */
export function cofferModule(w: Structure, c: Coffer, lod: Detail) {
  const n = c.lens.length;
  if (n !== 8 || c.border.length !== n || !(c.underY < c.lensY && c.lensY < c.mountY))
    throw new RangeError("Invalid ceiling coffer profile");
  const centre: Vec3 = [
    c.lens.reduce((a, v) => a + v[0], 0) / n,
    c.lensY,
    c.lens.reduce((a, v) => a + v[1], 0) / n,
  ];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n,
      a = c.border[i],
      b = c.border[j],
      d = c.lens[i],
      e = c.lens[j];
    if (!a || !b || !d || !e) throw new Error("Incomplete coffer section");
    const id = c.id + ".rim.e" + i,
      A = vertex(a, c.underY),
      B = vertex(b, c.underY),
      D = vertex(d, c.underY),
      E = vertex(e, c.underY);
    w.panel(id, "frame", A, B, E, D);
    w.panel(id + ".outside", "frame", A, vertex(a, c.mountY), vertex(b, c.mountY), B);
    w.panel(id + ".reveal", "bulkhead", D, E, vertex(e, c.lensY), vertex(d, c.lensY));
    w.facet(c.id + ".lens", "diffuser", centre, vertex(d, c.lensY), vertex(e, c.lensY));
  }
  if (lod !== 2) {
    // Integrate the segmented frame with two lens divisions, not a second
    // coplanar source face. A 1 cm lip forces distinct highlight geometry.
    const x = c.lens.map((p) => p[0]),
      z = c.lens.map((p) => p[1]),
      w0 = Math.max(...x) - Math.min(...x),
      d0 = Math.max(...z) - Math.min(...z);
    for (const side of [-1, 1]) {
      const u = centre[0] + side * w0 * 0.16,
        v0 = centre[2] - d0 * 0.485,
        v1 = centre[2] + d0 * 0.485;
      w.prism(
        c.id + ".divider." + String(side < 0 ? "left" : "right"),
        "frame",
        [u - 0.018, u + 0.018, v0, v1, v0, v1],
        (a, b, d) => [a, c.lensY - 0.01 + d, b],
        0.01,
        false,
        false,
      );
    }
  }
}

/** Two finite practical samples of the fixed coffer aperture. Offsets are
 * interior to the real lens polygon and 0.19 m below it. They are stage
 * lighting, not colour or lighting baked into part stock or geometry. */
export function cofferLights(c: Coffer): NonNullable<GalleryStage["lights"]> {
  const x = c.lens.reduce((a, v) => a + v[0], 0) / c.lens.length;
  const zz = c.lens.map((v) => v[1]),
    z0 = Math.min(...zz),
    z1 = Math.max(...zz),
    span = z1 - z0;
  return [0.27, 0.72].map((t, i) => ({
    id: c.id + ".practical." + i,
    at: [x, c.lensY - 0.19, z0 + t * span],
    color: 0xd6e5ff,
    // Stands in for a broad diffuser (~7.6 m long), not a tiny pin light.
    range: span * 2.1,
    intensity: span ** 2 * (i === 0 ? 1.42 : 1.56),
  }));
}
