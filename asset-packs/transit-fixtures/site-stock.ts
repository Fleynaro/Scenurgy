import { siteAssetPack, siteNativeGround, sitePalette } from "@scenurgy/settlement-pack";
import type { SiteStyle } from "@scenurgy/settlement-pack";
import gate from "./fare-gate";
import machine from "./ticket-machine";
import stop from "./wheel-stop";

/** @param style - Local continuous surface policy. @param seed - Stable owner variation.
 * @returns Pinned native finish dials. An installed fixture neither creates a
 * rail line nor licenses a live ticket or vehicle operation. */
function finish(style: SiteStyle, seed: number) {
  const p = sitePalette(style, seed);
  return {
    steel: p.metal,
    alloy: p.accent,
    wear: Math.round(54 - style.richness * 46) / 100,
    polish: Math.round(22 + style.richness * 54) / 100,
  };
}

/** Only the freestanding transit fixtures are enrolled on level grade. The
 * platform, stair hood and marine fittings have physical peers not present here. */
export default siteAssetPack(
  "station-fixtures",
  "1.0.0",
  { Counter: "Ticketing fixture", Stop: "Low wheel restraint", GateFixture: "Gate fixture" },
  [
    siteNativeGround(machine.native, {
      name: "TicketMachine",
      label: "Freestanding ticket machine",
      services: ["station-fixtures:Counter"],
      useApproach: true,
      parcel: { widthM: 1.3, depthM: 1.3 },
      settings: finish,
    }),
    siteNativeGround(stop.native, {
      name: "WheelStop",
      label: "Low parking restraint",
      services: ["station-fixtures:Stop"],
      parcel: { widthM: 2.2, depthM: 1 },
      settings(style, seed) {
        return {
          ...finish(style, seed),
          substrate: style.period > 0.63 ? "rubber" : "concrete",
          concrete: sitePalette(style, seed).stone,
        };
      },
    }),
    siteNativeGround(gate.native, {
      name: "FareGate",
      label: "Static fare gate assembly",
      services: ["station-fixtures:GateFixture"],
      useApproach: true,
      parcel: { widthM: 2.5, depthM: 2.5 },
      settings: finish,
    }),
  ],
);
