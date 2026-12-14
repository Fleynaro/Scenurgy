import { expect, it } from "vitest";
import { checkedGraphics } from "../../apps/client/games/drive/graphics";
import { RenderScale } from "../../apps/client/games/drive/render-scale";

it("rejects unsupported tiers and keeps fixed resolution independent of the frame history", () => {
  const request = { lod: 1, materials: "hd", resolution: "100" } as const;
  for (const bad of [{ lod: -1 }, { resolution: "101" }, { materials: "low" }]) {
    expect(() => checkedGraphics(Object.assign({}, request, bad))).toThrow();
  }
  const scale = new RenderScale();
  scale.observe(10, true);
  scale.select(checkedGraphics(request).resolution);
  for (let i = 0; i < 12; i++) expect(scale.observe(10, true)).toBe(false);
  expect(scale.value).toBe(1);
  scale.select("70");
  for (let i = 0; i < 12; i++) expect(scale.observe(65, false)).toBe(false);
  expect(scale.value).toBe(0.7);
  scale.select("auto");
  expect(scale.value).toBe(1);
  expect(scale.observe(10, true)).toBe(false);
  expect(scale.observe(10, true)).toBe(true);
  expect(scale.value).toBe(0.84);
});
