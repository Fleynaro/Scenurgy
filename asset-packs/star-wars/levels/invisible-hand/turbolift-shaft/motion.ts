import type { GalleryModel } from "@scenurgy/asset-sdk";
import { galleryArticulation } from "@scenurgy/asset-sdk/gallery-provider";
import { MECHANISM_TICKS_PER_SECOND } from "@scenurgy/asset-sdk/mechanisms";
import { liftId } from "../turbolifts/identity";
import type { buildExpressTurbolift } from "./index";

/** Two surveyed stops in the same well. An empty shaft or a boarding
 * configuration has no travel control: a parked open doorway cannot be
 * left open over an empty well. Opt-in initial geometry is unchanged. */
export function expressTravelModel(
  fitted: Awaited<ReturnType<typeof buildExpressTurbolift>>,
  preview: GalleryModel,
): GalleryModel {
  const occupied = fitted.bays.find((b) => b.docked);
  if (!occupied || fitted.bays.some((b) => b.open)) return preview;
  const [lower, upper] = fitted.mouths;
  const rise = upper.socket.at[1] - lower.socket.at[1];
  const articulation = galleryArticulation([
    {
      id: "travel",
      path: ["well-" + String(occupied.bay)],
      label: "Express turbolift",
      initial: occupied.level - 1,
      // Travel at 6 m/s in the fixed-tick preview. No doors open on arrival.
      durationTicks: Math.ceil((rise / 6) * MECHANISM_TICKS_PER_SECOND),
      stops: [
        { id: "lower", label: "Lower landing", value: 0 },
        { id: "upper", label: "Upper landing", value: 1 },
      ],
      motions: [{ root: liftId(occupied.id + ".car"), kind: "translate", delta: [0, rise, 0] }],
    },
  ]);
  articulation.capture(fitted.construction);
  return articulation.publish(preview);
}
