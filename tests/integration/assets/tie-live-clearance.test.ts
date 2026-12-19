import { describe, it, expect } from "vitest";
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
        const model = await build(0, { detailedCockpit: true }, "high");
        expect(cockpitCrossings(model.meshes, model.anchors.eye!)).toEqual([]);
      },
      90_000,
    );
  }
});
