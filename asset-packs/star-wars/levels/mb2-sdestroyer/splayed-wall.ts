import type { Vec3 } from "@scenurgy/contracts";
import { Structure, type Paint } from "./modules";

/** Local horizontal pair: along the wall and perpendicular to it, in metres. */
type Station = readonly [u: number, v: number];

/**
 * Visible stock at an oblique room boundary. The primary panel lies at V=0.
 * A shallow lower plinth and upper fascia project toward negative V; stock
 * belonging to neighbouring axial rooms is deliberately not included.
 */
export interface SplayedWall {
  readonly id: string;
  /** Start of the recessed panel at the finished floor. */
  readonly at: Vec3;
  /** Yaw in radians, positive rotation takes local +X toward world -Z. */
  readonly yaw: number;
  readonly length: number;
  readonly height: number;
  readonly plinthHeight: number;
  readonly headerHeight: number;
  /** Positive length of the projection from the recessed wall. */
  readonly inset: number;
  /** A positive start setback shortens only the two projecting bands. */
  readonly frontLead: number;
  /** Optional original miters at the plinth lip; absent in a plain bay. */
  readonly lowerMiters?: readonly [lead: Station, tail: Station];
  readonly coats: readonly [back: Paint, plinth: Paint, header: Paint];
}

/** Apply the loft's one right-handed yaw and translation to local metres.
 * @param o Installed wall frame.
 * @param point Wall-long, floor-relative, normal-depth offsets.
 * @returns World position in metres. */
export function splayedWallPoint(o: SplayedWall, [u, h, v]: Vec3): Vec3 {
  const c = Math.cos(o.yaw), s = Math.sin(o.yaw);
  return [o.at[0] + c * u + s * v, o.at[1] + h, o.at[2] - s * u + c * v];
}

/** Receipts for strict convex fan trimming; the same module may be turned
 * to either room without choosing triangles from a source mesh.
 * @param ring Clockwise from below, local XZ face boundary.
 * @returns Whether every corner is finite and has a positive turn. */
function convex(ring: readonly Station[]) {
  return ring.every(([x, z], i) => {
    const [a, b] = ring[(i + 1) % ring.length]!;
    const [c, d] = ring[(i + 2) % ring.length]!;
    return Number.isFinite(x) && Number.isFinite(z) && (a - x) * (d - b) - (b - z) * (c - a) > 1e-8;
  });
}

/** Emit five signed surfaces using shared procedural opaque steel.
 * Both bands overlap the recessed face in projection, never in 3D.
 * Their outward lips are not extruded into a fake wall behind the next room.
 * @param w Owns indexed draw ranges and static contact.
 * @param o Reusable wall dimensions; excludes cap, end and neighbouring wall stock. */
export function splayedWallModule(w: Structure, o: SplayedWall) {
  const { length, height, plinthHeight, headerHeight, inset, frontLead, lowerMiters } = o;
  if (![...o.at, o.yaw, length, height, plinthHeight, headerHeight, inset, frontLead].every(Number.isFinite)
      || !(length > frontLead && frontLead >= 0 && inset > 0 && plinthHeight > 0
        && headerHeight > 0 && height > plinthHeight + headerHeight))
    throw new RangeError("Invalid splayed wall dimensions");
  const rear0: Station = [0, 0], rear1: Station = [length, 0];
  const front0: Station = [frontLead, -inset], front1: Station = [length, -inset];
  const upper = [rear0, front0, front1, rear1];
  const low = lowerMiters
    ? [rear0, lowerMiters[0], front0, front1, lowerMiters[1], rear1] : upper;
  if (!convex(low) || !convex(upper)) throw new RangeError("Crossed splayed wall returns");

  const p = ([u,v]: Station, y: number) => splayedWallPoint(o, [u,y,v]);
  const face = (suffix: string, paint: Paint, a: Station, b: Station, lowY: number, highY: number) => {
    const id = o.id + "." + suffix;
    // +Y cross +U is -V: front faces look into the room at every yaw.
    const corners = [p(a,lowY),p(a,highY),p(b,highY),p(b,lowY)] as const;
    w.stockFace(id,paint,corners[0],corners[1],corners[2]);
    w.stockFace(id,paint,corners[0],corners[2],corners[3]);
  };
  const lip = (suffix: string, paint: Paint, ring: readonly Station[], y: number, up: boolean) => {
    const id = o.id + "." + suffix;
    const origin = p(ring[0]!,y);
    for (let i=1;i<ring.length-1;i++) {
      const a=p(ring[i]!,y), b=p(ring[i+1]!,y);
      // A positive horizontal ring points -Y in the right-handed 3D frame.
      w.stockFace(id,paint,origin,up?b:a,up?a:b);
    }
  };
  const [back, plinth, header] = o.coats;
  face("recess",back,rear0,rear1,0,height);
  face("plinth",plinth,front0,front1,0,plinthHeight);
  face("header",header,front0,front1,height-headerHeight,height);
  lip("plinth.return",plinth,low,plinthHeight,true);
  lip("header.return",header,upper,height-headerHeight,false);
}

/** East service-side diagonal between X4824/Z-3416 and X5208/Z-3032.
 * Positions are survey dimensions; bands come from two parallel section
 * lines (X-Z=8240 and 8272), not copied vertices or a copied material.
 * @param scale Metres per source unit.
 * @param origin Survey-frame origin in source units.
 * @returns The single verified occurrence in the original layout. */
export function measuredSplayedWall(scale: number, origin: Vec3): SplayedWall {
  const m = (n: number) => n * scale;
  return {
    id: "structure.wall.splayed-east-side",
    at: [m(4824-origin[0]),m(8-origin[1]),m(-3416-origin[2])],
    yaw: -Math.PI/4,length:m(384*Math.SQRT2),height:m(376),
    plinthHeight:m(56),headerHeight:m(88),inset:m(16*Math.SQRT2),frontLead:m(8*Math.SQRT2),
    lowerMiters: [
      [m(-4*Math.SQRT2),m(-4*Math.SQRT2)],
      [m(392*Math.SQRT2),m(-8*Math.SQRT2)],
    ],
    coats: ["bulkhead","frame","bulkhead"],
  };
}
