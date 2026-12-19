import { expect, it } from "vitest";
import gallery from "@scenurgy/characters-deprecated-pack/gallery";
import type { GalleryValues } from "@scenurgy/asset-sdk";

/** @param values - Admitted shape or pigment variations, on the same skeleton.
 * @returns Material and joint witnesses through the ordinary gallery path. */
async function face(values: GalleryValues) {
  const card = gallery[0];
  if (!card) throw Error("Human card missing");
  const model = await card.build({ lod: "near", ...values });
  /** @param name - Swatch role. @returns A rendered batch, including its full chart. */
  const draw = (name: string) => {
    const mesh = model.meshes.find((m) => m.material === "characters:finish." + name);
    if (!mesh) throw Error("Missing " + name);
    return mesh;
  };
  return { draw, rig: model.rig };
}

it("varies local features and complexion without moving the skeleton or recolouring eyes", async () => {
  const plain = await face({ asymmetry: 0, browArch: 0, lidFold: 0, complexion: 0, skinDetail: 0 });
  const flush = await face({ asymmetry: 0, browArch: 0, lidFold: 0, complexion: 1, skinDetail: 1 });
  const sculpt = await face({
    asymmetry: 1,
    browArch: 1,
    lidFold: 1,
    complexion: 0,
    skinDetail: 0,
  });
  expect(plain.draw("skin").positions).toEqual(flush.draw("skin").positions);
  expect(plain.draw("skin").colors).not.toEqual(flush.draw("skin").colors);
  expect(flush.draw("skin").detail?.strength).toBe(1);
  expect(plain.draw("iris").colors).toEqual(flush.draw("iris").colors);
  expect(plain.draw("skin").positions).not.toEqual(sculpt.draw("skin").positions);
  expect(plain.draw("brows").positions).not.toEqual(sculpt.draw("brows").positions);
  expect(plain.rig?.joints).toEqual(sculpt.rig?.joints);
}, 15000);
