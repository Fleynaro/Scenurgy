import { dice } from "../core/geometry";
import { garageOffer } from "../resolver/regional-garage";
import type { Parcel } from "./frontage";
import { collectorWidth } from "./interchange";
import { offset } from "./metric";
import type { Slot } from "./pockets";
import { regionalStock } from "./regional";
import { halfDrive, halfPath } from "./yard";

/** @param lot - Admitted street frontage.
 * @returns True only on uncommitted local motor streets.
 * A footpath, shared park, ramp or bridge cannot be used as a drive. */
function serviced(lot: Parcel) {
  return regionalStock(lot.context)?.garages && !lot.court && !lot.exposed &&
    !lot.recreation && !lot.bank && !lot.bench && !lot.ribbon && !lot.green &&
    !lot.returns.length && !lot.courtLink && !!lot.kerbReach && !lot.village &&
    lot.roadWidth > 0 && lot.roadWidth < collectorWidth && lot.centerScore < 0.57;
}

/** @param lot - Verified flat street frontage after open-space exclusions.
 * @param seed - Drawing seed. @param step - Surface bearing.
 * @returns One managed row with a common pullout and clear pedestrian
 * apron. Cap the share per block; an entire street of yards is unlikely.
 * No standard bench, planter or lamp is fitted across these doorways. */
export function garageYard(lot: Parcel, seed: number, step: number): Slot[] | undefined {
  const { id, at, yaw, depth, width, station, count, context } = lot;
  if (!step || !serviced(lot) || depth < 19 || width < 14 ||
      lot.density <= 0.53 || lot.urbanity < 0.48) return;
  const threshold = (context.urbanDetail ?? 1) * (0.08 + 0.26 * (1 - (context.cost ?? 0.4)));
  const series = JSON.stringify([lot.corridor, lot.block, "collective"]);
  if (station !== Math.floor(count * dice(seed, series)) ||
      dice(seed, id + ":yard") >= threshold) return;
  const capacity = Math.min(9, Math.floor((width - 1.2) / 3.7));
  const bays = Math.max(3, capacity - Math.floor(2.35 * dice(seed, id + ":extent")));
  const offer = garageOffer(context, Math.floor(dice(seed, id + ":garage") * 0xffffffff), bays);
  const { plan } = offer;
  if (plan.width > width || plan.depth > depth ||
      plan.entries.some((e) => e.z + e.pullout >= depth / 2 ||
      Math.abs(e.x) + e.width / 2 > width / 2)) return;
  const apron = lot.verge + lot.kerbReach;
  return [
    { id, at, width, depth, step, options: [offer.kind] },
    { id: id + ":paving", at: offset(at, yaw, 0, apron / 2),
      width: lot.pavingWidth, depth: depth + apron,
      options: [{ classId: "public-paving",
        params: { width: lot.pavingWidth, depth: depth + apron, rise: step } }] },
  ];
}

/** @param lot - Existing private-home reservation. @param seed - Drawing seed.
 * @param hand - Clear side of the home. @param body - Actual reserved wall width.
 * @param length - Actual reserved depth. @param step - Level bearing.
 * @returns A single cell sharing the house's native driveway and garden cut.
 * Split the hard reservation, not just the visual extents: no projection of the
 * house may claim the shed. Reject sites lacking a 5.5 m clear pullout. */
export function sideGarage(lot: Parcel, seed: number, hand: number, body: number,
  length: number, step: number) {
  if (!serviced(lot) || lot.width < body + 11 || lot.density > 0.55 ||
      dice(seed, lot.id + ":outbuilding") >= (lot.context.urbanDetail ?? 1) * 0.63) return;
  const offer = garageOffer(lot.context, Math.floor(dice(seed, lot.id + ":bay") * 0xffffffff), 1);
  const { plan } = offer;
  const e = plan.entries[0];
  const x = hand * (lot.width / 2 - 0.48 - plan.width / 2);
  const room = 2 * (Math.abs(x) - plan.width / 2 - 0.65);
  if (!e || e.x !== 0 || e.width / 2 > halfDrive ||
      Math.abs(x) < halfPath + halfDrive + 0.1 || room < body + 1.8) return;
  // Place the threshold on the actual façade line. The drive begins
  // at that station in gardenTiles, not at a generic strip in the verge.
  const toe = length / 2 - 0.5;
  const z = toe - e.z;
  if (toe + e.pullout > lot.depth / 2 || z - plan.depth / 2 < -length / 2) return;
  const slot: Slot = {
    id: lot.id + ":garage", at: offset(lot.at, lot.yaw, x, z), step,
    width: plan.width, depth: plan.depth, options: [offer.kind],
  };
  return { drive: x, room, slot };
}
