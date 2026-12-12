import { expect, it } from "vitest";
import {
  apartmentFields,
  defaults,
  decodeApartment,
} from "@scenurgy/buildings-pack/apartments/parameters";
import { checkedValues } from "../../apps/client/gallery/catalog";

it("shares an exact, complete editor domain with the apartment request codec", () => {
  expect(checkedValues({ fields: apartmentFields }, defaults)).toEqual(defaults);
  expect(new Set(apartmentFields.map((f) => f.key)).size).toBe(Object.keys(defaults).length);
  expect(Object.isFrozen(defaults)).toBe(true);
  const mix = { floors: 99, twist: -111.5, roman: 0.817, panel: 0.81, scifi: 1, interior: false };
  expect(decodeApartment(mix)).toMatchObject(mix);
});
it.each([
  { floors: 3.3 },
  { floors: 101 },
  { width: 16.99 },
  { twist: 151 },
  { doorWidth: NaN },
  { gothic: -0.001 },
  { panel: Infinity },
  { scifi: "1" },
  { roof: "attic" },
  { glassColour: 1.5 },
  { interior: 1 },
  { interior: undefined },
  { unlisted: true },
])("refuses invalid residential pins %o", (bad) => {
  expect(() => decodeApartment(bad)).toThrow();
});
