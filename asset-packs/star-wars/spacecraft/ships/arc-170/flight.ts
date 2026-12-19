import { pilot, type FlightDrawing } from "../../shared/flight-contract";

/** The forward pilot is the driver. Do not substitute the raised navigator seat. */
const drawing: FlightDrawing = {
  // Aft ornaments do not belong to this forward light effect.
  flashes: () => [
    { id: "wings", label: "Wing lasers", parts: ["port.wing.finial", "starboard.wing.finial"] },
  ],
  frame: "arc",
  profile: {
    // These are actual named exhaust faces on the installed engine pods, not the number of flame sprites.
    engineLayout: [{ id:"port", outlets:["port.pod.glow"] },{ id:"starboard", outlets:["starboard.pod.glow"] }],
    id: "arc-170",
    name: "ARC-170 starfighter",
    cockpit: true,
    thrust: 68,
    speedLimit: 266,
    turnRate: 1.4,
    mass: 6.5,
    emission: { rgb: 0xff6f6c, shape: "streak", period: 0.26, duration: 0.19 },
  },
  load: async () => (await import("./index")).arc170Gallery,
  cabin: {
    cushion: "pilot.pad",
    floor: { part: "pilot.floor", edge: "max" },
    front: { part: "pilot.bulkhead2", edge: "min" },
    async locate(inputs) {
      const { arc170Anchors } = await import("./index");
      return pilot(arc170Anchors(inputs).stations.find((s) => s.id === "pilot"));
    },
  },
};
export default drawing;
