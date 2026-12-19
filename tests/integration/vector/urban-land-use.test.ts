import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { validateMap, type Area, type LandUse, type VectorMap } from "@scenurgy/generation-pack";
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import { Mix } from "../../../apps/client/generation/Inspector";

const rectangle = (x0: number, z0: number, x1: number, z1: number) => [
  { x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 },
];

const zone = (
  id: string, landUse: LandUse, points: Area["points"],
  other: Pick<Area, "role" | "priority"> = { role: "district" },
): Area => ({ id, kind: "area", ...other, points, context: { landUse } });

const drawing = (features: VectorMap["features"] = []): VectorMap => ({
  version: 1, mode: "exterior", seed: 138,
  context: { era: "modern", region: "russia", density: 0.63, industry: 0.12 },
  features,
});

function admitted(map: VectorMap) {
  const result = prepareMap(map);
  expect(result.issues).toEqual([]);
  if (!result.prepared) throw new Error("Editor drawing must be admitted");
  return result.prepared;
}

describe("Editable district programmes", () => {
  it("uses the editor's JSON admission, independent scalar controls and true scoped Auto", () => {
    const city = zone("Borough", "residential", rectangle(1, -70, 260, 100), { role: "city" });
    const works = zone("Factory", "industrial", rectangle(80, 16, 200, 60));
    const reset = zone("MixedGate", "mixed", rectangle(109, 20, 132, 35));
    const map = drawing([city, works, reset]);
    const exported: unknown = JSON.parse(JSON.stringify(map));
    const checked = validateMap(exported);
    expect(checked.issues).toEqual([]);
    expect(checked.map?.features.map((f) => [f.id, f.context?.landUse])).toEqual([
      ["Borough", "residential"], ["Factory", "industrial"], ["MixedGate", "mixed"],
    ]);
    const result = admitted(map);
    expect(result.contextAt({ x: 110, z: 17 })).toMatchObject({
      landUse: "industrial", region: "russia", density: 0.63, industry: 0.12,
    });
    expect(result.contextAt({ x: 110, z: 23 }).landUse).toBe("mixed");
    expect(result.contextAt({ x: 60, z: 30 }).landUse).toBe("residential");
    expect(result.contextAt({ x: 270, z: 30 }).landUse).toBeUndefined();
    const auto: Area = { ...reset, context: { centrality: 0.31 } };
    expect(admitted({ ...map, features: [city, works, auto] }).contextAt({ x: 110, z: 23 }))
      .toMatchObject({ landUse: "industrial", centrality: 0.31 });
    const legacy = drawing();
    const prior = admitted(legacy);
    expect(prior.contextAt({ x: 110, z: 23 })).toEqual(legacy.context);
    expect(prior.landUseOverlap).toBeUndefined();
    expect(prior.landUseCovers).toBeUndefined();
    expect(Object.hasOwn(validateMap(JSON.parse(JSON.stringify(legacy))).map?.context ?? {}, "landUse")).toBe(false);
  });

  it("rejects misspellings, non-spatial land claims and interior world zoning", () => {
    const c = { landUse: "service" } as const;
    const cases: unknown[] = [
      { ...drawing(), context: { landUse: "auto" } },
      { ...drawing(), context: { landUse: "industrial-yard" } },
      { ...drawing(), context: { landUse: 0.92 } },
      { ...drawing(), context: { landUse: null } },
      { ...drawing(), mode: "interior", context: c },
      { ...drawing(), features: [{ id: "Pin", kind: "point", role: "object", at: { x: 0, z: 0 }, context: c, need: { classId: "house" } }] },
      { ...drawing(), features: [{ id: "PinChild", kind: "point", role: "object", at: { x: 0, z: 0 }, need: { classId: "house", context: c } }] },
      { ...drawing(), features: [{ id: "Road", kind: "line", role: "road", points: [{ x: 0, z: 0 }, { x: 64, z: 0 }], context: c }] },
      { ...drawing(), features: [{ ...zone("Lake", "service", rectangle(0, 0, 10, 10)), role: "lake" }] },
    ];
    for (const unsafe of cases) expect(validateMap(unsafe).issues).toMatchObject([{ code: "unsupported" }]);
  });

  it("surveys real occupied area across owner 127/128, resolves narrow holes and ignores touch-only", () => {
    const works = zone("Works", "industrial", rectangle(72, -20, 192, 90));
    const transit = zone("Transit", "service", rectangle(83, 24, 164, 60));
    const thin = zone("Dwellings", "residential", rectangle(127.25, 30, 127.255, 43), { role: "district", priority: 1 });
    const shared = rectangle(124, 26, 135, 47);
    const before = rectangle(108, 27, 119, 41);
    const touching = rectangle(120, 26, 127.25, 47);
    const outside = rectangle(185, 48, 194, 50);
    const neutral = zone("Reset", "mixed", rectangle(124, 28, 132, 45), { role: "district", priority: 2 });
    const maps = [
      drawing([works, transit, thin]),
      { ...drawing([thin, transit, works]), seed: 1449 },
    ];
    for (const map of maps) {
      const survey = admitted(map);
      // A tiny override wholly inside the envelope must block the full lease.
      expect(shared.every((p) => survey.contextAt(p).landUse === "service")).toBe(true);
      expect(survey.landUseOverlap?.(shared, ["residential"])).toBe(true);
      expect(survey.landUseCovers?.(shared, ["service", "industrial"])).toBe(false);
      expect(survey.landUseCovers?.(before, ["service", "industrial"])).toBe(true);
      expect(survey.landUseOverlap?.(touching, ["residential"])).toBe(false);
      expect(survey.landUseOverlap?.(outside, ["industrial"])).toBe(true);
      expect(survey.landUseCovers?.(outside, ["industrial"])).toBe(false);
      expect(survey.landUseCovers?.([outside[0]!, outside[1]!, outside[1]!], ["industrial"])).toBe(false);
      const reset = admitted({ ...map, features: [...map.features, neutral] });
      expect(reset.landUseOverlap?.(shared, ["residential"])).toBe(false);
      expect(reset.landUseOverlap?.(shared, ["mixed"])).toBe(true);
      expect(reset.landUseCovers?.(shared, ["mixed", "service"])).toBe(true);
    }
  });

  it("reports incompatible equal-rank zones rather than resolving by source name", () => {
    const cases = [
      zone("Works", "industrial", rectangle(20, 5, 65, 50)),
      zone("Transit", "service", rectangle(52, 16, 81, 57)),
    ];
    const survey = admitted(drawing(cases));
    const at = { x: 55, z: 20 };
    expect(() => survey.contextAt(at)).toThrow(/Incompatible landUse/);
    expect(() => survey.landUseOverlap?.(rectangle(54, 18, 60, 25), ["industrial"]))
      .toThrow(/Incompatible landUse/);
  });

  it("renders the real editor selector with the selected programme only for ground scopes", () => {
    const props = { value: { landUse: "service" as const }, onChange: () => undefined };
    const areas = renderToStaticMarkup(createElement(Mix, { ...props, landUse: true }));
    expect(areas).toContain("District land use");
    expect(areas).toContain("Auto / inherit");
    expect(areas).toContain("Mixed / default stock");
    expect(areas).toMatch(/value="service" selected=""/);
    expect(areas).toContain("Industrial activity intensity");
    const pin = renderToStaticMarkup(createElement(Mix, { ...props, value: {} }));
    expect(pin).not.toContain("District land use");
  });
});
