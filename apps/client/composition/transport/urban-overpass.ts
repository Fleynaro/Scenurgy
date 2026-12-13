import { canonicalHash } from "@scenurgy/contracts";
import { inspectRouteStrip } from "@scenurgy/generation/routes/strip";
import { sitePathLiftM } from "@scenurgy/settlement-pack";
import {
  planSiteFrontier,
  supportsDryApproaches,
  type SiteFrontier,
} from "@scenurgy/settlement-pack/frontier";
import {
  literalFaces,
  literalScale,
  literalTick,
} from "@scenurgy/settlement-pack/transport/literal-exact";
import { siteForLock } from "../site-installation";
import { urbanOverpassCatalog } from "../site/urban-overpass.edition";
import {
  nativeOverpassDraft,
  readOverpassDemand,
  readOverpassReceipt,
  routeOverpass,
  type NativeOverpassDemand,
} from "./native-overpass-contract";
import { measureNativeOverpass } from "./native-overpass-geometry";
import { makeNativeRoutePublisher, type NativeRouteEdition } from "./native-route-publisher";
import { admittedBirth, fixtureSitePrefix } from "./sidewalk-fixtures/custody";

type Measure = NativeRouteEdition<NativeOverpassDemand>["measure"];
type Source = Parameters<Measure>[0];

/** A complete straight run to an authenticated occupied block mouth. An
 * arbitrary crossing over some other local road does not serve this arm.
 * Only the surveyed window is eligible; the signed apron and its stock
 * obligations outside the window never become buildable bridge seats. */
function measuredArm(
  source: Source,
  field: SiteFrontier,
  demand: NativeOverpassDemand,
  signal: AbortSignal,
) {
  const { plan, sheets } = source;
  const { cellSize, size, tiles } = plan;
  const { station, lowerAxis: a } = demand;
  const b = a === 0 ? 1 : 0;
  const envelope =
    Math.max(
      demand.spanMm / 2,
      demand.lowerReachMm,
      demand.lowerWidthMm / 2,
      demand.upperWidthMm / 2,
    ) / 1000;
  // One full original station remains outside the swept XZ projection
  // on every side. Bearings are inset from both ends of the span.
  if (station.some((n) => (Math.min(n, size - 1 - n) + 0.5) * cellSize < envelope + cellSize))
    return;
  const centre = (n: number) => (n + 0.5 - size / 2) * cellSize;
  // One account across both possible outlet directions, not a fresh
  // allowance per owner, port, stream or centre-to-centre interval.
  let remaining = 8192;
  for (const port of field.ports) {
    if (
      port.kind !== "road" ||
      !port.out[a] ||
      port.at[b] !== station[b] ||
      !plan.blockStreets?.some((g) => g.port === port.id) ||
      !plan.districts?.some((p) => p.port === port.id)
    )
      continue;
    const outgoing = field.sample(port.at[0] + port.out[0], port.at[1] + port.out[1]);
    if (
      !outgoing.road ||
      outgoing.port !== port.id ||
      outgoing.water ||
      outgoing.bridge ||
      outgoing.excluded ||
      outgoing.y !== port.y
    )
      continue;
    const lo = Math.min(port.at[a], station[a]),
      hi = Math.max(port.at[a], station[a]);
    let continuous = lo < hi;
    for (let n = lo; n <= hi; n++) {
      const t = tiles[a === 0 ? station[1] * size + n : n * size + station[0]];
      if (!t?.road || t.y !== port.y || t.water || t.bridge || t.excluded) {
        continuous = false;
        break;
      }
    }
    if (!continuous) continue;

    // The signed field certifies all dry junctions. Additionally certify
    // the *whole* constant-width aisle up to the centre of this outlet:
    // no centreline-only checks, pooling of collision and visual evidence,
    // or tolerance that could bridge a missing piece of the old road.
    const across = centre(station[b]),
      half = demand.lowerWidthMm / 2000;
    const u0 = literalTick(centre(lo)),
      u1 = literalTick(centre(hi));
    const v0 = literalTick(across - half),
      v1 = literalTick(across + half);
    const floor = literalTick(Math.fround(port.y + sitePathLiftM)),
      room = literalTick(demand.lowerHeadroomMm / 1000);
    if (
      u0 === undefined ||
      u1 === undefined ||
      v0 === undefined ||
      v1 === undefined ||
      floor === undefined ||
      room === undefined
    )
      continue;
    const box = a === 0 ? { x0: u0, x1: u1, z0: v0, z1: v1 } : { x0: v0, x1: v1, z0: u0, z1: u1 };
    const { x0, x1, z0, z1 } = box;
    if (
      source.obstructions.some(
        ({ span }) =>
          span.min[0] < x1 / literalScale &&
          span.max[0] > x0 / literalScale &&
          span.min[2] < z1 / literalScale &&
          span.max[2] > z0 / literalScale &&
          span.min[1] < (floor + room) / literalScale &&
          span.max[1] > floor / literalScale,
      )
    )
      continue;
    for (const stream of ["geometry", "collision"] as const) {
      signal.throwIfAborted();
      const path = literalFaces(sheets.path[stream], box, remaining);
      if (typeof path === "string") return;
      remaining -= path.examined;
      const soil = literalFaces(sheets.ground[stream], box, remaining);
      if (typeof soil === "string") return;
      remaining -= soil.examined;
      const inventory = new Map([
        ["path", path.faces],
        ["soil", soil.faces],
      ]);
      // A single centre-to-centre interval is the exact solver's bounded
      // unit of work. Adjacent intervals share a plane, not a gap or a
      // sampling stride. Decode the complete body only once per stream.
      for (let k = lo; k < hi; k++) {
        const begin = literalTick(centre(k)),
          end = literalTick(centre(k + 1));
        if (begin === undefined || end === undefined) return;
        const xStart = a === 0 ? begin : v0,
          xEnd = a === 0 ? end : v1;
        const zStart = a === 0 ? v0 : begin,
          zEnd = a === 0 ? v1 : end;
        const refusal = inspectRouteStrip(inventory, {
          support: {
            owner: "path",
            patch: {
              normal: 1,
              sign: 1,
              plane: floor,
              u: 0,
              v: 2,
              u0: xStart,
              u1: xEnd,
              v0: zStart,
              v1: zEnd,
            },
          },
          clearance: {
            min: [xStart, floor, zStart],
            max: [xEnd, floor + room, zEnd],
            alongAxis: a === 0 ? 0 : 2,
            omitUpperX: false,
          },
        });
        if (refusal === "BudgetExceeded") return;
        if (refusal) {
          continuous = false;
          break;
        }
      }
      if (!continuous) break;
    }
    if (continuous) return { outlet: port.id, station: port.at, exit: port.out, box, floor, room };
  }
  return;
}

/** @param source - Independent original visual and solid reconstruction.
 * @param catalog - The host's pinned installation, never a packet-supplied reader.
 * @param demand - Both protected strips. @param signal - Lifetime of this inspection.
 * @returns Full-width old road passage to a signed and populated public outlet. */
export async function occupiedArm(
  source: Source,
  catalog: string,
  demand: NativeOverpassDemand,
  signal: AbortSignal,
) {
  if (!source.district || !source.plan.blockStreets?.length) return;
  const kit = await siteForLock(catalog);
  const field = planSiteFrontier(source.district.request, source.plan, kit.stock, kit);
  if (
    field.kind !== "Planned" ||
    !field.growth ||
    !supportsDryApproaches(field, source.near, source.district.contact)
  )
    return;
  return measuredArm(source, field, demand, signal);
}

/** All admitted signed occupants and the exact preceding first survey are
 * required even on a cold child. A live extra owner is never ignored. */
export const urbanRoutePrefix: NonNullable<
  NativeRouteEdition<NativeOverpassDemand>["districtPrefix"]
> = (journal, before, after) => {
  if (after.length) {
    const birth = journal.batchAtRevision(2);
    if (!birth || !admittedBirth(journal, birth)) return;
  }
  return fixtureSitePrefix(journal, before, after);
};

/** Read-only physical witness. Supplying candidate data here grants no
 * write authority: publication reconstructs the original data from the
 * committed first survey and re-measures against the current census. */
export const measureUrbanOverpass: Measure = async (source, terrain, owner, demand, signal) => {
  const arm = await occupiedArm(source, urbanOverpassCatalog, demand, signal);
  if (!arm) return;
  const bridge = await measureNativeOverpass(source, terrain, owner, demand, signal);
  if (!bridge) return;
  return {
    ...bridge,
    fingerprint: await canonicalHash({
      policy: "urban-overpass/v1",
      bridge: bridge.fingerprint,
      arm,
      source: terrain.recipe.digest,
    }),
  };
};

const writer = makeNativeRoutePublisher<NativeOverpassDemand>({
  catalog: urbanOverpassCatalog,
  deployment: "reviewed-urban-overpass-deployment",
  symbols: routeOverpass,
  draft: nativeOverpassDraft,
  read: readOverpassDemand,
  restore: readOverpassReceipt,
  onlyReviewed: true,
  districtPrefix: urbanRoutePrefix,
  measure: measureUrbanOverpass,
});
export const urbanOverpassSite = writer.siteReader;
export const urbanOverpassGeneration = writer.generation;
export const reviewUrbanOverpass = writer.review;
export const restoreUrbanOverpass = writer.restore;
