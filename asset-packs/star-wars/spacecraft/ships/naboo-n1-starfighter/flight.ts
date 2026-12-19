import { pilot, type FlightDrawing } from "../../shared/flight-contract";

/** The callout uses the fitted inspection cockpit rather than the exterior-only edition. */
const drawing: FlightDrawing = {
  frame: "n1",
  flashes: () => [{ id: "nose", label: "Nose inlays", parts: ["port.inlay", "starboard.inlay"] }],
  profile: {
    // Outlet face names, from the two separately-installed pod cores in the film-era model.
    engineLayout: [{ id: "port", outlets: ["port.jet"] }, { id: "starboard", outlets: ["starboard.jet"] }],
    id: "naboo-n1-starfighter",
    name: "Naboo N-1 Starfighter",
    cockpit: true,
    thrust: 89,
    speedLimit: 325,
    turnRate: 1.9,
    mass: 2.2,
    emission: { rgb: 0x9dff70, shape: "spark", period: 0.175, duration: 0.135 },
  },
  load: async () => (await import("./index")).nabooN1Gallery,
  cabin: {
    cushion: "pilot",
    floor: { part: "tub", edge: "min" },
    front: { part: "left.pedal", edge: "min" },
    async locate(inputs) {
      const { n1Anchors, decodeN1Refit } = await import("./index");
      return pilot(n1Anchors(decodeN1Refit(inputs)));
    },
  },
};
export default drawing;
