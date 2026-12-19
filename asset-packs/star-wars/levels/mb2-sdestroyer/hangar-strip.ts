import type { Vec3 } from "@scenurgy/contracts";
import { Structure, type Paint } from "./modules";

/** An open-ended trough inside an existing pair of architectural ribs.
 * The upper longitudinal edges are on the ribs' lower bearings; the
 * narrower optical face is below them. Nothing spans the surrounding roof
 * or impersonates a point light. Dimensions here are root-local metres. */
export type HangarStrip = Readonly<{
  id: string;
  /** Midpoint of the first upper bearing, before the downward recess. */
  at: Vec3;
  yaw: number;
  length: number;
  opening: number;
  lens: number;
  drop: number;
  surround: Paint;
  face: Paint;
}>;

export function hangarStripPoint(o:HangarStrip,[u,y,v]:Vec3):Vec3 {
  const c=Math.cos(o.yaw),s=Math.sin(o.yaw);
  return [o.at[0]+c*u+s*v,o.at[1]+y,o.at[2]-s*u+c*v];
}

export function hangarStripModule(w: Structure, o: HangarStrip, profile:"both"|"left-only"="both") {
  const { at, yaw, length, opening, lens, drop } = o;
  if (![...at, yaw, length, opening, lens, drop].every(Number.isFinite) ||
      !(length > 0 && opening > lens && lens > 0 && drop > 0))
    throw new RangeError("Invalid hangar strip section");
  const p = (u:number,y:number,v:number) => hangarStripPoint(o,[u,y,v]);
  const quad = (suffix: string, paint: Paint, a: Vec3, b: Vec3, c: Vec3, d: Vec3) => {
    const id = o.id + "." + suffix;
    w.stockFace(id, paint, a, b, c);
    w.stockFace(id, paint, a, c, d);
  };
  const aperture = opening / 2, window = lens / 2;
  const left0 = p(0, -drop, -window), left1 = p(length, -drop, -window);
  const right0 = p(0, -drop, window), right1 = p(length, -drop, window);
  // Matching corners share exact vertices instead of separate inset slabs.
  quad("splay.left", o.surround, p(0, 0, -aperture), p(length, 0, -aperture), left1, left0);
  if(profile==="both")quad("splay.right", o.surround, right0, right1, p(length, 0, aperture), p(0, 0, aperture));
  quad("lens", o.face, left0, left1, right1, right0);
}

/** The continuous two-sided roof bays. One-sided light and end-bearing
 * assemblies are resolved separately in hangar-aft-fixture.ts. */
export function measuredHangarStrips(scale: number, origin: Vec3): readonly HangarStrip[] {
  const m = (n: number) => n * scale;
  return ([
    ["west", 1240, 4392, -3560],
    ["west", 1176, 4392, -3048],
    ["west", 1176, 4392, -2536],
    ["west", 1176, 4392, -2024],
    ["west", 1176, 4392, -1512],
    ["central", 2176, 4352, 160],
    ["central", 2176, 4352, 672],
    ["central", 2176, 4352, 1184],
  ] as const).map(([bay, x, end, z]) => ({
    id: "structure.hangar-strip." + bay + ".x" + x + ".z" + z,
    at: [m(x - origin[0]), m(1432 - origin[1]), m(z - origin[2])],
    yaw: 0,
    length: m(end - x),
    opening: m(72),
    lens: m(24),
    drop: m(24),
    surround: "bulkhead",
    face: "hangar-strip",
  }));
}
