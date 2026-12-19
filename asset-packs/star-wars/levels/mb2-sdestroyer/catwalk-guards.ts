import type { Vec3 } from "@scenurgy/contracts";
import { Structure, type Detail } from "./modules";

type XZ = readonly [number, number];
type Return = "raked" | "upright";
type RailLeg = Readonly<{ posts: readonly XZ[]; farPost: number }>;
export type CatwalkGuard = Readonly<{
  id: string;
  path: readonly XZ[];
  legs: readonly RailLeg[];
  returns: readonly [Return, Return];
  deck: number;
  topCentre: number;
  railRadius: number;
  uprightRadius: number;
  uprightHeight: number;
}>;

const delta = (a: XZ, b: XZ): XZ => [b[0] - a[0], b[1] - a[1]];
const unit = ([x, z]: XZ): XZ => {
  const n = Math.hypot(x, z);
  if (n < 1e-9) throw new RangeError("Degenerate guard leg");
  return [x / n, z / n];
};
const along = (a: XZ, b: XZ, distance: number): XZ => [a[0] + distance * b[0], a[1] + distance * b[1]];
type Ring = Readonly<{ at: Vec3; across: Vec3; rise: Vec3; weld?: Vec3 }>;
/** Each section carries an orthonormal ring frame. Uphill and vertical
 * returns use the adjacent plan leg for a stable, non-twisting azimuth. */
function ring([x, z]: XZ, y: number, azimuth: XZ, pitch: number, weld?: Vec3): Ring {
  const [a, b] = azimuth;
  return { at: [x, y, z], across: [b, 0, -a], rise: [-a * Math.sin(pitch), Math.cos(pitch), -b * Math.sin(pitch)],
    ...(weld ? { weld } : {}) };
}

function sectionPath(q: CatwalkGuard, far: boolean): Ring[] {
  const out: Ring[] = [], at0 = q.path[0], at1 = q.path[1];
  const end = q.path.at(-1), beforeEnd = q.path.at(-2);
  if (!at0 || !at1 || !end || !beforeEnd || q.path.length !== q.legs.length + 1 || q.path.length < 2
      || !(q.railRadius > 0 && q.topCentre >= 5 * q.railRadius && q.uprightRadius > 0
        && q.uprightHeight > q.topCentre - q.railRadius && q.uprightHeight < q.topCentre))
    throw new RangeError("Invalid surveyed guard dimensions");
  const r = q.railRadius, top = q.deck + q.topCentre;
  const appendReturn = (datum: XZ, inside: XZ, first: boolean, model: Return) => {
    const forward = first ? inside : ([-inside[0], -inside[1]] as const);
    const slope = Math.atan2(2, 1) * (first ? 1 : -1), vertical = (first ? 1 : -1) * Math.PI / 2;
    const foot = ring(along(datum, inside, r), q.deck, forward, vertical);
    const reach = model === "raked" ? 28 * r / 6 : 2 * r, anchor = along(datum, inside, reach);
    const weld: Vec3 | undefined = model === "upright" ? [anchor[0], top - r, anchor[1]] : undefined;
    const horizon = ring(anchor, top, forward, 0, weld);
    // The source measured bases use a horizontal floor seat, even when
    // the side profile leans back into the walking surface.
    const blend = model === "raked"
      ? [
          ring(along(datum, inside, 20 * r / 6), top - 10 * r / 6, forward, slope),
          ring(along(datum, inside, 24 * r / 6), top - 2 * r / 6, forward, slope * 0.55),
        ]
      : Array.from({ length: 4 }, (_, k) => {
          const theta = k * Math.PI / 8;
          // The surveyed bend's inner radius is zero. All four sections
          // intentionally reference the same inner vertex instead of
          // retaining two zero-area quads or adding tiny artificial faces.
          return ring(along(datum, inside, reach - r * Math.cos(theta)),
            top - r + r * Math.sin(theta), forward,
            vertical * (1 - (2 * theta) / Math.PI), weld);
        });
    const positions = far ? [foot, horizon] : [foot, ...blend, horizon];
    out.push(...(first ? positions : positions.reverse()));
  };
  appendReturn(at0, unit(delta(at0, at1)), true, q.returns[0]);
  for (let i = 1; i < q.path.length - 1; i++) {
    const a = q.path[i - 1]!, b = q.path[i]!, c = q.path[i + 1]!;
    const f = unit(delta(a, b)), g = unit(delta(b, c));
    if (Math.abs(f[0] * g[0] + f[1] * g[1]) > 1e-6) throw new RangeError("Guard corner must be square");
    if (far) {
      out.push(ring(b, top, unit([f[0] + g[0], f[1] + g[1]]), 0));
      continue;
    }
    // Source centerline bends on a six-unit radius. A micrometre-scale
    // increase leaves a nonzero bore at the inner analytic sweep.
    const corner = r * 1.0001;
    const centre = along(along(b, f, -corner), g, corner);
    for (let k = 0; k <= 4; k++) {
      const a = k === 4 ? 0 : Math.cos(k * Math.PI / 8);
      const b = k === 0 ? 0 : Math.sin(k * Math.PI / 8);
      const pos = along(along(centre, g, -corner * a), f, corner * b);
      out.push(ring(pos, top, [f[0] * a + g[0] * b, f[1] * a + g[1] * b], 0));
    }
  }
  appendReturn(end, unit(delta(end, beforeEnd)), false, q.returns[1]);
  return out;
}

/** Shared faces and material in every tier. A sparse Far draw does not
 * change real spatial contact. Lower post ends join the walk plate; upper
 * ends intersect the rail's envelope, so neither needs an internal cap. */
function sweep(w: Structure, part: string, path: readonly Ring[], radius: number, steps: number, draw: boolean, solid: boolean) {
  const radial = (q: Ring, angle: number): Vec3 => {
    const a = Math.cos(angle), b = Math.sin(angle), [x, y, z] = q.across, [u, v, w] = q.rise;
    return [x*a+u*b, y*a+v*b, z*a+w*b];
  };
  const shift = ([x,y,z]: Vec3,[a,b,c]: Vec3): Vec3 => [x+radius*a,y+radius*b,z+radius*c];
  for (let i = 1; i < path.length; i++) {
    const p = path[i - 1]!, q = path[i]!;
    const inner = (3 * steps) / 4;
    const mean = ([x,y,z]: Vec3,[u,v,w]: Vec3): Vec3 => [(x+u)*0.5,(y+v)*0.5,(z+w)*0.5];
    const face = (a:Vec3,b:Vec3,c:Vec3,u:Vec3,v:Vec3,t:Vec3) => {
      if (draw) w.curvedFace(part, "conduit", [a,b,c], [u,v,t], solid);
      else w.contactOnlyFace(a,b,c);
    };
    for (let k = 0; k < steps; k++) {
      const j = (k + 1) % steps, a = (k * 2 * Math.PI) / steps, b = (j * 2 * Math.PI) / steps;
      const n = [radial(p,a),radial(p,b),radial(q,b),radial(q,a)] as const;
      const vertex = (r: Ring, v:Vec3, index:number) => index === inner && r.weld ? r.weld : shift(r.at,v);
      const A=vertex(p,n[0],k), B=vertex(p,n[1],j), C=vertex(q,n[2],j), D=vertex(q,n[3],k);
      const welded = p.weld !== undefined && p.weld === q.weld;
      if (welded && k === inner) face(A,B,C,mean(n[0],n[3]),n[1],n[2]);
      else if (welded && j === inner) face(A,C,D,n[0],mean(n[1],n[2]),n[3]);
      else {
        face(A,B,C,n[0],n[1],n[2]);
        face(A,C,D,n[0],n[2],n[3]);
      }
    }
  }
}

export function catwalkGuardModule(w: Structure, q: CatwalkGuard, lod: Detail) {
  const far = lod === 2, path = sectionPath(q, false);
  if (far) {
    sweep(w, q.id + ".rail", sectionPath(q, true), q.railRadius, 4, true, false);
    sweep(w, q.id + ".rail", path, q.railRadius, 12, false, true);
  } else {
    sweep(w, q.id + ".rail", path, q.railRadius, 12, true, true);
  }
  for (const [j, leg] of q.legs.entries()) {
    for (const [i, at] of leg.posts.entries()) {
      const id = q.id + ".upright.s" + j + ".i" + i, z = Math.PI / 2;
      const vertical = [ring(at, q.deck, [1, 0], z), ring(at, q.deck + q.uprightHeight, [1, 0], z)];
      if (far) {
        if (i === leg.farPost) sweep(w, id, vertical, q.uprightRadius, 4, true, false);
        sweep(w, id, vertical, q.uprightRadius, 12, false, true);
      } else sweep(w, id, vertical, q.uprightRadius, 12, true, true);
    }
  }
}

/** Six leg surveys of four continuous source rails. The two ladder mouths
 * of the L use downward-sloped returns; the straight's west end has real
 * upright stock, but no ladder or cross-bar is inferred. */
export function measuredCatwalkGuards(scale: number, o: Vec3): readonly CatwalkGuard[] {
  const point = ([x,z]: XZ): XZ => [(x-o[0])*scale, (z-o[2])*scale];
  const column = (x:number, z:readonly number[]): RailLeg =>
    ({ posts:z.map(v=>point([x,v])), farPost:Math.floor(z.length / 2) });
  const row = (z:number, x:readonly number[]): RailLeg =>
    ({ posts:x.map(v=>point([v,z])), farPost:Math.floor(x.length / 2) });
  const upDown = [-3576,-3544,-3480,-3448,-3384,-3352,-3288,-3256,-3192,-3160] as const;
  const tail = [1904,1936,2000,2032,2096,2128,2192,2224,2288,2320] as const;
  const straight = [3096,3128,3192,3224,3288,3320,3384,3416,3480,3512,3576,3608,3672,3704] as const;
  const guard = (name: string, path: readonly XZ[], legs: readonly RailLeg[], left: Return): CatwalkGuard => ({
    id: "structure.guard.catwalk." + name, path:path.map(point), legs, returns:[left,"raked"],
    deck:(264-o[1])*scale, topCentre:38*scale, railRadius:6*scale, uprightRadius:4*scale, uprightHeight:34*scale,
  });
  return [
    guard("l-outer", [[1670,-3624],[1670,-2926],[2368,-2926]],
      [column(1670,[...upDown,-3096,-3064,-3000,-2968]),row(-2926,[1712,1744,1808,1840,...tail])], "raked"),
    guard("l-inner", [[1786,-3624],[1786,-3042],[2368,-3042]],
      [column(1786,[...upDown,-3120,-3088]),row(-3042,[1832,1864,...tail])], "raked"),
    guard("straight-north", [[3048,-1786],[3752,-1786]], [row(-1786,straight)], "upright"),
    guard("straight-south", [[3048,-1670],[3752,-1670]], [row(-1670,straight)], "upright"),
  ];
}
