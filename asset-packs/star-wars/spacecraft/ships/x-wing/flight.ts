import { pilot, type FlightDrawing } from "../../shared/flight-contract";

/** All four nacelles turn with the S-foils; the pilot remains in the central bath. */
const drawing: FlightDrawing = {
  flashes: () =>
    ["upper", "lower"].map((tier, i) => ({
      id: tier,
      label: i ? "Lower wing lasers" : "Upper wing lasers",
      parts: ["port", "starboard"].map((side) => side + "." + tier + ".extension"),
    })),
  frame: "xwing",
  profile: {
    id: "x-wing",
    name: "T-65 X-wing starfighter",
    cockpit: true,
    thrust: 82,
    speedLimit: 304,
    turnRate: 1.77,
    mass: 3,
    emission: { rgb: 0xff5b59, shape: "streak", period: 0.21, duration: 0.14 },
  },
  load: async () => (await import("./index")).xWingGallery,
  cabin: {
    cushion: "pilot",
    floor: { part: "bath", edge: "min" },
    front: { part: "bath.left.pedal", edge: "min" },
    async locate(inputs) {
      const { xWingAnchors } = await import("./index");
      return pilot(xWingAnchors(inputs));
    },
  },
};
export default drawing;
