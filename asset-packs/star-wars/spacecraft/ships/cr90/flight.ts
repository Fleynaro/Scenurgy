import type { FlightDrawing } from "../../shared/flight-contract";

/** The raised module is an exterior cabin, not an installed crew station. */
const drawing: FlightDrawing = {
  frame: "cr90",
  profile: {
    id: "cr90",
    name: "CR90 corvette · Tantive IV",
    cockpit: false,
    reason: "Bridge windows do not imply a modelled chair.",
    thrust: 42,
    speedLimit: 181,
    turnRate: 0.97,
    mass: 32,
    emission: { rgb: 0xff7764, shape: "streak", period: 0.35, duration: 0.26 },
  },
  load: async () => (await import("./index")).cr90Gallery,
};
export default drawing;
