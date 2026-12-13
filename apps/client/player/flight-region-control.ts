import type { Vec3 } from "@scenurgy/contracts";
import type { FlightRegionReview } from "../composition/site/flight-region-review";

/** An optional local review capability, outside camera and writer APIs. */
export interface FlightRegionControl {
  /** @param eye - One signed logical camera sample.
   * @param signal - Cancel this attempt or its owning flight session.
   * @returns Only a bounded text result; nothing is written. */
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
