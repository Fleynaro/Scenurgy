import type { FlightDrawing } from "../../shared/flight-contract";

/** Load the installed Models exterior on demand. Its scale and engine
 * positions come from the selected drawing rather than the roster role. */
const drawing: FlightDrawing = {
  frame: "ef76",
  profile: {
    id: "ef76-nebulon-b",
    name: "EF76 Nebulon-B Frigate",
    cockpit: false,
    reason: "The galleries in the bow and keel have no modelled pilot station.",
    thrust: 39,
    speedLimit: 149,
    turnRate: 0.68,
    mass: 52,
    emission: { rgb: 0xff7650, shape: "streak", period: 0.58, duration: 0.42 },
  },
  load: async () => (await import("./gallery")).frigateGallery,
};
export default drawing;
