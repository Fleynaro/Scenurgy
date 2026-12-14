import type { SiteItem } from "../../site/model";
import { siteOptics } from "./optics";
import { localFlight } from "./flight";
import { SiteMesh, Stock, stockSeed, type SiteDetail } from "./stream";
import { buildSiteStock, observedSlot, type SiteStockRegistry } from "./stock";

/**
 * Reuse the installed, independently inspected stock emitter for one exact
 * placement without drawing the terrain underneath it. This does not convert
 * an ordinary approximate Site binding into a prepared-asset record.
 * @param item - Chosen exact immutable role and construction parameters.
 * @param pitch - Confirmed metre grid of its owning plot.
 * @param seed - Original owning survey seed, not a replacement render seed.
 * @param registry - Same pinned original stock catalog.
 * @param detail - Requested physical display tier.
 * @param maxBytes - Total attributed render plus slot work for this local body.
 * @returns Complete native lot in its own +Z frontage frame, with the actual
 * emitted walking apron. The receiving host still must prove its bearing,
 * real adjacent road socket, exclusive footprint and World publication.
 */
export function materializeMeasuredPlacedStock(
  item: SiteItem,
  pitch: number,
  seed: number,
  registry: SiteStockRegistry,
  detail: SiteDetail,
  maxBytes: number,
) {
  const row = registry.form(item.form);
  if (
    !row?.verify ||
    !row.entrance ||
    row.water ||
    row.groundJoint ||
    !Number.isSafeInteger(maxBytes) ||
    maxBytes < 8192
  )
    return;
  const flight =
    row.stepSlots && row.stepsPerStorey && item.floors > 1
      ? localFlight(item.id, row.stepsPerStorey, item.floors)
      : undefined;
  if (row.stepSlots && item.floors !== 1 && !flight) return;
  if (flight && flight.bytes >= maxBytes) return "BudgetExceeded" as const;
  const draw = new SiteMesh(detail, { firstSurface: 0, maxBytes, finitePositions: true });
  const optics = siteOptics(maxBytes);
  const survey = { invalid: false };
  const frame = new Stock(
    {
      detail,
      observeSlots: true,
      face(
        owner,
        part,
        material,
        tint,
        points,
        normals,
        colors,
        approachOnly,
        optical,
        solid,
        flightRole,
      ) {
        if (survey.invalid || draw.full) return;
        if (flightRole !== undefined) {
          survey.invalid = true;
          if (!flight || approachOnly || optical?.kind !== "opaque" || solid !== true) return;
          flight.record(part, flightRole, points);
          survey.invalid = false;
        }
        draw.face(owner, part, material, tint, points, normals, colors);
        if (row.verifySlots) {
          survey.invalid = true;
          if (
            owner !== item.id ||
            !observedSlot(optics, item.id, material, part, points.length - 2, optical, solid)
          )
            return;
          survey.invalid = false;
        } else if (optical && owner !== null)
          optics.observe(owner, material, part, points.length - 2, optical, solid);
      },
    },
    item.id,
    [0, 0, 0],
  );
  try {
    buildSiteStock(
      frame,
      item,
      item.width * pitch,
      item.depth * pitch,
      stockSeed(item.id, seed),
      registry,
      true,
    );
    if (survey.invalid) return;
    if (draw.full) return "BudgetExceeded" as const;
    flight?.verify();
    const geometry = draw.finish({ size: 1, cellSize: pitch, firstRow: 0, endRow: 1 });
    // Earlier issuers retain nominal verification before the policy join.
    if (!row.verifySlots && !row.verify(item, geometry)) return;
    const placement = optics.seal(flight?.bytes ?? 0);
    placement.accept(geometry);
    const slotBytes = placement.finish(geometry);
    if (
      row.verifySlots &&
      !(row.raisedSocket
        ? row.verify(item, geometry, row.raisedSocket)
        : row.verify(item, geometry))
    )
      return;
    return { geometry, slotBytes };
  } catch {
    // Missing or incompatible exact geometry must not publish an envelope.
    return undefined;
  }
}
