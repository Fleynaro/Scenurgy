import type { FlightDrawing } from "../../shared/flight-contract";

/** Only a new launch retracts the feet. Named berth settings are preserved. */
const drawing: FlightDrawing = {
  frame: "royal",
  profile: {
    id: "naboo-royal-starship",
    name: "Naboo Royal Starship",
    cockpit: false,
    reason: "Exterior passenger-ship drawing only.",
    thrust: 54,
    speedLimit: 263,
    turnRate: 1.02,
    mass: 20,
    emission: { rgb: 0xffd965, shape: "halo", period: 0.44, duration: 0.33 },
  },
  load: async () => (await import("./gallery")).default,
  departure: { landingGear: false },
};
export default drawing;
