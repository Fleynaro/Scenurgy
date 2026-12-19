import { pilot, type FlightDrawing } from "../../shared/flight-contract";

/** The occupied tub and the astromech well have different floor datums. */
const drawing: FlightDrawing = {
  frame: "delta",
  flashes: () => [
    { id: "wings", label: "Wing caps", parts: ["port.hood.cap", "starboard.hood.cap"] },
  ],
  profile: {
    // These are actual named exhaust faces on the installed engine pods, not the number of flame sprites.
    engineLayout: [{ id:"port", outlets:["port.engine.aperture"] },{ id:"starboard", outlets:["starboard.engine.aperture"] }],
    id: "delta-7",
    name: "Delta-7 Jedi Starfighter",
    cockpit: true,
    thrust: 95,
    speedLimit: 331,
    turnRate: 2.04,
    mass: 1.9,
    emission: { rgb: 0x71aaff, shape: "spark", period: 0.16, duration: 0.14 },
  },
  load: async () => (await import("./index")).delta7Gallery,
  cabin: {
    cushion: "pilot.pad",
    floor: { part: "tub", edge: "max" },
    front: { part: "left.pedal", edge: "min" },
    async locate(inputs) {
      const { delta7Anchors } = await import("./index");
      return pilot(delta7Anchors(inputs));
    },
  },
};
export default drawing;
