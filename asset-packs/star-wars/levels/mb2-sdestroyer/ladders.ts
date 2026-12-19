import type { Vec3 } from "@scenurgy/contracts";
import { Structure, type Detail, type Paint, type Profile } from "./modules";

export type Ladder = Readonly<{
  id: string;
  at: Vec3;
  /** Local +v points onto the landing; the rungs project to the -v side. */
  yaw: number;
  landing: number;
  railRise: number;
  railHalfSpacing: number;
  railRadiusAcross: number;
  railRadiusAlong: number;
  rungCount: number;
  firstRung: number;
  rungPitch: number;
  rungRadius: number;
  rungStandOff: number;
  footWidth: number;
  footHeight: number;
  footBack: number;
  footFront: number;
  finish: Paint;
}>;

export function ladderPoint({ at, yaw }: Ladder, [u, h, v]: Vec3): Vec3 {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return [at[0] + c * u - s * v, at[1] + h, at[2] + s * u + c * v];
}

/** Separate round stock bars and two rail shafts. This is
 * passive geometry and invariant contact, not an animation or a climbing
 * trigger. Support plates seat onto the measured deck. Rail and rung ends
 * overlap mechanically inside the stock rather than meeting in mid-air. */
export function ladderModule(w: Structure, p: Ladder, lod: Detail = 0) {
  const {
    id, yaw, at, landing, railRise, railHalfSpacing, railRadiusAcross, railRadiusAlong, rungCount,
    firstRung, rungPitch, rungRadius, rungStandOff, footWidth, footHeight, footBack, footFront, finish,
  } = p;
  const scalars = [yaw, ...at, landing, railRise, railHalfSpacing, railRadiusAcross, railRadiusAlong,
    firstRung, rungPitch, rungRadius, rungStandOff, footWidth, footHeight, footBack, footFront];
  const lastRung = firstRung + rungPitch * (rungCount - 1);
  if (!scalars.every(Number.isFinite) || !Number.isInteger(rungCount) || rungCount < 1 || rungCount > 30
      || !(railRise >= landing && landing > 0 && footHeight > 0 && firstRung - rungRadius > footHeight
        && lastRung + rungRadius < landing && rungRadius > 0 && rungPitch > 2 * rungRadius
        && railHalfSpacing > railRadiusAcross && railRadiusAcross > 0 && railRadiusAlong > 0
        && rungStandOff >= rungRadius && rungStandOff < railRadiusAlong
        && footWidth > 2 * railRadiusAcross && footBack >= railRadiusAlong
        && footFront >= railRadiusAlong)) throw new RangeError("Invalid passive ladder envelope");
  const P = (u: number, h: number, v: number) => ladderPoint(p, [u, h, v]);
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const N = (u: number, y: number, v: number): Vec3 => [c * u - s * v, y, s * u + c * v];
  const contactSegments = 12; // 1.7 mm maximum chord error at the 50 mm rung radius
  // Multiples of four retain every surveyed circular/elliptical extreme.
  const drawSegments = lod === 2 ? 8 : contactSegments;
  const tube = (part: string, vertical: boolean, lo: number, hi: number, t: number, v: number, a: number, b: number) => {
    const point = (line: number, f: number): Vec3 => vertical
      ? P(t + a * Math.sin(f), line, v + b * Math.cos(f))
      : P(line, t + a * Math.cos(f), v + b * Math.sin(f));
    const direction = (f: number): Vec3 => vertical
      ? N(Math.sin(f) / a, 0, Math.cos(f) / b)
      : N(0, Math.cos(f) / a, Math.sin(f) / b);
    const centre = (line: number): Vec3 => vertical ? P(t, line, v) : P(line, t, v);
    const section = (i: number, steps: number) => {
      const q = (i * 2 * Math.PI) / steps, r = (((i + 1) % steps) * 2 * Math.PI) / steps;
      return {
        points: [point(lo, q), point(lo, r), point(hi, r), point(hi, q)] as const,
        normals: [direction(q), direction(r), direction(r), direction(q)] as const,
      };
    };
    const combined = drawSegments === contactSegments;
    for (let i = 0; i < drawSegments; i++) {
      const { points, normals } = section(i, drawSegments);
      const [, , c, d] = points;
      w.curvedPanel(part, finish, points, normals, combined);
      // Rail tops are exposed; their bottom closes against the foot plate.
      // Both ends of each rung run into the rails and need no trapped caps.
      if (vertical) {
        if (combined) w.stockFace(part, finish, centre(hi), d, c);
        else w.facet(part, finish, centre(hi), d, c);
      }
    }
    if (!combined) {
      for (let i = 0; i < contactSegments; i++) {
        const { points: [a, b, c, d] } = section(i, contactSegments);
        w.contactOnlyFace(a, b, c);
        w.contactOnlyFace(a, c, d);
        if (vertical) w.contactOnlyFace(centre(hi), d, c);
      }
    }
  };
  for (const side of [-1, 1] as const) {
    const u = side * railHalfSpacing, key = side < 0 ? "left" : "right";
    const a = u - footWidth / 2, b = u + footWidth / 2;
    const foot: Profile = [a, b, -footBack, footFront, -footBack, footFront];
    // Same seat as the source toe plate at y16. Stop the rail at the plate
    // top; the visible shaft and the footprint are unbroken.
    w.prism(id + ".foot." + key, "frame", foot, (x, z, d) => P(x, footHeight - d, z),
      footHeight, true, true, { coveredBack: true });
    tube(id + ".rail." + key, true, footHeight, railRise, u, 0, railRadiusAcross, railRadiusAlong);
  }
  for (let i = 0; i < rungCount; i++) {
    const h = firstRung + rungPitch * i;
    tube(id + ".rung.r" + i, false, -railHalfSpacing, railHalfSpacing, h, -rungStandOff, rungRadius, rungRadius);
  }
}

/** Measured worldspawn hand-ladder components. Survey matched all seven
 * stock bars and the foot plates in each basis. The straight catwalk's
 * west mouth has a deck lip but no ladder; intentionally not duplicated. */
export function measuredCatwalkLadders(scale: number, o: Vec3): readonly Ladder[] {
  const u = (n: number) => n * scale;
  return [
    [1728, -3624, 0],
    [2368, -2984, Math.PI / 2],
    [3752, -1728, Math.PI / 2],
  ].map(([x, z, yaw], i) => {
    if (x === undefined || z === undefined || yaw === undefined) throw new RangeError("Missing ladder datum");
    return {
      id: "structure.ladder.catwalk.s" + i,
      at: [u(x - o[0]), u(8 - o[1]), u(z - o[2])],
      yaw, landing: u(264 - 8), railRise: u(272 - 8),
      railHalfSpacing: u(28), railRadiusAcross: u(4), railRadiusAlong: u(8),
      rungCount: 7, firstRung: u(52 - 8), rungPitch: u(32), rungRadius: u(4), rungStandOff: u(4),
      footWidth: u(24), footHeight: u(8), footBack: u(16), footFront: u(8), finish: "conduit",
    };
  });
}
