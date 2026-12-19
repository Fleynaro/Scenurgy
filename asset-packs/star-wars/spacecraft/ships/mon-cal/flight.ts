import type { FlightDrawing } from "../../shared/flight-contract";

/** Load the installed Models exterior on demand. Its scale and engine
 * positions come from the selected drawing rather than the roster role. */
const drawing: FlightDrawing = {
  frame: "mc80",
  profile: {
    id: "mc80",
    name: "MC80 · Liberty",
    cockpit: false,
    reason: "The winged cruiser has an empty starboard bay and no bridge interior.",
    thrust: 25,
    speedLimit: 110,
    turnRate: 0.46,
    mass: 132,
    emission: { rgb: 0xff7650, shape: "streak", period: 0.71, duration: 0.45 },
  },
  load: async () => (await import("./gallery")).mc80Gallery,
};
export default drawing;
