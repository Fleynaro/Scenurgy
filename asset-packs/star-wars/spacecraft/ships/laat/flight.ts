import type { FlightDrawing } from "../../shared/flight-contract";

/** Always use the forward tandem seat, not a side blister or the aft chair. */
const drawing: FlightDrawing = {
  frame: "laat",
  flashes: () => [{ id: "chin", label: "Chin lights", parts: ["port.chin", "starboard.chin"] }],
  profile: {
    id: "laat-gunship",
    name: "Republic Gunship LAAT/i",
    cockpit: true,
    thrust: 52,
    speedLimit: 200,
    turnRate: 1.15,
    mass: 12,
    emission: { rgb: 0x7dfacb, shape: "spark", period: 0.28, duration: 0.19 },
  },
  load: async () => (await import("./gallery")).default,
  departure: { doorOpening: 0 },
  cabin: {
    cushion: "forward.seat",
    async locate(inputs) {
      const { stations, metric, decodeInspection } = await import("./stations");
      const p = decodeInspection(inputs),
        forward = stations(p).find((a) => a.name === "forward");
      if (!forward) return;
      const k = p.length / 17.69;
      return { seat: metric(forward.seat, k), eye: metric(forward.eye, k) };
    },
  },
};
export default drawing;
