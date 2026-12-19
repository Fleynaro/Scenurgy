import { pilot, type FlightDrawing } from "../../shared/flight-contract";

/** Use the fitted pilot cell, not the origin of the panel pair. */
const drawing: FlightDrawing = {
  // The shared pod draws two separate plugs below the viewport.
  flashes: () => [{ id: "pod", label: "Pod pair", parts: ["left.plug", "right.plug"] }],
  frame: "fighter",
  profile: {
    // These are actual named exhaust faces on the installed engine pods, not the number of flame sprites.
    engineLayout: [{ id:"left", outlets:["left.light"] },{ id:"right", outlets:["right.light"] }],
    id: "tie-fighter",
    name: "Imperial TIE Fighter",
    cockpit: true,
    thrust: 91,
    speedLimit: 316,
    turnRate: 1.9,
    mass: 2.5,
    emission: { rgb: 0x7dff80, shape: "streak", period: 0.19, duration: 0.13 },
  },
  load: async () => (await import("./index")).tieFighterGallery,
  cabin: {
    cushion: "chair",
    floor: { part: "well", edge: "max" },
    front: { part: "well", edge: "max" },
    async locate(inputs) {
      const { tieAnchors } = await import("./index");
      return pilot(tieAnchors(inputs));
    },
  },
};
export default drawing;
