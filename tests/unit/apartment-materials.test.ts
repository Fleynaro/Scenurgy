import { validGalleryStock } from "@scenurgy/asset-sdk";
import { examples } from "@scenurgy/buildings-pack/apartments/examples";
import { describe, expect, it } from "vitest";
import { palette, substances } from "@scenurgy/buildings-pack/apartments/materials";
import {
  apartmentFields,
  decodeApartment,
  defaults,
} from "@scenurgy/buildings-pack/apartments/parameters";
import { finishes } from "@scenurgy/buildings-pack/houses/draft";

const styles = apartmentFields.filter((f) => f.group === "Style mix").map((f) => f.key);

describe("apartment finishes", () => {
  it("uses a neutral remainder, blends independent influences and respects the physical pin", () => {
    const base = palette(defaults)["buildings:finish.wall"]?.rgb;
    expect(base).toBe(defaults.wallColour);
    const stone = decodeApartment({ gothic: 1 }),
      metal = decodeApartment({ scifi: 1 });
    expect(substances(stone).wall).toBe("stone");
    expect(substances(metal).wall).toBe("metal");
    expect(substances(decodeApartment({ panel: 1 })).wall).toBe("concrete");
    for (const style of styles) {
      expect(palette(decodeApartment({ [style]: 1 }))["buildings:finish.wall"]?.rgb).not.toBe(base);
    }
    // Gothic grey (152,142,133) and blue steel (181,200,215), rounded once.
    const hybrid = decodeApartment({ gothic: 1, scifi: 1, cladding: "brick" });
    expect(palette(hybrid)["buildings:finish.wall"]).toMatchObject({
      rgb: 0xa7abae,
      metallic: 0,
      stock: "brick",
    });
    // The recessed course has the wall's substance, not another entire bond.
    expect(palette(hybrid)["buildings:finish.mortar"]?.stock).toBe("clay");
    expect(substances(hybrid)).toMatchObject({ wall: "brick", mortar: "brick", glass: "glass" });
    // Half Gothic and half neutral plaster (228,213,190).
    expect(palette(decodeApartment({ gothic: 0.5 }))["buildings:finish.wall"]?.rgb).toBe(0xbeb2a2);
  });

  it("preserves explicit black and white, independent PBR limits and every substrate as the building weathers", () => {
    const p = decodeApartment({
      ...Object.fromEntries(styles.map((key) => [key, 1])),
      cladding: "wood",
      customColours: true,
      wallColour: 0,
      trimColour: 0xffffff,
      roofColour: 0x123456,
      panelColour: 0x789abc,
      accentColour: 0x0080ff,
      glassColour: 0x001122,
      glassOpacity: 0,
      wallRoughness: 0,
      metalness: 1,
      lighting: 1,
    });
    const clean = palette(p);
    for (const role of ["wall", "roof", "trim", "accent", "glass", "panel"] as const) {
      expect(clean["buildings:finish." + role]?.rgb).toBe(p[`${role}Colour`]);
    }
    expect(clean["buildings:finish.glass"]?.opacity).toBe(0);
    expect(clean["buildings:finish.wall"]).toMatchObject({ roughness: 0, metallic: 0 });
    expect(clean["buildings:finish.metal"]?.metallic).toBe(1);
    expect(clean["buildings:finish.light"]?.emission).toBe(1);
    const aged = { ...p, abandonment: 1 };
    const ruin = palette(aged);
    expect(substances(aged)).toEqual(substances({ ...p, customColours: false }));
    expect(substances(aged).wall).toBe("wood");
    expect(ruin["buildings:finish.metal"]?.metallic).toBe(0);
    expect(ruin["buildings:finish.light"]?.emission).toBe(0);
    expect(ruin["buildings:finish.glass"]?.clearFinish).toBe(0);
    expect(ruin["buildings:finish.wall"]?.roughness).toBeGreaterThan(0);
    expect(palette({ ...p, floors: 80, interior: false, twist: 90 })).toEqual(clean);
    expect(() => decodeApartment({ ...p, accentColour: 0x1000000 })).toThrow();
  });

  it("keeps all registered roles in range over 101 independent paint and wear samples", () => {
    const keys = finishes.map((role) => "buildings:finish." + role).sort();
    for (let i = 0; i <= 100; i++) {
      const p = decodeApartment({
        ...Object.fromEntries(styles.map((key, j) => [key, ((i * 13 + j * 37) % 101) / 100])),
        abandonment: i / 100,
        glassOpacity: 1 - i / 100,
        metalness: i / 100,
        wallRoughness: 1 - i / 100,
      });
      const appearances = palette(p);
      expect(Object.keys(appearances).sort()).toEqual(keys);
      expect(Object.keys(substances(p)).sort()).toEqual([...finishes].sort());
      for (const role of finishes) {
        const sample = appearances["buildings:finish." + role];
        if (!sample || !validGalleryStock(sample))
          throw Error("Invalid substrate " + role + " at " + String(i));
        // Stock is a named treatment, not a unit scalar. Only the diffuser
        // and worn remnants have no underlying material to texture. Keep
        // stockStrength (when present) under the same checks as roughness.
        const { rgb, weatheringScale, stock, ...unit } = sample;
        const bare = role === "light" || role === "worn";
        if ((stock === undefined) !== bare)
          throw Error("Unexpected substrate coverage for " + role + " at " + String(i));
        if (
          !Number.isInteger(rgb) ||
          rgb < 0 ||
          rgb > 0xffffff ||
          !weatheringScale ||
          !Number.isFinite(weatheringScale) ||
          !(weatheringScale > 0) ||
          !Object.values(unit).every(
            (value) => typeof value === "number" && value >= 0 && value <= 1,
          )
        )
          throw Error("Invalid PBR sample " + String(i) + " for " + role);
      }
    }
  });
});

it("opens complete distinct exterior recipes covering every style, plan family and roof shape", () => {
  expect(examples.length).toBeGreaterThanOrEqual(36);
  expect(new Set(examples.map((e) => e.name)).size).toBe(examples.length);
  const recipes = examples.map(({ values }) => {
    const { seed, lod, cutaway, ...recipe } = values;
    expect(lod).toBe("near");
    expect(cutaway).toBe(0);
    expect(Number.isSafeInteger(seed)).toBe(true);
    const p = decodeApartment(recipe);
    expect(recipe).toEqual(p);
    return p;
  });
  expect(new Set(recipes.map((p) => JSON.stringify(p))).size).toBe(recipes.length);
  for (const field of apartmentFields) {
    const values = examples.map((e) => e.values[field.key]);
    if (field.group === "Style mix")
      expect(values.some((v) => typeof v === "number" && v > 0)).toBe(true);
    if (field.kind === "select" && ["footprint", "roof"].includes(field.key))
      for (const opt of field.options)
        if (opt.value !== "auto") expect(values).toContain(opt.value);
  }
});
