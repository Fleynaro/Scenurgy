import type { FlightDrawing } from "../../shared/flight-contract";

/** The raised module is an exterior cabin, not an installed crew station. */
const drawing: FlightDrawing = {
  flashes: () => [
    {
      id: "dorsal",
      label: "Dorsal pair",
      parts: ["dorsal.drum.trimport.tip", "dorsal.drum.trimstarboard.tip"],
      sloped: true,
    },
    {
      id: "ventral",
      label: "Ventral pair",
      parts: ["ventral.drum.trimport.tip", "ventral.drum.trimstarboard.tip"],
      sloped: true,
    },
    ...(["port", "starboard"] as const).map((side, i) => ({
      id: side,
      label: i ? "Starboard shoulder" : "Port shoulder",
      outward: side,
      sloped: true,
      parts: [0, 1].map((station) => side + ".shoulder.deck.dome" + String(station) + ".pin.tip"),
    })),
  ],
  frame: "cr90",
  profile: {
    id: "cr90",
    name: "CR90 corvette · Tantive IV",
    cockpit: false,
    reason: "Bridge windows do not imply a modelled chair.",
    thrust: 42,
    speedLimit: 181,
    turnRate: 0.97,
    mass: 32,
    emission: { rgb: 0xff7764, shape: "streak", period: 0.35, duration: 0.26 },
  },
  load: async () => (await import("./index")).cr90Gallery,
};
export default drawing;
