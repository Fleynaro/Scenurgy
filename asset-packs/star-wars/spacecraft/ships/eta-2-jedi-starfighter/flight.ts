import type { FlightDrawing } from "../../shared/flight-contract";

/** The seat track moves in millimetres inside a uniformly scaled airframe. */
const drawing: FlightDrawing = {
  frame: "eta",
  flashes: () => [
    { id: "rails", label: "Tine rims", parts: ["port.rim", "starboard.rim"], sloped: "segmented" },
  ],
  profile: {
    id: "eta-2-jedi-starfighter",
    name: "Eta-2 Jedi Starfighter",
    cockpit: true,
    thrust: 105,
    speedLimit: 350,
    turnRate: 2.1,
    mass: 1.45,
    emission: { rgb: 0x89daff, shape: "streak", period: 0.15, duration: 0.105 },
  },
  load: async () => (await import("./index")).eta2Gallery,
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
      const p = decodeActis(inputs);
      if (!p.upholstery) return;
      const { seat, eye } = pilotFrame(p),
        k = p.length / 5.47;
      // Top of the tub, not the bottom of its thick floor.
      return { seat: mul(seat, k), eye: mul(eye, k), floor: 0.634 * k };
    },
  },
};
export default drawing;
