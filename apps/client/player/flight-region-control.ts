import type { Vec3 } from "@scenurgy/contracts";
import type { FlightRegionReview } from "../composition/site/flight-region-review";
import type { ScopedFlightWindowAuthor } from "../composition/site/flight-window-release";
import type { FlightRegionalAuthor } from "../composition/site/flight-region-author";

/** An optional local review capability, outside camera and writer APIs. */
export interface FlightRegionControl {
  /** Live root-only actions; a cold Continue never carries this port. */
  readonly author?: FlightRegionalAuthor;
  /** Exact one-shot recipient; never interpreted as any of the legacy buttons. */
  readonly release?: Pick<ScopedFlightWindowAuthor, "current" | "approve">;
  /** @param eye - Logical eye. @returns An exact coarse coordinate key independent of residency. */
  positionKey?(eye: Vec3): string | undefined;
  /** @param eye - One signed logical camera sample.
   * @param signal - Cancel this attempt or its owning flight session.
   * @returns Only bounded measured evidence; nothing is written. */
  review(eye: Vec3, signal: AbortSignal): Promise<FlightRegionReview>;
}

const controls = new WeakMap<object, FlightRegionControl>();

/** @param flight - Exact public FlightView installed by a verified Site.
 * @param control - The already scoped safe authoring recipient.
 * @returns Cleanup that cannot remove a newer capability. */
export function publishFlightRegionControl(flight: object, control: FlightRegionControl) {
  controls.set(flight, control);
  return () => {
    if (controls.get(flight) === control) controls.delete(flight);
  };
}

/** @param flight - Current camera capability. @returns Its read-only authoring link, if present. */
export function flightRegionControl(flight: object | undefined) {
  return flight && controls.get(flight);
}
