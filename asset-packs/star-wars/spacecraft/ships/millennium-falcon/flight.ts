import type { FlightDrawing } from "../../shared/flight-contract";

/** A recognizable side window is not proof of a chair inside this shell. */
const drawing: FlightDrawing = {
  exhaust: () => "arc",
  frame: "falcon",
  profile: {
    id: "millennium-falcon",
    name: "Millennium Falcon",
    cockpit: false,
    reason: "The offset cockpit is an exterior shell; it has no fitted pilot station.",
    thrust: 76,
    speedLimit: 316,
    turnRate: 1.45,
    mass: 13,
    emission: { rgb: 0xff7161, shape: "streak", period: 0.265, duration: 0.19 },
  },
  load: async () => (await import("./gallery")).default,
};
export default drawing;
