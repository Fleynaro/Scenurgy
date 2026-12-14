import type { FlightDrawing } from "../../shared/flight-contract";

/** This autonomous drawing has no upholstery or pilot port. */
const drawing: FlightDrawing = {
  frame: "vulture",
  flashes: () =>
    ["upper", "lower"].map((id) => ({
      id,
      label: id === "upper" ? "Upper split wings" : "Lower split wings",
      parts: ["port", "starboard"].map((side) => "vulture." + side + "." + id + ".well.inlay"),
    })),
  profile: {
    id: "vulture-droid",
    name: "Vulture Droid · Droid Starfighter",
    cockpit: false,
    reason: "Autonomous airframe without an occupant station.",
    thrust: 84,
    speedLimit: 284,
    turnRate: 1.89,
    mass: 1.8,
    emission: { rgb: 0xff5652, shape: "spark", period: 0.185, duration: 0.155 },
  },
  load: async () => (await import("./index")).vultureDroidGallery,
};
export default drawing;
