import { pilot, type FlightDrawing } from "../../shared/flight-contract";
import { arrowName } from "./identity";

/** Pure game coefficients. The cosmetic flash survey is bound to the
 * two visible wingtip caps and the pilot uses the physical cushion. */
const drawing: FlightDrawing = {
  frame: "arrow",
  flashes: () => [
    { id: "paired", label: "Paired lights", parts: ["port.optic", "starboard.optic"] },
  ],
  profile: {
    // These are actual named exhaust faces on the installed engine pods, not the number of flame sprites.
    engineLayout: [{ id:"port", outlets:["port.light"] },{ id:"starboard", outlets:["starboard.light"] }],
    id: "a-wing",
    name: arrowName,
    cockpit: true,
    thrust: 114,
    speedLimit: 346,
    turnRate: 2.16,
    mass: 1.61,
    emission: { rgb: 0xff4042, shape: "streak", period: 0.16, duration: 0.14 },
  },
  load: async () => (await import("./index")).arrowGallery,
  cabin: {
    cushion: "pilot.pad",
    floor: { part: "tub", edge: "max" },
    front: { part: "port.pedal", edge: "min" },
    async locate(values) {
      const { arrowAnchors } = await import("./index");
      return pilot(arrowAnchors(values));
    },
  },
};
export default drawing;
