import { pilot, type FlightDrawing } from "../../shared/flight-contract";

/** The rotated hull preserves the level seat and eye poses of the swivel cradle. */
const drawing: FlightDrawing = {
  // The parked skin and the flight skin are a quarter turn apart.
  flashes: (v) =>
    ["port", "starboard"].map((side, i) => ({
      id: side,
      label: i ? "Starboard pair" : "Port pair",
      parts: ["a", "b"].map((tip) => side + ".spine.tip." + tip),
      ...(v.gear && { outward: "up" as const }),
    })),
  exhaust: (values) => (values.gear ? "down" : "aft"),
  frame: "firespray",
  profile: {
    id: "slave-i",
    name: "Slave I · Firespray-31",
    cockpit: true,
    thrust: 63,
    speedLimit: 244,
    turnRate: 1.47,
    mass: 9.5,
    emission: { rgb: 0xf48069, shape: "halo", period: 0.34, duration: 0.29 },
  },
  load: async () => (await import("./index")).firesprayGallery,
  cabin: {
    cushion: "pilot",
    floor: { part: "cradle", edge: "max" },
    front: { part: "cradle", edge: "max" },
    async locate(inputs) {
      const { firesprayAnchors } = await import("./index");
      return pilot(firesprayAnchors(inputs));
    },
  },
};
export default drawing;
