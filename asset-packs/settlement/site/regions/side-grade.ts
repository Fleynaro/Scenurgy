import type { SiteFrontier } from "../frontier";
import type { FrontageZone, StreetPlot } from "./contracts";

/** Consent applies to this service only, not to every neighbour using
 * the same street. A shared extent does not transfer side permission. */
export interface GradeScope {
  /** Exact signed half-open volume, already checked by the block reader. */
  readonly volume: string;
  /** A single oblique axis may shift successive landings transversely.
   * Cardinal streets must instead retain the same row or column. */
  readonly swept: boolean;
}

/** @param zones - Reviewed services, with shared physical rims resolved.
 * @param paired - Volume identity of services on a real commissioned grid.
 * @returns One entry per expressly consenting service on that grid. */
export function gradeScopes(zones: readonly FrontageZone[], paired: ReadonlyMap<string, string>) {
  const scopes = new Map<string, GradeScope>();
  for (const z of zones) {
    const volume = paired.get(z.id);
    if (z.sharedGrade && z.subdivide && volume !== undefined)
      scopes.set(z.id, { volume, swept: !!z.promenade });
  }
  return scopes;
}

/** @param grants - Consent from the original command, not a proposed lot.
 * @param first - Already validated dry pad. @param second - Another verified pad.
 * @param field - Independent original grade field. @param key - x:z integer station.
 * @returns Whether an actual intersection of two collars can be common.
 *
 * Before this test both independent fits have examined every foundation
 * and halo sample, including any excluded land, water, level public road
 * or grade change. A centre-to-centre lateral gap u1+u2, with each
 * u=(width+1)/2, leaves exactly ONE common boundary column. Foundations
 * are closed sets one full station apart, never coincident. Depth overlap
 * must extend into both interior projections: a corner kiss is not a row.
 * The exposed door, its landing and its two approach quads are strictly
 * between lateral edges. A public sample at the outward end of the column
 * remains original street stock; neither owner can alter its material.
 * Equality here is exact, not a slope tolerance: a remote reader visiting
 * shared samples in either order must recover identical metric heights. */
export function commonGrade(
  grants: ReadonlyMap<string, GradeScope>,
  first: StreetPlot,
  second: StreetPlot,
  field: SiteFrontier,
  key: string,
): boolean {
  const a = first.item,
    b = second.item;
  if (a.turn !== b.turn || first.port !== second.port || !Object.is(a.y, b.y)) return false;
  const slot = grants.get(first.zone),
    other = grants.get(second.zone);
  if (!slot || !other || slot.volume !== other.volume || slot.swept !== other.swept) return false;
  const along = a.turn % 2 ? 1 : 0,
    across = along === 0 ? 1 : 0;
  const common =
    (slot.swept || first.front[across] === second.front[across]) &&
    Math.abs(a.at[along] - b.at[along]) === (a.width + b.width) / 2 + 1 &&
    Math.abs(a.at[across] - b.at[across]) < (a.depth + b.depth) / 2;
  if (!common) return false;
  // The public street may reach the outward tip of the side margin.
  // A transverse lane running *through* it instead separates two blocks:
  // it is not a communal dry earthwork strip. Only decode keys for actual
  // same-grade, single-column contacts, not for every proposal sample.
  const at = key.indexOf(":");
  const x = Number(key.slice(0, at)),
    z = Number(key.slice(at + 1));
  const row = across ? z : x;
  return row === first.front[across] || row === second.front[across] || !field.sample(x, z).road;
}
