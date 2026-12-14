import { expect, it } from "vitest";
import { cladding, palette, substances } from "@scenurgy/buildings-pack/industrial/materials";
import {
  decodeIndustrial,
  industrialFields,
  defaults,
} from "@scenurgy/buildings-pack/industrial/parameters";

it("mixes eras in paint without changing physical pins or enabling weathered lamps", () => {
  const styles = industrialFields.filter((f) => f.group === "Style mix");
  expect(styles.length).toBe(16);
  for (const f of styles) {
    const p = decodeIndustrial({ [f.key]: 1 });
    expect(palette(p)["buildings:finish.wall"]?.rgb).not.toEqual(defaults.wallColour);
  }
  const mix = decodeIndustrial({ medieval: 1, scifi: 1, cladding: "brick", roofStock: "ceramic" });
  expect(cladding(mix)).toBe("brick");
  expect(substances(mix)).toMatchObject({ wall: "brick", floor: "concrete", roof: "ceramic" });
  expect(palette(mix)["buildings:finish.wall"]).toMatchObject({ metallic: 0, rgb: 0xccc6b8 });
  expect(palette(mix)["buildings:finish.roof"]?.metallic).toBe(0);
  for (let i = 0; i <= 100; i++) {
    const p = { ...mix, abandonment: i / 100 };
    const finish = palette(p);
    for (const f of Object.values(finish)) {
      for (const v of [f.roughness, f.weathering, f.opacity, f.metallic, f.clearFinish])
        if (v !== undefined && !(v >= 0 && v <= 1)) throw Error("Invalid PBR range");
    }
    expect(finish["buildings:finish.light"]?.emission).toBeCloseTo(
      p.lighting * (1 - p.abandonment) ** 2,
    );
  }
});
