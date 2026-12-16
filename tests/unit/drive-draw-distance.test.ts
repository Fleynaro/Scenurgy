import { afterEach, expect, it, vi } from "vitest";
import { checkedGraphics, drawDistanceKey, savedDrawDistance, saveDrawDistance, times } from "../../apps/client/games/drive/graphics";

afterEach(() => vi.unstubAllGlobals());
it("keeps the larger default unless the player selects a supported alternative", () => {
  const answers = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => answers.get(key) ?? null,
    setItem: (key: string, value: string) => { answers.set(key, value); },
  });
  expect(savedDrawDistance()).toBe(3);
  saveDrawDistance(5);
  expect(answers.get(drawDistanceKey)).toBe("5");
  expect(savedDrawDistance()).toBe(5);
  answers.set(drawDistanceKey, "4");
  expect(savedDrawDistance()).toBe(3);
});
it("accepts each lighting moment without retaining the draft reference", () => {
  for (const { hour } of times) {
    const input = { lod: 1, materials: "standard", resolution: "auto", horizon: 5, hour } as const;
    expect(checkedGraphics(input)).toMatchObject(input);
    expect(checkedGraphics(input)).not.toBe(input);
    expect(() => checkedGraphics({ ...input, hour: Infinity })).toThrow("Unknown driving graphics");
  }
});
