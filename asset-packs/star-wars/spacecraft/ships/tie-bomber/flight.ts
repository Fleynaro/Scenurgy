import { pilot, type FlightDrawing } from "../../shared/flight-contract";

/** Use the inhabited cell even though the two-pod bounding centre is offset. */
const drawing: FlightDrawing = {
  // The shared pod draws two separate plugs below the viewport.
  flashes: () => [{ id: "pod", label: "Pod pair", parts: ["left.plug", "right.plug"] }],
  frame: "bomber",
  profile: {
    // These are actual named exhaust faces on the installed engine pods, not the number of flame sprites.
    engineLayout: [{ id:"left", outlets:["left.light"] },{ id:"right", outlets:["right.light"] }],
    id: "tie-bomber",
    name: "Imperial TIE Bomber",
    cockpit: true,
    thrust: 59,
    speedLimit: 229,
    turnRate: 1.18,
    mass: 8,
    emission: { rgb: 0xa4fa61, shape: "halo", period: 0.38, duration: 0.29 },
  },
  load: async () => (await import("./index")).tieBomberGallery,
  cabin: {
    cushion: "chair",
    floor: { part: "well", edge: "max" },
    front: { part: "well", edge: "max" },
    async locate(inputs) {
      const { bomberAnchors } = await import("./index");
      return pilot(bomberAnchors(inputs));
    },
  },
};
export default drawing;
