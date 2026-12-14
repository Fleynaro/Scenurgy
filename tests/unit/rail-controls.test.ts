import { it, expect } from "vitest";
import { defaults, fields, parameters } from "@scenurgy/vehicles-pack/trains/parameters";
import type { GalleryValues } from "@scenurgy/asset-sdk";

/** @param name - Inspector key. @param values - Sparse overrides.
 * @returns Applicability using the workbench OR-of-ANDs contract. */
function shown(name: string, values: GalleryValues) {
  const all: GalleryValues = { ...defaults, ...values };
  const f = fields.find((f) => f.key === name);
  if (!f) throw Error("Missing " + name);
  return (
    !f.visibleWhen ||
    f.visibleWhen.some((c) => Object.entries(c).every(([k, v]) => v.some((x) => x === all[k])))
  );
}
it("uses one complete field grid and rejects unknown, non-finite or off-grid pins", () => {
  expect(fields.length).toBeGreaterThan(250);
  expect(Object.keys(defaults)).toHaveLength(fields.length);
  expect(parameters(defaults)).toEqual(defaults);
  for (const f of fields)
    for (const c of f.visibleWhen ?? [])
      for (const [k, values] of Object.entries(c)) {
        expect(Object.hasOwn(defaults, k), k).toBe(true);
        for (const x of values) parameters({ [k]: x });
      }
  for (const p of [
    { constructor: "bad" },
    { gauge: NaN },
    { gauge: 1.4355 },
    { length: 40 },
    { kind: "boat" },
  ])
    expect(() => parameters(p)).toThrow();
});
it("keeps mixed-service controls scoped to present roles, including implicit tenders", () => {
  expect(shown("dinerTables", { kind: "steam", groupB: "diner" })).toBe(true);
  expect(shown("dinerTables", { kind: "steam", groupB: "none" })).toBe(false);
  expect(shown("coalLevel", { kind: "steam", tender: true, tenderLoad: "coal" })).toBe(true);
  expect(shown("coalLevel", { kind: "steam", tender: false })).toBe(false);
  expect(shown("tankSkin", { kind: "maglev", tail: "tank" })).toBe(true);
  expect(shown("tankSkin", { kind: "emu", groupA: "baggage" })).toBe(false);
});
it("offers automatic gangway edits only for actually neighbouring passenger vehicles", () => {
  expect(shown("folds", { kind: "coach", heads: 2 })).toBe(true);
  expect(shown("gangwaySeal", { kind: "coach", groupA: "tank", tail: "sleeper" })).toBe(false);
  expect(shown("gangwayWidth", { kind: "coach", groupC: "sleeper" })).toBe(true);
  const mix = { kind: "diesel", groupA: "coach", groupB: "tank", groupC: "sleeper" };
  expect(shown("folds", mix)).toBe(false);
  expect(shown("folds", { ...mix, repeats: 2 })).toBe(true);
  expect(shown("folds", { ...mix, gangway: "articulated" })).toBe(true);
  expect(shown("gangwayWidth", { ...mix, gangway: "articulated" })).toBe(false);
  expect(shown("folds", { kind: "diesel", groupA: "coach", countA: 2 })).toBe(true);
  expect(shown("folds", { kind: "tank", heads: 2 })).toBe(false);
});
