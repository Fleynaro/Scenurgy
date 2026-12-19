import { expect, it } from "vitest";
import { mc75Gallery } from "@scenurgy/star-wars-pack/spacecraft/mc75";
import { checkedValues, discover, measure } from "../../apps/client/gallery/catalog";

it("exposes MC75 through the public subpath and the Models orbit gallery", async () => {
  const { builders, catalog } = await discover({
    "/asset-packs/star-wars/gallery.ts": () => import("@scenurgy/star-wars-pack/gallery"),
  });
  expect(catalog.warnings).toEqual([]);
  const card = builders.get("star-wars/mc75");
  if (!card) throw Error("Missing MC75 Models entry");
  expect(card.name).toBe(mc75Gallery.name);
  expect(card.presets).toEqual(
    mc75Gallery.presets.map((preset) => ({
      ...preset,
      values: { ...preset.values, destructible: false },
    })),
  );
  const stock = card.presets[0]?.values;
  if (!stock) throw Error("Missing MC75 stock preset");
  for (const lod of ["near", "mid", "far"]) {
    const parameters = checkedValues(card, { ...stock, lod });
    const built = await card.build(parameters);
    expect(built.stage?.profile).toBe("orbit");
    expect(measure(built).triangles).toBe(measure(await mc75Gallery.build(parameters)).triangles);
    expect(built.meshes.some((mesh) => mesh.part === "bay-field")).toBe(true);
    const open = await card.build({ ...parameters, field: false });
    expect(open.meshes.some((mesh) => mesh.part === "bay-field")).toBe(false);
    expect(open.meshes.some((mesh) => mesh.part === "bay")).toBe(true);
  }
  expect(() => checkedValues(card, { ...stock, length: 1801 })).toThrow();
}, 90_000); // Includes a cold import of the entire Models catalogue on Windows.
