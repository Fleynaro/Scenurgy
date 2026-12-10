import { expect, it } from "vitest";
import { presetFixtures } from "../../packages/test-harness/presets";

it("enumerates the ten planned fixture identities, seed values and required evidence without provider binding", () => {
  expect(presetFixtures.map((item) => item.id)).toEqual(["P01", "P02", "P03", "P04", "P05", "P06", "P07", "P08", "P09", "P10"]);
  expect(presetFixtures.map((item) => item.seed)).toEqual(["41001", "41002", "41003", "41004", "41017", "41006", "41007", "41008", "41009", "41010"]);
  for (const fixture of presetFixtures) {
    expect(fixture.capabilities.length).toBeGreaterThan(0);
    expect(new Set(fixture.capabilities).size).toBe(fixture.capabilities.length);
    expect(fixture.evidence.length).toBeGreaterThan(0);
    expect(Object.isFrozen(fixture)).toBe(true);
    expect(Object.isFrozen(fixture.capabilities)).toBe(true);
    expect(Object.isFrozen(fixture.evidence)).toBe(true);
  }
  expect(presetFixtures.find((item) => item.id === "P05")?.evidence).toContain("c1-c12 river-town constraints");
});
