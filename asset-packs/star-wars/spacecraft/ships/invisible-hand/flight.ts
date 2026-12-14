import type { FlightDrawing } from "../../shared/flight-contract";

/** The separately authored bridge level cannot be treated as a pilot transform. */
const drawing: FlightDrawing = {
  exhaust: () => "row",
  frame: "hand",
  profile: {
    id: "invisible-hand",
    name: "Invisible Hand",
    cockpit: false,
    reason: "The walkable bridge is a separate level, not a cockpit mounted to this hull.",
    thrust: 28,
    speedLimit: 139,
    turnRate: 0.6,
    mass: 102,
    emission: { rgb: 0xff704d, shape: "halo", period: 0.58, duration: 0.4 },
  },
  load: async () => (await import("./gallery")).default,
};
export default drawing;
