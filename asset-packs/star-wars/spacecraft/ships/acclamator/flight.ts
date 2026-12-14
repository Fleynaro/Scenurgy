import type { FlightDrawing } from "../../shared/flight-contract";

/** The external command module has no seat in either finish variant. */
const drawing: FlightDrawing = {
  frame: "acclamator",
  profile: {
    id: "acclamator",
    name: "Acclamator-class assault ship",
    cockpit: false,
    reason: "No crew station in this hull drawing.",
    thrust: 33,
    speedLimit: 152,
    turnRate: 0.72,
    mass: 89,
    emission: { rgb: 0x78b0ff, shape: "streak", period: 0.46, duration: 0.33 },
  },
  load: async () => (await import("./index")).acclamatorGallery,
};
export default drawing;
