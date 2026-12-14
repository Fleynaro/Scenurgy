import { expect, it, vi } from "vitest";
import type { GalleryBuilder, GalleryBuildContext, GalleryTextureQuality, GalleryValues } from "@scenurgy/asset-sdk";
import type { Card } from "../../apps/client/gallery/catalog";
import { buildPreview } from "../../apps/client/gallery/wardrobe-registry";

const values = { lod: "near" } as const;
const fields: GalleryBuilder["fields"] = [
  { key: "lod", label: "LOD", group: "Geometry", kind: "select", options: [{ value: "near", label: "Near" }] },
];
const key = "test/quality";
const look = { key, values, outfit: [] };
function installed(builder: GalleryBuilder) {
  const { build: _build, buildGeometry: _geometry, buildInspection: _inspect, equipmentBody: _body, ...data } = builder;
  const card: Card = { ...data, key, pack: "test" };
  return { builders: new Map([[key, builder]]), providers: new Map(), catalog: { items: [card], warnings: [] } };
}

it("composes independently chosen geometry and material budgets, preserving distance LOD", async () => {
  const model = { meshes: [] };
  const build = vi.fn(() => model);
  const buildGeometry = vi.fn((_values: GalleryValues, _context: GalleryBuildContext) => model);
  const buildInspection = vi.fn((_values: GalleryValues, _material: GalleryTextureQuality, _context?: GalleryBuildContext) => model);
  const builder: GalleryBuilder = { id: "quality", name: "Quality", description: "Fixture",
    category: "fixture", tags: [], fields, presets: [{ name: "Default", description: "Fixture", values }],
    build, buildGeometry, buildInspection };
  const registry = installed(builder);
  await buildPreview(registry, key, look, undefined, "eco", "ultra");
  expect(buildInspection).toHaveBeenCalledWith(values, "eco", { geometryQuality: "ultra" });
  await buildPreview(registry, key, look, undefined, undefined, "high");
  expect(buildGeometry).toHaveBeenCalledWith(values, { geometryQuality: "high" });
  await buildPreview(registry, key, look);
  expect(build).toHaveBeenCalledWith(values);
  expect(build).toHaveBeenCalledTimes(1);
});
