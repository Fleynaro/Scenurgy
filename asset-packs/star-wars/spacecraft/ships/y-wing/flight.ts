import { pilot, type FlightDrawing } from "../../shared/flight-contract";

/** The forward pod owns the cushion; the tail socket belongs to a separate droid. */
const drawing: FlightDrawing = {
  flashes: (v) => [
    { id: "nose", label: "Nose pair", parts: ["port.cheek.tip", "starboard.cheek.tip"] },
    {
      id: "canopy",
      label: "Dorsal pair",
      parts: ["port.finial.fillet", "starboard.finial.fillet"],
      sloped: true,
      ...(Number(v.canopy) > 45 && { outward: "up" as const }),
    },
  ],
  frame: "ywing",
  profile: {
    // These are actual named exhaust faces on the installed engine pods, not the number of flame sprites.
    engineLayout: [{ id:"port", outlets:["port.pod.drive"] },{ id:"starboard", outlets:["starboard.pod.drive"] }],
    id: "y-wing",
    name: "BTL-A4 Y-wing starfighter",
    cockpit: true,
    thrust: 60,
    speedLimit: 237,
    turnRate: 1.22,
    mass: 7,
    emission: { rgb: 0xff973e, shape: "halo", period: 0.36, duration: 0.27 },
  },
  load: async () => (await import("./index")).yWingGallery,
  cabin: {
    cushion: "pilot.pad",
    floor: { part: "pod.floor", edge: "max" },
    front: { part: "pod.floor", edge: "max" },
    async locate(inputs) {
      const { yWingAnchors } = await import("./index");
      return pilot(yWingAnchors(inputs));
    },
  },
};
export default drawing;
