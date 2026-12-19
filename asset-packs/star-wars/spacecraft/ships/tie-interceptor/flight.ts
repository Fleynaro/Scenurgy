import { pilot, type FlightDrawing } from "../../shared/flight-contract";

/** Follow the shared chair datum in the shallower interceptor wing layout. */
const drawing: FlightDrawing = {
  flashes: () =>
    ["upper", "lower"].map((tier, i) => ({
      id: tier,
      label: i ? "Lower wing pair" : "Upper wing pair",
      parts: ["port", "starboard"].map((side) => side + "." + tier + ".plug"),
    })),
  frame: "interceptor",
  profile: {
    // These are actual named exhaust faces on the installed engine pods, not the number of flame sprites.
    engineLayout: [{ id:"left", outlets:["left.light"] },{ id:"right", outlets:["right.light"] }],
    id: "tie-interceptor",
    name: "TIE Interceptor",
    cockpit: true,
    thrust: 103,
    speedLimit: 347,
    turnRate: 2.09,
    mass: 1.95,
    emission: { rgb: 0x73ffc2, shape: "spark", period: 0.145, duration: 0.125 },
  },
  load: async () => (await import("./index")).tieInterceptorGallery,
  cabin: {
    cushion: "chair",
    floor: { part: "well", edge: "max" },
    front: { part: "well", edge: "max" },
    async locate(inputs) {
      const { interceptorAnchors } = await import("./index");
      return pilot(interceptorAnchors(inputs));
    },
  },
};
export default drawing;
