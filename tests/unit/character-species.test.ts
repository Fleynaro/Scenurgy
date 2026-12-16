import { expect, it } from "vitest";
import { defaults } from "@scenurgy/characters-deprecated-pack/parameters";
import {
  profiles,
  speciesIds,
  speciesDefaults,
  speciesParameters,
  resolveSpecies,
  traitsOf,
  mixFields,
} from "@scenurgy/characters-deprecated-pack/species";

/** @param input - Arbitrarily ordered public inputs. @returns The resolved
 * anatomy and its physical channel values through the package boundary. */
function blend(input: unknown) {
  const figure = resolveSpecies(speciesParameters(input));
  const t = traitsOf(figure);
  if (!t) throw Error("Missing chart");
  return { figure, t };
}

it("mixes anatomy before fitting clothes and uses the unassigned share for the base figure", () => {
  const neutral = blend({});
  expect(Object.entries(neutral.figure)).toEqual(Object.entries(defaults));
  expect(Object.values(neutral.t).every((x) => x === 0)).toBe(true);
  const partial = blend({
    orc: 0.23,
    top: "suit",
    neckwear: "tie",
    gloves: "full",
    shoeColor: 0x852211,
  });
  expect(partial.t.tusks).toBeCloseTo(0.23 * 0.98, 12);
  expect(partial.figure.height).toBeCloseTo(defaults.height * 1.023, 12);
  expect(partial.figure).toMatchObject({
    top: "suit",
    neckwear: "tie",
    gloves: "full",
    shoeColor: 0x852211,
  });
  expect(blend({ lynx: 0.3, reef: 0.7 })).toEqual(blend({ reef: 0.7, lynx: 0.3 }));
  expect(blend({ lynx: 1, reef: 1 })).toEqual(blend({ reef: 0.5, lynx: 0.5 }));
  const manual = blend({ drake: 1, horns: 0, antennae: 1, paletteBlend: 0, bodyBlend: 0 });
  expect(manual.t).toMatchObject({ horns: 0, antennae: 1, scales: 1 });
  expect(Object.entries(manual.figure)).toEqual(Object.entries(defaults));
});

it("keeps every endpoint distinct, finite and independent from the clothing selectors", () => {
  const seen = new Set<string>();
  for (const id of speciesIds) {
    const { figure, t } = blend({ [id]: 1 });
    expect(figure.skinColor).toBe(profiles[id].colors[0]);
    expect(figure.height).toBeCloseTo(defaults.height * profiles[id].scale, 12);
    expect(figure.armLength !== defaults.armLength || figure.legLength !== defaults.legLength).toBe(
      true,
    );
    expect(figure.top).toBe(defaults.top);
    seen.add(JSON.stringify(t));
  }
  expect(seen.size).toBe(speciesIds.length);
  expect(speciesIds.length).toBeGreaterThanOrEqual(30);
  expect(mixFields.length + Object.keys(defaults).length).toBe(Object.keys(speciesDefaults).length);
});

it("keeps 128 weighted mixtures within the hull and rejects malformed fields", () => {
  // A coprime stride varies all inputs independently of object insertion order.
  for (let i = 1; i <= 128; i++) {
    const weights = Object.fromEntries(
      speciesIds.map((id, j) => [id, ((i * (j + 1) * 31) % 131) / 130]),
    );
    const { figure, t } = blend(weights);
    expect(Object.values(t).every((x) => x >= 0 && x <= 1)).toBe(true);
    const sum = speciesIds.reduce((n, id) => n + (weights[id] ?? 0), 0);
    const scale =
      speciesIds.reduce((n, id) => n + (weights[id] ?? 0) * profiles[id].scale, 0) / sum;
    expect(figure.height).toBeCloseTo(scale * defaults.height, 12);
  }
  for (const bad of [-1, 1.01, NaN, Infinity, undefined, true, "1", {}, []]) {
    expect(() => speciesParameters({ saurian: bad })).toThrow();
    expect(() => speciesParameters({ tusks: bad })).toThrow();
  }
  for (const bad of [
    null,
    [],
    { gloves: "fins" },
    { jawOpen: 0.4 },
    { unknownRace: 1 },
    { constructor: 1 },
    JSON.parse('{"__proto__":1}') as unknown,
  ])
    expect(() => speciesParameters(bad)).toThrow();
});
