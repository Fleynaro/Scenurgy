import type { SpatialBudget } from "@scenurgy/spatial-solver";
import type { Cell, SiteRequest } from "../model";
import type { SiteFrontier, FrontierStation } from "../frontier";
import { freeboard } from "../flow";
import { containsStation } from "./contracts";
import type { TributaryGrant } from "./tributary-grant";

/** @param p - Signed station. @returns Collision-free key within the bounded
 * local search. Neither global camera address nor block ordinal enters it. */
export const stamp = ([x, z]: Cell) => [x, z].join(":");

/** @param request - Already admitted and checked against the original field.
 * @param source - Unmodified boundary projection, never a new branch.
 * @param grant - Independently installed geography and material authority.
 * @param work - Shared finite charge across unsuccessful proposals.
 * @returns A metric coordinate frame at the named original inlet and
 * bounded reads of unoccupied signed land. No branch is chosen here. */
export function tributaryDomain(
  request: SiteRequest,
  source: SiteFrontier,
  grant: TributaryGrant,
  work: SpatialBudget,
) {
  const { plan } = source;
  if (
    request.frontages !== undefined ||
    plan.districts !== undefined ||
    plan.avenue !== undefined ||
    plan.feeders !== undefined ||
    source.growth ||
    source.drainage !== "headwaters/v2"
  )
    return;
  const names = request.features?.filter((f) => f.kind === "river") ?? [];
  const lane = names.findIndex((f) => f.id === grant.river);
  const at = plan.rivers[lane]?.[0];
  if (!at || names.filter((f) => f.id === grant.river).length !== 1) return;
  const port = source.ports.find(
    (p) =>
      p.kind === "river" && p.feature === grant.river && p.at[0] === at[0] && p.at[1] === at[1],
  );
  const inlet = source.sample(...at);
  if (!port || !inlet.water || inlet.road || port.y !== inlet.y) return;
  const pitch = plan.cellSize,
    spring = grant.springMm / 1000,
    board = freeboard(pitch);
  const rise = spring - port.y;
  if (!(rise > 0 && spring + board <= request.relief)) return;
  const bound = Math.min(48, Math.floor(grant.extentM / pitch));
  const reach = Math.max(3, Math.ceil(grant.reachM / pitch));
  // One level joining span plus a nonzero head reach. The full side
  // envelope includes both banks and is measured in physical metres.
  const slope = grant.gradePermille / 1000;
  if (bound < 12 || reach + 2 >= bound || !(rise <= slope * pitch * (bound - 1))) return;
  const [dx, dz] = port.out;
  const point = (axial: number, right: number): Cell => [
    at[0] + dx * axial + dz * right,
    at[1] + dz * axial - dx * right,
  ];
  const depth = ([x, z]: Cell) => (x - at[0]) * dx + (z - at[1]) * dz;
  const lateral = ([x, z]: Cell) => (x - at[0]) * dz - (z - at[1]) * dx;
  const allowed = (p: Cell) => {
    const depthM = depth(p) * pitch;
    return (
      depthM >= 6 * pitch &&
      depthM <= grant.extentM &&
      depth(p) <= bound &&
      Math.abs(lateral(p)) <= bound &&
      Math.abs(lateral(p)) * pitch <= grant.extentM
    );
  };
  const cache = new Map<string, FrontierStation | null>();
  const read = (p: Cell): FrontierStation | undefined => {
    if (!allowed(p)) return;
    const key = stamp(p);
    if (!cache.has(key)) {
      work.spend(5 + grant.excluded.length);
      const [x, z] = p;
      const blocked = grant.excluded.some((b) => containsStation(b, x, z));
      cache.set(key, blocked ? null : source.sample(x, z));
    }
    return cache.get(key) ?? undefined;
  };
  // V1 exterior pages introduce half-step cuts at the corners of the
  // retained square. Both banks must fit inside the inlet's signed strip;
  // a transverse span cannot continue through those one-sided stencils.
  const withinBank = (p: Cell) => {
    const c = p[dx === 0 ? 0 : 1];
    return c > 0 && c < plan.size - 1;
  };
  return {
    plan,
    port,
    grant,
    pitch,
    bound,
    reach,
    slope,
    spring,
    board,
    rise,
    point,
    depth,
    lateral,
    read,
    work,
    withinBank,
  };
}
export type TributaryDomain = NonNullable<ReturnType<typeof tributaryDomain>>;

/** @param p - Centre. @param visit - Test each incident station exactly once.
 * @returns Whether the eight surrounding cell corners satisfy the predicate.
 * A diagonal encounter can alter the shoreline even without an axial edge. */
export function bankCorners([x, z]: Cell, visit: (q: Cell) => boolean) {
  for (let j = -1; j <= 1; j++)
    for (let i = -1; i <= 1; i++) if ((i || j) && !visit([x + i, z + j])) return false;
  return true;
}
