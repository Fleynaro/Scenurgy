import type { FlightDrawing } from "../../shared/flight-contract";

/** Only the authored drive bus follows power; trim lamps stay independent. */
const drawing: FlightDrawing = {
  frame: "munificent",
  flashes: () => [
    { id: "fore", label: "Foredeck rails", parts: ["hull.bay.port", "hull.bay.starboard"] },
  ],
  profile: {
    id: "munificent",
    name: "Munificent-class star frigate",
    cockpit: false,
    reason: "No seated bridge in the exterior drawing.",
    thrust: 37,
    speedLimit: 172,
    turnRate: 0.78,
    mass: 74,
    emission: { rgb: 0xff5f69, shape: "spark", period: 0.36, duration: 0.29 },
  },
  load: async () => (await import("./gallery")).default,
};
export default drawing;
