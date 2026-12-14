import { expect, it } from "vitest";
import { installAssetPacks } from "@scenurgy/asset-runtime";
import type { MotionProvider } from "@scenurgy/asset-sdk";

it("links timed presentation lazily in stable pack order and refuses shadowed providers", async () => {
  let loads = 0;
  const link = (id: string): MotionProvider => ({
    id,
    version: "1.0.0",
    name: "fixture",
    presets: [],
    decode() {
      throw Error("No data");
    },
    compile() {
      throw Error("No rig");
    },
  });
  const pack = {
    id: "z",
    motions: () => {
      loads++;
      return Promise.resolve([link("z:one")]);
    },
  };
  const a = { id: "a", motions: () => Promise.resolve([link("a:one")]) };
  const root = installAssetPacks([pack, a]);
  expect(loads).toBe(0);
  expect((await root.motions()).map((p) => p.id)).toEqual(["a:one", "z:one"]);
  expect(loads).toBe(1);
  expect((await installAssetPacks([a, pack]).motions()).map((p) => p.id)).toEqual([
    "a:one",
    "z:one",
  ]);
  expect(() => installAssetPacks([a, a])).toThrow(/duplicate/);
  for (const ids of [["q:one"], ["x:one", "x:one"], ["x:"]])
    await expect(
      installAssetPacks([{ id: "x", motions: () => Promise.resolve(ids.map(link)) }]).motions(),
    ).rejects.toThrow(/motion provider/);
});
