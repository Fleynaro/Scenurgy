import { expect, it } from "vitest";
import { installGenerationPacks } from "@scenurgy/generation/installation";
import type { MotionProvider } from "@scenurgy/asset-sdk";

it("links timed presentation lazily in dependency order and refuses shadowed providers", async () => {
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
  const root = installGenerationPacks([
    pack,
    { id: "a", requires: ["z"], motions: () => Promise.resolve([link("a:one")]) },
  ]);
  expect(loads).toBe(0);
  expect((await root.motions()).map((p) => p.id)).toEqual(["z:one", "a:one"]);
  expect(loads).toBe(1);
  for (const ids of [["q:one"], ["x:one", "x:one"], ["x:"]])
    await expect(
      installGenerationPacks([
        { id: "x", motions: () => Promise.resolve(ids.map(link)) },
      ]).motions(),
    ).rejects.toThrow(/motion provider/);
});
