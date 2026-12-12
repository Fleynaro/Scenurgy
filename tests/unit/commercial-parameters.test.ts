import { expect, it } from "vitest";
import {
  commercialFields,
  defaults,
  styles,
  decodeCommercial,
} from "@scenurgy/buildings-pack/commercial/parameters";
import { checkedValues } from "../../apps/client/gallery/catalog";
import {
  modelPayload,
  validateModelRequest,
} from "../../apps/world-host/director-translation/model";

it("shares all commercial pins with the editor and isolated model relay", () => {
  const descriptor = {
    key: "buildings/commercial",
    fields: commercialFields,
    description: "Public buildings",
  };
  const draft = checkedValues(descriptor, defaults);
  expect(draft).toEqual(defaults);
  expect(new Set(commercialFields.map((f) => f.key)).size).toBe(Object.keys(defaults).length);
  const request = modelPayload(descriptor, draft, "Банк с двумя башнями");
  validateModelRequest(JSON.parse(request));
  expect(Object.keys(styles)).toHaveLength(20);
  const mixed = { roman: 0.814, gothic: 0.91, scifi: 0.5, interior: false, floors: 120 };
  expect(decodeCommercial(mixed)).toMatchObject(mixed);
  expect(Object.isFrozen(defaults)).toBe(true);
});
it.each([
  null,
  [],
  { floors: 0 },
  { floors: 1.25 },
  { width: Infinity },
  { driftZ: NaN },
  { twist: -226 },
  { purpose: "dwelling" },
  { interior: "true" },
  { doorWidth: undefined },
  { extra: 1 },
  { scifi: -0.01 },
  { accentColour: 0.8 },
])("rejects bad commercial input %o", (request) => {
  expect(() => decodeCommercial(request)).toThrow();
});
