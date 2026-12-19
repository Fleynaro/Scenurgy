import { expect, it } from "vitest";
import { defaults, fields, headHeight, parameters } from "@scenurgy/characters-deprecated-pack/parameters";

it("admits independent body controls, every editor endpoint and exact packed colours", () => {
  expect(fields.map((x) => x.key).sort()).toEqual(Object.keys(defaults).sort());
  expect(parameters({})).toEqual(defaults);
  for (const f of fields) {
    const values =
      f.kind === "select"
        ? f.options.map((o) => o.value)
        : f.kind === "range"
          ? [f.min, f.max]
          : [true, false];
    for (const value of values)
      expect(parameters({ [f.key]: value })).toMatchObject({ [f.key]: value });
  }
  const p = parameters({
    fat: 1,
    muscle: 1,
    shoulderWidth: 0,
    legLength: 0.125,
    shoes: "none",
    top: "longSleeve",
    bottom: "shorts",
  });
  expect(p).toMatchObject({ fat: 1, muscle: 1, legLength: 0.125 });
  expect(headHeight({ ...p, headSize: 1 })).toBeGreaterThan(headHeight(p));
});

it("rejects malformed, out-of-domain and playback-only properties without poisoning defaults", () => {
  for (const input of [
    null,
    [],
    { muscle: NaN },
    { fat: 1.1 },
    { skinColor: 4.8 },
    { height: 0 },
    { hair: "absent" },
    { top: 12 },
    { jawOpen: 0.5 },
  ]) {
    expect(() => parameters(input)).toThrow();
  }
  expect(parameters({})).toEqual(defaults);
});
