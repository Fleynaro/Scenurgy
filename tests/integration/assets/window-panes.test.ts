import { expect, it } from "vitest";
import buildings from "@scenurgy/buildings-pack/gallery";
import { createResolver } from "@scenurgy/generation-pack/providers";
import { measure } from "../../../apps/client/gallery/catalog";
import { showsWindows, windowChart } from "../../../apps/client/gallery/rendering/window-chart";

it("opts in only unmodelled facade panes in each family, never real or fractured rooms", async () => {
  for (const card of buildings) {
    const v = card.presets[0]?.values;
    if (!v) throw Error("No preset");
    const noFloor = { ...v, lod: "mid", interior: false };
    const shell = await card.build(noFloor);
    measure(shell);
    const glass = shell.meshes.find(showsWindows);
    expect(glass, card.id).toBeDefined();
    if (!glass) continue;
    const chart = windowChart(glass);
    expect(
      chart?.some((v, i) => i % 4 === 3 && v > 0),
      card.id,
    ).toBe(true);
    const inhabited = await card.build({ ...v, lod: "near", interior: true });
    expect(inhabited.meshes.some(showsWindows), card.id).toBe(false);
    const destructible = await card.build({ ...noFloor, destructible: true });
    expect(destructible.meshes.some(showsWindows), card.id).toBe(false);
    if ("glassOpacity" in v) {
      const transparent = await card.build({ ...noFloor, glassOpacity: 0.26 });
      expect(transparent.meshes.some(showsWindows)).toBe(false);
      const pane = transparent.meshes.find((m) => m.stock === "glass");
      expect(pane?.opacity).toBeCloseTo(0.26);
      expect(pane?.positions).toEqual(glass.positions);
      expect(pane?.indices).toEqual(glass.indices);
    }
  }
}, 20000);

it("preserves deterministic exterior chart identity in Vector provider results", async () => {
  const request = { id: "front", classId: "commercial", lod: 1, seed: 721 } as const;
  const view = async () => {
    const model = await createResolver()(request);
    const glass = model.asset?.meshes.find(showsWindows);
    if (!glass) throw Error("Apertures missing");
    return windowChart(glass);
  };
  expect(await view()).toEqual(await view());
});
