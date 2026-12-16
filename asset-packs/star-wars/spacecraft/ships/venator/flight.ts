import type { FlightDrawing } from "../../shared/flight-contract";

/** Retain the dedicated carrier refit, including its own inspection damage adapter. */
const drawing: FlightDrawing = {
  // One connected slide range in each of four stations per side. Each
  // contains two separate, laterally facing end discs. Far omits both.
  flashes: () =>
    (["port", "starboard"] as const).map((side, i) => ({
      id: side,
      label: i ? "Starboard bank" : "Port bank",
      outward: side,
      paired: true,
      parts: [1, 2, 3, 4].map((station) => side + "Turret" + String(station) + "Slide"),
    })),
  fixtures: async () => (await import("./flight-fixtures")).venatorFixtures,
  frame: "venator",
  profile: {
    id: "venator",
    name: "Venator-class Star Destroyer",
    cockpit: false,
    reason: "Capital bridge installations do not expose a pilot seat on the flight drawing.",
    thrust: 27,
    speedLimit: 126,
    turnRate: 0.54,
    mass: 112,
    emission: { rgb: 0x83aaff, shape: "halo", period: 0.63, duration: 0.41 },
  },
  load: async () => (await import("../../../levels/venator/installation")).venatorInspectionCard,
};
export default drawing;
