import type { FlightDrawing } from "../../shared/flight-contract";

/** The visual pulse samples use painted model caps only. No occupant
 * station or alternate hull: the gallery drawing goes to SpaceSim as-is. */
const drawing: FlightDrawing = {
  frame: "tri",
  flashes: () => [
    { id: "axial", label: "Axial pulse", parts: ["nose.tip"] },
    {
      id: "crescents",
      label: "Wing pulses",
      parts: ["dorsal.pin.tip", "starboard.pin.tip", "port.pin.tip"],
    },
  ],
  profile: {
    id: "droid-tri-fighter",
    name: "Droid Tri-Fighter",
    cockpit: false,
    reason: "Autonomous droid with a spherical core, not a pilot cabin.",
    thrust: 89,
    speedLimit: 293,
    turnRate: 1.96,
    mass: 1.65,
    emission: { rgb: 0xff3839, shape: "streak", period: 0.16, duration: 0.15 },
  },
  load: async () => (await import("./index")).triGallery,
};
export default drawing;
