import { expect, it } from "vitest";
import gallery from "@scenurgy/characters-deprecated-pack/gallery";
import { measure } from "../../apps/client/gallery/catalog";

it("keeps grain on skin, fabric on clothing and a validated near-only chart on combed fibres", async () => {
  const card = gallery[0];
  if (!card) throw Error("Missing human");
  const recipe = {
    hair: "long",
    beard: "full",
    top: "tee",
    hairColor: 0x774433,
    skinColor: 0x774433,
  };
  const model = await card.build({ ...recipe, lod: "near" });
  const find = (id: string) => model.meshes.find((m) => m.material === "characters:finish." + id);
  expect(find("skin")?.detail?.kind).toBe("grain");
  expect(find("shirt")?.detail?.kind).toBe("weave");
  const hair = find("hair");
  if (!hair?.flow) throw Error("No fibre coordinates");
  expect(hair.flow.length).toBe((2 * hair.positions.length) / 3);
  expect(hair.flow.every(Number.isFinite)).toBe(true);
  expect(hair.flow.some((v) => v > 1)).toBe(true);
  // The summary must charge the entire chart even if both colours match.
  const { flow, detail, ...plain } = hair;
  const measureHair = () => measure(model);
  const rig = model.rig ? { rig: model.rig } : {};
  expect(
    measureHair().bytes -
      measure({ ...model, meshes: model.meshes.map((m) => (m === hair ? plain : m)) }).bytes,
  ).toBe(flow.byteLength);
  expect(() => measure({ meshes: [{ ...hair, flow: flow.slice(1) }], ...rig })).toThrow(/chart/);
  expect(() =>
    measure({ meshes: [{ ...plain, detail: { kind: "grain", strength: NaN } }], ...rig }),
  ).toThrow(/detail/);
  expect(detail?.kind).toBe("fibres");
  for (const lod of ["mid", "far"]) {
    const cheaper = await card.build({ ...recipe, lod });
    expect(cheaper.meshes.every((m) => !m.detail && !m.flow)).toBe(true);
  }
});

it("keeps the fabric weave off leather uppers and uses grain on short stubble", async () => {
  const card = gallery[0];
  if (!card) throw Error("Missing human");
  for (const shoes of ["boots", "oxfords", "sneakers"]) {
    const model = await card.build({ lod: "near", shoes, beard: "stubble" });
    const upper = model.meshes.find((mesh) => mesh.material === "characters:finish.footwear");
    expect(upper).toBeDefined();
    expect(upper?.detail?.kind).toBe(shoes === "sneakers" ? "weave" : undefined);
    expect(
      model.meshes.find((mesh) => mesh.material === "characters:finish.stubble")?.detail?.kind,
    ).toBe("grain");
  }
});
