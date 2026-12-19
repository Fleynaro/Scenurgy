import type { FlightDrawing } from "../../shared/flight-contract";

/** A fitted capital bridge is not a single-seat pilot camera. */
const drawing: FlightDrawing = {
  exhaust: () => "row",
  frame: "hand",
  profile: {
    id: "invisible-hand",
    name: "Invisible Hand",
    cockpit: false,
    reason: "The capital bridge has an inspection view, not a single-seat flight cockpit.",
    thrust: 28,
    speedLimit: 139,
    turnRate: 0.6,
    mass: 102,
    emission: { rgb: 0xff704d, shape: "halo", period: 0.58, duration: 0.4 },
  },
  load: async () => (await import("./gallery")).default,
};
export default drawing;
