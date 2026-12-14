import { meshLimits } from "@scenurgy/generation/routes/mesh";
import type { SiteItem, SitePlan, SitePlacement } from "./model";
import type { SiteSurveySpecialist } from "./assessment";
import type { SiteStockRecipe } from "../builders/site/stock";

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

export interface RaisedSocket extends UpperSocket {
  readonly contract: "opposed-upper/v1";
}

/** @param expected - Provider-owned local aperture, never supplied by an author.
 * @param installed - Immutable catalog row read by the host at both detail tiers.
 * @returns Whether the native proof and the compulsory whole-survey proof are
 * for that same aperture. No equality based on object identity survives restore. */
export function sameRaisedSocket(
  expected: RaisedSocket | undefined,
  installed: RaisedSocket | undefined,
): boolean {
  return expected === undefined
    ? installed === undefined
    : installed !== undefined &&
        Object.is(expected.contract, installed.contract) &&
        expected.side === installed.side &&
        expected.x === installed.x &&
        expected.y === installed.y &&
        expected.width === installed.width &&
        expected.height === installed.height;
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
  // Joint, bay and phase shifts have been refused above: the owner is
  // centred in its parcel, with +Z facing its unmodified placement turn.
  const origin = { x: (body.at[0] + 0.5) * step, z: (body.at[1] + 0.5) * step, turn: body.turn },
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

/** @param id - Installed assessment identity. @param version - Same sealed pin as both locally measured stock rows.
 * @param resolve - Lookup by effective recipe capability and graph choice,
 * never a role ID, zone name, seed or an assertion in an archive.
 * @returns A mandatory postcondition even when no datum predicate exists.
 * A missing, ambiguous, misaligned or orphan opening rejects the *whole*
 * candidate. At most one lookup per owner in the bounded survey. */
export function pairSockets(
  id: string,
  version: string,
  resolve: (body: SiteItem) => UpperSocket | undefined,
): SiteSurveySpecialist {
  return {
    id,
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

/** @param rows - Exact installed implementations, including their sealed
 * local receiver and the opt-in phase. Only a named directed edge may open
 * the sending half. A recipient is an independent dry owner, never an
 * implicit hole in the terrain, a raised ground placement, or a second writer.
 * @returns A mandatory proof on every survey that uses either half, including
 * restoration. An installer cannot omit it by leaving its assessments empty. */
export function raisedAssessment(
  rows: ReadonlyMap<string, SiteStockRecipe>,
): SiteSurveySpecialist | undefined {
  let enabled = false;
  for (const row of rows.values()) {
    const p = row.raisedSocket;
    if (p === undefined) continue;
    if (
      Object.keys(p).sort().join(",") !== "contract,height,side,width,x,y" ||
      !Object.is(p.contract, "opposed-upper/v1") ||
      ![p.x, p.width, p.height].every((v) => Number.isFinite(v) && Number.isSafeInteger(v * 16)) ||
      Math.abs(p.x) > 64 ||
      !Number.isFinite(p.y) ||
      p.y < 1 ||
      p.y > 32 ||
      p.width < 1 ||
      p.width > 9 ||
      p.height < 2.3 ||
      p.height > 7 ||
      row.water ||
      row.groundJoint ||
      row.approaches ||
      row.verifySlots !== "native/v1" ||
      typeof row.verify !== "function" ||
      (p.side === -1
        ? row.graphSelection?.maxEdges !== 1
        : !Object.is(p.side, 1) ||
          row.entrance ||
          row.useApproach ||
          row.graphOperation !== undefined)
    )
      throw RangeError("Invalid raised aperture contract");
    enabled = true;
  }
  if (!enabled) return;
  return pairSockets("site:pairedUpper", "1.0.0", (item) => {
    const row = rows.get(item.form);
    const p = row?.raisedSocket;
    if (!p || p.side === 1) return p;
    const named = item.topology?.selection;
    return named && named.operation === row.graphSelection?.operation && named.edges.length === 1
      ? p
      : undefined;
  });
}
