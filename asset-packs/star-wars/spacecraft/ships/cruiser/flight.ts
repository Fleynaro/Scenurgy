import type { FlightDrawing } from "../../shared/flight-contract";

/** The inspection gallery and hangar are not a pilot cell. */
const drawing: FlightDrawing = {
  exhaust: () => "row",
  frame: "arclight",
  profile: {
    id: "arclight-cruiser",
    name: "Arclight cruiser",
    cockpit: false,
    reason: "Exterior superstructure and hangar only.",
    thrust: 29,
    speedLimit: 131,
    turnRate: 0.59,
    mass: 99,
    emission: { rgb: 0x9ce6ff, shape: "streak", period: 0.54, duration: 0.41 },
  },
  load: async () => (await import("./gallery")).default,
};
export default drawing;
