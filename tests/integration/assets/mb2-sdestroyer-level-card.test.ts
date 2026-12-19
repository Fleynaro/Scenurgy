import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import evidence from "../../../docs/asset-gallery-review.json";
import gallery from "@scenurgy/star-wars-pack/gallery";
import { expect, it } from "vitest";
import { checkedValues, discover, measure } from "../../../apps/client/gallery/catalog";
import { mb2StarDestroyerCard } from "@scenurgy/star-wars-pack/levels/mb2-sdestroyer";
import { buildDressedLevel } from "../../../asset-packs/star-wars/levels/mb2-sdestroyer/dressing";

it("registers the source-free MB2 draft in Levels with the actual modular map at each LOD", async () => {
  const { catalog, builders } = await discover({
    "/asset-packs/star-wars/gallery.ts": async () => ({ default: gallery }),
  });
  const key = "star-wars/mb2-sdestroyer-level";
  expect(catalog.warnings).toEqual([]);
  expect(catalog.items.filter((card) => card.key === key)).toHaveLength(1);
  const card = builders.get(key);
  if (!card) throw Error("Missing public MB2 level card");
  expect(card.category).toBe("Levels");
  expect(card.name).toBe(mb2StarDestroyerCard.name);
  expect(card.name).toContain("(draft)");
  expect(card.presets[0]?.values).toEqual({ lod: "mid" });
  expect(card.fields.map((field) => field.key)).toEqual(["lod"]);
  const receipt = evidence.cards.find((entry) => entry.key === key);
  if (!receipt) throw Error("Missing native MB2 preview evidence");
  const frame = await readFile(new URL("../../../" + receipt.image, import.meta.url));
  expect(frame.subarray(0, 3).toString("hex")).toBe("ffd8ff");
  expect(createHash("sha256").update(frame).digest("hex")).toBe(receipt.sha256);
  for (const [lod, detail] of [
    ["near", 0],
    ["mid", 1],
    ["far", 2],
  ] as const) {
    const model = await card.build(checkedValues(card, { lod }));
    const actual = buildDressedLevel(detail);
    expect(measure(model).triangles).toBe(actual.tri);
    expect(model.mechanisms).toEqual(actual.mechanisms);
    expect(model.stage?.profile).toBe("interior");
    expect(model.stage?.camera).toHaveLength(7);
  }
}, 30_000);
