import { expect, it } from "vitest";
import buildings from "@scenurgy/buildings-pack/gallery";
import roads from "@scenurgy/routes-pack/roadway/gallery";
import { createResolver } from "@scenurgy/generation-pack/providers";
import { measure } from "../../../apps/client/gallery/catalog";
import type { GalleryBuilder, GalleryValues } from "@scenurgy/asset-sdk";

async function samples(cards: readonly GalleryBuilder[], id: string, changes: GalleryValues) {
  const card = cards.find((c) => c.id === id);
  const values = card?.presets[0]?.values;
  if (!values) throw Error("Missing card " + id);
  const model = await card.build({ ...values, ...changes });
  measure(model);
  return new Map(model.meshes.map((m) => [m.material, m.stock]));
}

it("uses physical stocks from all four buildings families without a style switch", async () => {
  for (const { id } of buildings) {
    const finishes = await samples(buildings, id, { lod: "mid", cladding: "brick" });
    expect(finishes.get("buildings:finish.wall"), id).toBe(id === "houses" ? "clay" : "brick");
    expect(finishes.get("buildings:finish.glass"), id).toBe("glass");
  }
  const metal = await samples(buildings, "commercial", { lod: "mid", cladding: "metal" });
  expect(metal.get("buildings:finish.wall")).toBe("panel");
  expect(metal.get("buildings:finish.trim")).toBe("enamel");
});

it("keeps the paint, kerb, aggregate and sidewalk separate on a bent roadway", async () => {
  const result = await samples(roads, "roadway", {
    lod: 1,
    course: "asphalt",
    walkLeft: 2,
    crossing: 3,
    bend: 21,
  });
  expect(result.get("routes:road")).toBe("asphalt");
  expect(result.get("routes:walk")).toBe("paving");
  expect(result.get("routes:kerb")).toBe("stone");
  expect(result.get("routes:paint")).toBe("marking");
  expect(result.get("routes:base")).toBe("gravel");
});

it("carries the authored construction stock through a native Vector demand", async () => {
  const demand = createResolver();
  const bench = await demand({
    id: "waiting",
    classId: "bench",
    lod: 1,
    seed: 741,
    params: { shell: "wood" },
  });
  expect(bench.issue).toBeUndefined();
  const materials = bench.asset?.meshes.map((m) => m.stock);
  expect(materials).toContain("timber");
  expect(materials).toContain("enamel");
  expect(bench.asset?.meshes.some((m) => m.surfaceMap || m.flow)).toBe(false);
  for (const [classId, stock] of [
    ["street-clock", "metal"],
    ["service-cabinet", "enamel"],
    ["stair-hood", "concrete"],
    ["trellis", "timber"],
  ] as const) {
    const item = await demand({ id: "site", classId, lod: 1, seed: 9781 });
    expect(item.issue, classId).toBeUndefined();
    expect(
      item.asset?.meshes.map((m) => m.stock),
      classId,
    ).toContain(stock);
  }
  const office = await demand({
    id: "entry",
    classId: "commercial",
    lod: 1,
    seed: 64,
    params: { cladding: "stone" },
  });
  expect(office.issue).toBeUndefined();
  expect(office.asset?.meshes.map((m) => m.stock)).toContain("ashlar");
});
