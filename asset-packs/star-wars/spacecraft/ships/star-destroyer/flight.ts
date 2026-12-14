import type { FlightDrawing } from "../../shared/flight-contract";

/** The large tower belongs to the hull, with no interior attachment contract. */
const drawing: FlightDrawing = {
  frame: "imperial",
  profile: {
    id: "star-destroyer",
    name: "Imperial Star Destroyer",
    cockpit: false,
    reason: "The command tower is exterior hull stock.",
    thrust: 24,
    speedLimit: 104,
    turnRate: 0.45,
    mass: 150,
    emission: { rgb: 0x69ff9a, shape: "streak", period: 0.72, duration: 0.46 },
  },
  load: async () => (await import("./gallery")).default,
};
export default drawing;
