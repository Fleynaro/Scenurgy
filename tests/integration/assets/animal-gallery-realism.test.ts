import { expect, test } from "vitest";
import type { AssetRig } from "@scenurgy/asset-sdk";
import gallery from "@scenurgy/animals-pack/gallery";
import { animalsManifest } from "@scenurgy/animals-pack";
import { horses } from "../../../asset-packs/animals/horses";

function walkingJoint(rig: AssetRig, joint: string) {
  const index = rig.joints.findIndex(({ id }) => id === joint);
  return rig.clips.find(({ id }) => id === "walk")?.tracks.find((track) => track.joint === index);
}

test.each(["dog", "horse"])(
  "%s Library card publishes the moving whole-body walk it can actually display",
  async (species) => {
    const card = gallery.find(({ id }) => id === species);
    const preset = card?.presets[0];
    if (!card || !preset) throw Error("Animal card missing: " + species);
    const visible = await card.build({ ...preset.values, lod: "near" });
    const { rig } = visible;
    if (!rig || rig.stature === undefined)
      throw Error("Animal skin or stature missing: " + species);
    const root = walkingJoint(rig, "root");
    const lift = Array.from(root?.translations ?? []).filter((_, i) => i % 3 === 1);
    expect(lift.length).toBeGreaterThan(2);
    expect(Math.max(...lift) - Math.min(...lift)).toBeGreaterThan(rig.stature * 0.002);
    if (species === "horse") {
      for (const joint of ["pelvis", "chest"]) {
        const track = walkingJoint(rig, joint);
        expect(track, joint).toBeDefined();
        expect(
          Array.from(track?.rotations ?? []).some((q, i) => i % 4 !== 3 && Math.abs(q) > 0.001),
          joint,
        ).toBe(true);
      }
    }
  },
);

test("an existing World horse still uses the original root-bound rig and clips", async () => {
  const old = horses.card(animalsManifest);
  const preset = old.presets[0];
  if (!preset) throw Error("No horse fixture");
  const { rig } = await old.build(preset.values);
  if (!rig) throw Error("No historical horse rig");
  expect(rig.joints).toHaveLength(31);
  expect(rig.joints.some(({ id }) => id === "pelvis" || id === "chest")).toBe(false);
  expect(walkingJoint(rig, "root")?.translations).toBeUndefined();
});
