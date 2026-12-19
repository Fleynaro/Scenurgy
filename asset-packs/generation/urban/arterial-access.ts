import { boundsOf, owner } from "../core/geometry";
import { expand, touches } from "../core/spatial";
import type { PageInput, Surface } from "../contracts";
import type { Run, SurveyInput } from "./district";
import { frontages } from "./frontage";
import { publicWay } from "./sidewalk";
import { siteUse } from "./worksites";
import { fuelAccess } from "./fuel-access";
import { pavementRise } from "./forecourt";
import type { Junction } from "./junction";
import type { streets } from "./network";
import {
  corners,
  distance,
  hits,
  interpolate,
  occupies,
  offset,
  sweep,
} from "./metric";

export type FuelAccessGuard = (
  wide: readonly Run[],
  mouths: readonly Junction[],
) => boolean;

/** Resolve no assets: certify existing vehicle access with the same
 * opaque land and native throat surveys used by ordinary frontage.
 * An existing filling station with a physical turning aisle is a
 * public service, not land that an unasked wider street may vacate. */
export function preserveFuelAccess(
  input: SurveyInput,
  surface: Surface,
  edgeCount: number,
  build: () => ReturnType<typeof streets>,
): FuelAccessGuard {
  const contextAt = input.contextAt;
  // The existing citywide forecourt pass must stay inside the same native road budget.
  if (!contextAt || edgeCount > 520) return () => false;
  // A fixed citywide evidence window can exceed the actual page cap.
  // Its *optional* arterial has to give way, not break an otherwise valid map.
  let projection: ReturnType<typeof streets>;
  try {
    projection = build();
  } catch (issue) {
    if (
      issue instanceof RangeError &&
      issue.message === "Active street work exceeds the page budget"
    )
      return () => false;
    throw issue;
  }
  const request: PageInput = {
    ...input,
    page: owner(interpolate(input.bounds.min, input.bounds.max, 0.5)),
    lod: 2,
    contextAt,
    resolve() {
      throw Error("A geometry-only front survey must not resolve stock");
    },
  };
  const { layout } = publicWay(projection, request, surface);
  const lots = frontages(projection, layout, surface);
  const rights = lots.flatMap((lot) => {
    if (lot.density <= 0.56 || !lot.driveFront || lot.roadWidth > 11) return [];
    const offer = siteUse(lot, "commercial", input.map.seed, pavementRise);
    if (!offer || offer[0]?.options[0]?.classId !== "filling-station")
      return [];
    const gate = fuelAccess(lot, layout, offer, {
      plan: projection,
      surface,
      lots,
    })?.find((s) => s.gate)?.gate;
    if (!gate) return [];
    const road = projection.pieces.find((p) => p.id === gate.road),
      link = road?.route.links[0];
    const entry = link && road?.route.nodes[link.from];
    if (!road || !entry) return [];
    const center = offset(
      road.at,
      road.yaw,
      entry.x,
      entry.z + gate.cut.station,
    );
    const width = Math.max(lot.width, lot.pavingWidth),
      forecourt = lot.verge + lot.kerbReach;
    const plot = corners(
      offset(lot.at, lot.yaw, 0, forecourt / 2),
      lot.yaw,
      width,
      lot.depth + forecourt,
    );
    return [{ center, plot, box: boundsOf(plot) }];
  });
  return (wide, mouths) =>
    rights.every(
      ({ center, plot, box }) =>
        wide.every(
          (r) =>
            !occupies(plot, r) &&
            !hits(boundsOf([center]), sweep(r.a, r.b, r.radius + 0.14)),
        ) &&
        mouths.every(
          (j) =>
            distance(center, j.p) > j.radius + 8 &&
            (!touches(box, expand({ min: j.p, max: j.p }, j.radius)) ||
              !occupies(plot, sweep(j.p, j.p, j.radius))),
        ),
    );
}
