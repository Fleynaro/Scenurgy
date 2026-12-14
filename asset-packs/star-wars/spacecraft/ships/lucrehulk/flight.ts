import type { FlightDrawing } from "../../shared/flight-contract";

/** The central docking arm is structural, not an occupied control station. */
const drawing: FlightDrawing = {
  frame: "lucrehulk",
  profile: {
    id: "lucrehulk",
    name: "Lucrehulk-class battleship",
    cockpit: false,
    reason: "The central sphere docking cradle is not a pilot seat.",
    thrust: 25,
    speedLimit: 105,
    turnRate: 0.48,
    mass: 144,
    emission: { rgb: 0xff965d, shape: "halo", period: 0.7, duration: 0.52 },
  },
  load: async () => (await import("./index")).lucrehulkGallery,
};
export default drawing;
