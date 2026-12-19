import { describe, it, expect } from "vitest";
import { occludedInstruments } from "./tie-live-sightlines";
import { cockpitCrossings } from "./tie-live-clearance";
import { buildTieFighter } from "../../../asset-packs/star-wars/spacecraft/ships/tie-fighter";
import { buildTieInterceptor } from "../../../asset-packs/star-wars/spacecraft/ships/tie-interceptor";
import { buildTieBomber } from "../../../asset-packs/star-wars/spacecraft/ships/tie-bomber";
describe("Imperial cockpit physical envelopes", () => {
  for (const [id, build] of [
    ["ln", buildTieFighter],
    ["in", buildTieInterceptor],
    ["sa", buildTieBomber],
  ] as const) {
    it(
      id + " clears stock geometry and other equipment in real animated poses",
      async () => {
        const tested = [
          [0, "high", {}],
          [1, "eco", {}],
          [0, "high", { seatHeight: 0.39, slide: -0.06 }],
          [0, "high", { seatHeight: 0.39, slide: 0.06 }],
          [0, "high", { seatHeight: 0.5, slide: -0.06 }],
          [0, "high", { seatHeight: 0.5, slide: 0.06 }],
        ] as const;
        for (const [lod, quality, patch] of tested) {
          const model = await build(lod, { detailedCockpit: true, ...patch }, quality);
          const context = id + " " + lod + " " + quality + " " + JSON.stringify(patch);
          expect(cockpitCrossings(model.meshes, model.anchors.eye!), context).toEqual([]);
          expect(occludedInstruments(model.meshes, model.anchors.eye!), context).toEqual([]);
        }
      },
      90_000,
    );
  }
});
