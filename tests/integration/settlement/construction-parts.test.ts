import { expect, it } from "vitest";
import {
  constructionParts,
  measuredJoin,
  surveyConstruction,
} from "@scenurgy/settlement-pack/specialists/circulation/geometry";
import type {
  PartPose,
  PartReadback,
  PartSize,
} from "@scenurgy/settlement-pack/specialists/circulation/geometry";
import { parseWorldSeed } from "@scenurgy/contracts";

const signal = new AbortController().signal;

it.each([19, 1289, 92371])(
  "checks independent frontage, internal level change and wet crossings on seed %i",
  async (seed) => {
    const survey = await surveyConstruction(parseWorldSeed(seed, ""), signal);
    if (!survey) throw Error("Terrace unavailable");
    function part(id: string, at: PartPose, size?: PartSize): PartReadback {
      const link = constructionParts.find((p) => p.id === "circulation:" + id);
      const built = link && survey && link.measure(at, size ?? link.size, survey, signal);
      if (!built) throw Error("Missing measured " + id);
      return built;
    }
    const at = { x: 36000, z: 24000 },
      shell = part("loft", at),
      stair = part("flight", { ...at, mounted: true }),
      road = part("paving", { x: 32000, z: 24000 });
    expect(measuredJoin("circulation:ascentIn", stair, shell, signal)).toBe(true);
    expect(measuredJoin("circulation:continues", road, shell, signal)).toBe(true);
    const different = part("gable", { x: 40000, z: 32000 });
    expect(measuredJoin("circulation:ascentIn", stair, different, signal)).toBe(false);
    expect(measuredJoin("circulation:continues", road, different, signal)).toBe(false);
    const paved = part("paving", { x: 36000, z: 32000 }),
      lot = part("surveyPlot", { x: 36000, z: 32000 });
    expect(measuredJoin("circulation:continues", paved, different, signal)).toBe(true);
    expect(measuredJoin("circulation:restsOn", different, lot, signal)).toBe(true);
    const deck = part("deck", { x: 2000, z: 20000 }),
      right = part("paving", { x: 30000, z: 20000 });
    expect(deck.run?.crossesWater).toBe(true);
    expect(measuredJoin("circulation:continues", deck, right, signal)).toBe(true);
    expect(measuredJoin("circulation:continues", right, deck, signal)).toBe(false);
    expect(road.run?.crossesWater).toBe(false);
  },
);
