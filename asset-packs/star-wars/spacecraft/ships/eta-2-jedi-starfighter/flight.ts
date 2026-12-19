import type { FlightDrawing } from "../../shared/flight-contract";

/** The seat track moves in millimetres inside a uniformly scaled airframe. */
const drawing: FlightDrawing = {
  frame: "eta",
  flashes: () => [
    { id: "rails", label: "Tine rims", parts: ["port.rim", "starboard.rim"], sloped: "segmented" },
  ],
  profile: {
    // These are actual named exhaust faces on the installed engine pods, not the number of flame sprites.
    engineLayout: [{ id:"left", outlets:["left.pod.glow"] },{ id:"right", outlets:["right.pod.glow"] }],
    id: "eta-2-jedi-starfighter",
    name: "Eta-2 Jedi Starfighter",
    cockpit: true,
    thrust: 105,
    speedLimit: 350,
    turnRate: 2.1,
    mass: 1.45,
    emission: { rgb: 0x89daff, shape: "streak", period: 0.15, duration: 0.105 },
  },
  // Flight retains the proven seat, floor and camera ports of the previous provider.
  // Models uses the v9 skin; it is not a substitute for those gameplay contracts.
  load: async () => (await import("./gallery")).eta2FlightGallery,
  departure: { gear: false },
  cabin: {
    cushion: "seat",
    front: { part: "well.left.pedal", edge: "min" },
    async locate(inputs) {
      const [{ decodeActis }, { pilotFrame }, { mul }] = await Promise.all([
        import("./refit/controls"),
        import("./refit/pilot"),
        import("./surfaces"),
      ]);
      const { detailedCockpit: _deck, ...legacy } = inputs;
      const p = decodeActis(legacy);
      if (!p.upholstery) return;
      const { seat, eye } = pilotFrame(p),
        k = p.length / 5.47;
      // Top of the tub, not the bottom of its thick floor.
      return { seat: mul(seat, k), eye: mul(eye, k), floor: 0.634 * k };
    },
  },
};
export default drawing;
