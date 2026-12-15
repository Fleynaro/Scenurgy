import { pilot, type FlightDrawing } from "../../shared/flight-contract";

/** SpaceSim uses the actual drawing, not the decorative orbit staging.
 * Light streaks follow only the selected visible end caps. */
const drawing: FlightDrawing = {
  frame: "torrent",
  profile: {
    id: "v19-torrent",
    name: "V-19 Torrent",
    cockpit: true,
    thrust: 85,
    speedLimit: 298,
    turnRate: 1.86,
    mass: 2.8,
    emission: { rgb: 0xff4a41, shape: "streak", period: 0.19, duration: 0.136 },
  },
  load: async () => (await import("./index")).torrentGallery,
  flashes: () => [
    { id: "foils", label: "Wing lights", parts: ["port.foil.tip", "starboard.foil.tip"] },
  ],
  cabin: {
    cushion: "pilot",
    floor: { part: "bath", edge: "max" },
    front: { part: "bath.port.pedal", edge: "min" },
    async locate(values) {
      const { torrentAnchors } = await import("./index");
      return pilot(torrentAnchors(values));
    },
  },
};
export default drawing;
