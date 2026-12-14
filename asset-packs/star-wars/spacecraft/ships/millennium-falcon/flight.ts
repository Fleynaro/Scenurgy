import type { Vec3 } from "@scenurgy/contracts";
import { crownStrip } from "./profile";
import type { FlightDrawing } from "../../shared/flight-contract";

/** A recognizable side window is not proof of a chair inside this shell. */
const drawing: FlightDrawing = {
  exhaust: () => "arc",
  frame: "falcon",
  flashes: (v) => {
    const scale = Number(v.length) / 1000,
      width = (scale * Number(v.beam)) / 100;
    const metres = ([x, y, z]: Vec3): Vec3 => [width * x, scale * y, scale * z];
    return [1, -1].map((side) => ({
      id: side > 0 ? "upper" : "lower",
      label: side > 0 ? "Upper crown" : "Lower crown",
      parts: ["hull"],
      strips: [-1, 1].map((half) => {
        const [lo, hi] = crownStrip(side, half);
        return [metres(lo), metres(hi)] as const;
      }),
    }));
  },
  profile: {
    id: "millennium-falcon",
    name: "Millennium Falcon",
    cockpit: false,
    reason: "The offset cockpit is an exterior shell; it has no fitted pilot station.",
    thrust: 76,
    speedLimit: 316,
    turnRate: 1.45,
    mass: 13,
    emission: { rgb: 0xff7161, shape: "streak", period: 0.265, duration: 0.19 },
  },
  load: async () => (await import("./gallery")).default,
};
export default drawing;
