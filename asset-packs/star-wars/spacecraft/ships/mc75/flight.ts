import type { FlightDrawing } from "../../shared/flight-contract";

/** Load the installed Models exterior on demand. Its scale and engine
 * positions come from the selected drawing rather than the roster role. */
const drawing: FlightDrawing = {
  frame: "mc75",
  profile: {
    id: "mc75",
    name: "MC75 Profundity",
    cockpit: false,
    reason: "The lower command structure is an exterior, not an occupied bridge.",
    thrust: 23,
    speedLimit: 106,
    turnRate: 0.43,
    mass: 141,
    emission: { rgb: 0xff7650, shape: "streak", period: 0.74, duration: 0.46 },
  },
  load: async () => (await import("./gallery")).mc75Gallery,
};
export default drawing;
