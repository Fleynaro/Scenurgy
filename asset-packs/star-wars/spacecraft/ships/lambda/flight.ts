import { pilot, type FlightDrawing } from "../../shared/flight-contract";

/** The left-hand chair is the pilot seat, not the centred boarding aisle. */
const drawing: FlightDrawing = {
  frame: "lambda",
  flashes: () => [
    {
      id: "hubs",
      label: "Forward hub pairs",
      parts: [
        "port.hub.starboard.inner",
        "port.hub.starboard.outer",
        "starboard.hub.starboard.inner",
        "starboard.hub.starboard.outer",
      ],
    },
  ],
  profile: {
    id: "lambda",
    name: "Lambda-class T-4a Shuttle",
    cockpit: true,
    thrust: 46,
    speedLimit: 190,
    turnRate: 0.97,
    mass: 14,
    emission: { rgb: 0x96ff87, shape: "streak", period: 0.39, duration: 0.24 },
  },
  load: async () => (await import("./index")).lambdaGallery,
  cabin: {
    cushion: "pilot",
    floor: { part: "port.catwalk", edge: "max" },
    async locate(inputs) {
      const { lambdaAnchors } = await import("./index");
      return pilot(lambdaAnchors(inputs));
    },
  },
};
export default drawing;
