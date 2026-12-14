import type { AssetConstruction, GalleryModel } from "@scenurgy/asset-sdk";
import { galleryArticulation } from "@scenurgy/asset-sdk/gallery-provider";
import { MECHANISM_TICKS_PER_SECOND } from "@scenurgy/asset-sdk/mechanisms";
import { liftId } from "./identity";
import type { LiftPlan } from "./plan";

/** Reuse the surveyed stop datums for two- and three-deck banks. An empty
 * shaft or a boarding configuration never exposes travel: a parked open
 * door is not closed by moving its cabin away. */
export function sealedLiftModel(
  fitted: LiftPlan & { readonly construction: AssetConstruction },
  preview: GalleryModel,
  label: string,
): GalleryModel {
  const car = fitted.bays.find((bay) => bay.docked);
  if (!car || fitted.bays.some((bay) => bay.open)) return preview;
  const floors = fitted.bays.filter((bay) => bay.bay === car.bay);
  const last = floors.at(-1);
  const first = floors[0];
  if (!first || !last || floors.length < 2) return preview;
  const rise = last.floor - first.floor;
  const fraction = (y: number) => (y - first.floor) / rise;
  if (!Number.isFinite(rise) || rise <= 0) throw RangeError("Invalid lift stop survey");
  const articulation = galleryArticulation([
    {
      id: "travel",
      path: ["well-" + String(car.bay)],
      label,
      initial: fraction(car.floor),
      // Fixed preview speed only; the physical doors stay closed at all stops.
      durationTicks: Math.ceil((rise / 6) * MECHANISM_TICKS_PER_SECOND),
      stops: floors.map((bay) => ({
        id: bay === first ? "lower" : bay === last ? "upper" : "deck-" + String(bay.level),
        label:
          bay === first
            ? "Lower landing"
            : bay === last
              ? "Upper landing"
              : "Landing " + String(bay.level),
        value: fraction(bay.floor),
      })),
      motions: [{ root: liftId(car.id + ".car"), kind: "translate", delta: [0, rise, 0] }],
    },
  ]);
  articulation.capture(fitted.construction);
  return articulation.publish(preview);
}
