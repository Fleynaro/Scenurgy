import { describe, expect, it } from "vitest";
import { previewClips } from "@scenurgy/animations-pack/clips";
import { Draft } from "@scenurgy/asset-sdk/skinned-mesh";
import { araDraft } from "@scenurgy/characters-pack/native";
import { defaults, resolveSpecies } from "@scenurgy/characters-pack/parameters";
import { bind, limb, sides, torso } from "../../asset-packs/star-wars/characters/ahsoka-tano/rig";

describe("Togruta bind space", () => {
  it("matches the active Scenurgy humanoid order and uses its stock motions", () => {
    const rig = bind(new Draft(), 1.71);
    const reference = araDraft(resolveSpecies(defaults)).joints;
    expect(rig.joints.map((j) => [j.id, j.parent])).toEqual(reference.map((j) => [j.id, j.parent]));
    expect(rig.joints).toHaveLength(61);
    expect(rig.clips).toEqual(previewClips(rig.joints));
    expect(rig.clips.map((c) => c.id)).toEqual(expect.arrayContaining(["walk", "run", "nod"]));
  });
  it("scales all joints together and refuses non-physical stature", () => {
    const short = bind(new Draft(), 1.5),
      tall = bind(new Draft(), 1.95);
    for (const [i, j] of short.joints.entries())
      for (const [a, v] of j.at.entries()) expect(tall.joints[i]?.at[a]).toBeCloseTo(v * 1.3, 9);
    for (const height of [0, NaN, Infinity, 1.499, 1.96])
      expect(() => bind(new Draft(), height)).toThrow(RangeError);
  });
  it("uses a smooth partition across every hinge, including roll leaves", () => {
    const names = new Set(bind(new Draft(), 1.71).joints.map((j) => j.id));
    for (const s of sides)
      for (const weights of [
        torso,
        (y: number) => limb(s, y, true),
        (y: number) => limb(s, y, false),
      ]) {
        let previous = new Map<string, number>(),
          maxJump = 0;
        for (let y = 0; y <= 1710; y++) {
          const skin = weights(y);
          const now = typeof skin === "string" ? new Map([[skin, 1]]) : new Map(skin);
          let sum = 0;
          for (const [bone, w] of now) {
            if (!names.has(bone) || !Number.isFinite(w) || w <= 0 || w > 1)
              throw Error("Invalid influence " + bone);
            sum += w;
          }
          if (Math.abs(sum - 1) > 1e-6 || now.size > 4) throw Error("Invalid weight sum");
          if (y)
            for (const [bone, w] of previous)
              maxJump = Math.max(maxJump, Math.abs(w - (now.get(bone) ?? 0)));
          previous = now;
        }
        expect(maxJump).toBeLessThan(0.04);
      }
  });
});
