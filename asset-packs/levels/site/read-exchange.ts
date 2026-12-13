import { meshLimits } from "@scenurgy/generation/routes/mesh";
import {
  sitePose,
  siteRangeBehavior,
  type SiteGeometry,
  type SiteItem,
  type SitePlacement,
  type SitePlan,
  type SiteSurveySpecialist,
} from "@scenurgy/settlement-pack";
import { curved, fans, reachable } from "./branches";
import { acceptStepFace } from "./read-steps";
import { point } from "./readback";

/** A supplier owns a single half-strip. No caller can send unverified
 * vertices or reposition the landing. Normals point outwards from each
 * parcel: -Z on a departure, +Z on a receiving floor. */
export interface UpperSocket {
  readonly side: -1 | 1;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}
export const crossing = "transfer";

/** @param mesh - Local, single-owner delivered tier.
 * @param item - Resolved owner. @param source - Exact floor identity.
 * @param port - Immutable installed profile.
 * @returns Evidence from the named landing through the last two real
 * triangles. Agreement within a walking tolerance is insufficient at
 * the outer lip: both opposed edge vertices must match bit for bit. */
export function receives(mesh: SiteGeometry, item: SiteItem, source: string, port: UpperSocket) {
  const { x, side, width } = port,
    step = mesh.coverage.cellSize;
  const y = Math.fround(port.y),
    end = (side * item.depth * step) / 2;
  const fan = fans(mesh, /^cell\.((?!core\.)[^.]+)\.floor\.deck$/u)?.get(source);
  if (
    !fan ||
    curved(fan) !== false ||
    fan.at[0] !== x ||
    fan.at[1] !== y ||
    mesh.owners.length !== 1 ||
    mesh.owners[0]?.id !== item.id ||
    mesh.bounds.min[1] !== 0 ||
    (side === 1 ? mesh.bounds.max[2] : mesh.bounds.min[2]) !== end
  )
    return false;
  const lip = side * Math.max(...fan.rim.map((p) => side * p[2]));
  if ((end - lip) * side < 0.5) return false;
  const panel = {
    x: x - width / 2,
    X: x + width / 2,
    z: Math.min(lip, end),
    Z: Math.max(lip, end),
    y,
    Y: y,
    landing: false,
    seen: 0,
  };
  const crown = Math.fround(port.y + port.height);
  const roof = { ...panel, y: crown, Y: crown };
  // Read the actual cheek panels down to grade. Rotate vertical faces
  // (z,y) into the step reader's (x,z) chart; opposite banks need
  // opposite winding. Missing one triangle on either half is a gap.
  const cheek = () => ({ ...panel, x: panel.z, X: panel.Z, z: 0, Z: y, y: 0, Y: 0 });
  const left = cheek(),
    right = cheek();
  const base = "link." + crossing;
  const deck = base + ".bay.0.floor.deck";
  const soffit = base + ".bay.0.ceiling.wall";
  const wall = base + ".base";
  const floor = "cell." + source + ".floor.deck";
  for (const batch of mesh.batches)
    for (const span of batch.parts) {
      const slot = span.part;
      if (slot !== floor && slot !== deck && slot !== soffit && slot !== wall) continue;
      const { solid, opaque } = siteRangeBehavior(batch, span);
      if (!solid || !opaque) return false;
      if (slot === floor) continue;
      for (let i = span.firstFace * 3; i < 3 * (span.firstFace + span.faceCount); i += 3) {
        const tri = [point(batch, i), point(batch, i + 1), point(batch, i + 2)];
        const bank = tri[0]?.[0];
        const plate =
          slot === soffit ? roof : slot === deck ? panel : bank === panel.x ? left : right;
        if (slot === wall) {
          if ((bank !== panel.x && bank !== panel.X) || tri.some((p) => p[0] !== bank))
            return false;
          for (const [j, [, b, c]] of tri.entries()) tri[j] = [c, 0, b];
        }
        if (plate === left || plate === roof) tri.reverse();
        if (
          tri.some(
            ([a, b, c]) =>
              b !== plate.y || (a !== plate.x && a !== plate.X) || (c !== plate.z && c !== plate.Z),
          ) ||
          !acceptStepFace(plate, tri)
        )
          return false;
      }
    }
  return (
    [panel, roof, left, right].every((p) => p.seen === 15) &&
    reachable(crossing, fan.at, [x, y, end], mesh, source, null)
  );
}

/** @param body - Local pose already independently matched to its request.
 * @param plan - One signed survey. @param port - Half-port of that exact recipe.
 * @returns The common aperture, using the receiving convention for normal.
 * Match the threshold in world coordinates, not just the nearest centre or
 * an approximate Y. Check the installed rigid transform and Float32 path. */
function aperture(body: SitePlacement, plan: SitePlan, port: UpperSocket) {
  const { x, y, width, height, side } = port,
    step = plan.cellSize;
  if (body.bay || body.interiorInset || body.joint || body.support !== "land") return;
  const origin = sitePose(body, step),
    half = (plan.size * step) / 2;
  const angle = (origin.turn * Math.PI) / 2,
    c = Math.cos(angle),
    s = Math.sin(angle);
  const z = (side * body.depth * step) / 2;
  const level = body.y + y;
  if (
    Math.fround(body.y + Math.fround(y)) !== level ||
    Math.fround(body.y + Math.fround(y + height)) !== level + height
  )
    return;
  const frame = [level, level + height];
  for (const a of [x - width / 2, x + width / 2]) {
    const X = origin.x - half + a * Math.round(c) + z * Math.round(s);
    const Z = origin.z - half - a * Math.round(s) + z * Math.round(c);
    if (
      Math.fround(origin.x - half + a * c + z * s) !== X ||
      Math.fround(origin.z - half - a * s + z * c) !== Z
    )
      return;
    frame.push(X, Z);
  }
  if (
    frame.some((m) => Math.fround(m) !== m || !Number.isSafeInteger(m * meshLimits.ticksPerMetre))
  )
    return;
  return [origin.turn, ...frame].join("/");
}

/** @param version - Same sealed pin as both locally measured stock rows.
 * @param resolve - Lookup by effective recipe capability and graph choice,
 * never a role ID, zone name, seed or an assertion in an archive.
 * @returns A mandatory postcondition even when no datum predicate exists.
 * A missing, ambiguous, misaligned or orphan opening rejects the *whole*
 * candidate. At most one lookup per owner in the bounded survey. */
export function pairSockets(
  version: string,
  resolve: (body: SiteItem) => UpperSocket | undefined,
): SiteSurveySpecialist {
  return {
    id: "rooms:pairedOpenings",
    version,
    description: "Require one supported opposing receiver on every raised aperture.",
    project(_request, plan) {
      return {
        goals: [],
        methods: new Map(),
        check() {
          const sides = new Map<string, number>();
          const refused = { kind: "Unresolved", reason: "RejectedAssignment" } as const;
          for (const body of plan.placed) {
            const port = resolve(body);
            if (!port) continue;
            const key = aperture(body, plan, port);
            if (!key) return refused;
            const bit = port.side === 1 ? 1 : 2;
            const seen = sides.get(key) ?? 0;
            if (seen & bit) return refused;
            sides.set(key, seen | bit);
          }
          for (const pair of sides.values()) if (pair !== 3) return refused;
          return true;
        },
      };
    },
  };
}
