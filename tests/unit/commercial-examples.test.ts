import { expect, it } from "vitest";
import { examples } from "@scenurgy/buildings-pack/commercial/examples";
import { commercialFields, decodeCommercial } from "@scenurgy/buildings-pack/commercial/parameters";
import { checkedValues } from "../../apps/client/gallery/catalog";
it("keeps every commercial study editable, covering every use and both occupancy modes", () => {
  const uses = new Set(),
    modes = new Set();
  expect(examples.length).toBeGreaterThanOrEqual(30);
  expect(new Set(examples.map((p) => p.name)).size).toBe(examples.length);
  for (const e of examples) {
    const { cutaway, seed, lod, ...controls } = e.values;
    expect(lod).toBe("near");
    expect(cutaway).toBe(0);
    expect(Number.isInteger(seed)).toBe(true);
    const data = decodeCommercial(controls);
    expect(checkedValues({ fields: commercialFields }, controls)).toEqual(data);
    uses.add(data.purpose);
    modes.add(data.interior);
  }
  expect(uses.size).toBe(14);
  expect(uses.has("sports")).toBe(true);
  expect(modes.size).toBe(2);
});
