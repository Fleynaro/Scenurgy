import { describe, expect, it } from "vitest";
import starWarsCards from "../../asset-packs/star-wars/gallery";
import { CloneTrooperPhaseOneBuilder } from "../../asset-packs/star-wars/characters/clone-trooper-phase-i/builder";
import { standard } from "../../asset-packs/star-wars/characters/clone-trooper-phase-i/recipe";
import {
  fittedRig,
  jointName,
} from "../../asset-packs/star-wars/characters/clone-trooper-phase-i/native/retarget";

describe("published Phase I Draa", () => {
  it("uses the registered Star Wars Characters card with the exact native stock in a plain checkout", async () => {
    const card = starWarsCards.find((c) => c.id === "clone-trooper-phase-i-draa");
    expect(card).toMatchObject({ category: "Characters", rigged: true });
    const fromCard = await card?.buildInspection?.({ ...standard }, "eco", {
      geometryQuality: "standard",
    });
    if (!fromCard) throw new Error("Missing registered Draa inspection builder");
    const direct = new CloneTrooperPhaseOneBuilder().build(standard, "standard", "eco");
    expect(fromCard.facts).toMatchObject({
      Triangles: 9034,
      "Native subassemblies": 68,
      "Native triangle ranges": 99,
      "Rig joints": 61,
    });
    expect(fromCard.meshes.map((m) => m.indices)).toEqual(
      direct.model.meshes.map((m) => m.indices),
    );
    expect(fromCard.meshes.map((m) => m.positions)).toEqual(
      direct.model.meshes.map((m) => m.positions),
    );
    expect(fromCard.meshes.map((m) => m.surfaces)).toEqual(
      direct.model.meshes.map((m) => m.surfaces),
    );
  });

  it("uses the shared palette and scales the actual original pivots, including the digit chain", () => {
    const a = fittedRig(1).joints;
    const b = fittedRig(1.12).joints;
    expect(a).toHaveLength(61);
    expect(a.map((j) => j.id)).toEqual(b.map((j) => j.id));
    for (const [i, joint] of b.entries()) {
      expect(joint.parent).toBeLessThan(i);
      expect(joint.at).toEqual(a[i]?.at.map((n) => n * 1.12));
    }
    expect(a[a.find((j) => j.id === "leftMiddle2")?.parent ?? -1]?.id).toBe("leftMiddle1");
    expect(() => jointName("unmapped")).toThrow(/Unknown input bone/);
  });

  it("keeps all distance levels distinct without replacing the shape or the skeleton", () => {
    const builder = new CloneTrooperPhaseOneBuilder();
    const [near, mid, far] = (["near", "mid", "far"] as const).map(
      (lod) => builder.build({ ...standard, lod }, "standard", "eco").model,
    );
    if (!near || !mid || !far) throw new Error("Missing Draa distance levels");
    const counts = [near, mid, far].map((m) =>
      m.meshes.reduce((n, d) => n + d.indices.length / 3, 0),
    );
    expect(counts[0]).toBe(9034);
    expect(counts[1]!).toBeLessThan(counts[0]!);
    expect(counts[2]!).toBeLessThan(counts[1]!);
    expect(counts[2]!).toBeGreaterThan(1000);
    expect(mid.rig?.joints).toEqual(near.rig?.joints);
    expect(far.rig?.joints).toEqual(near.rig?.joints);
    console.log("Draa indexed triangles Near/Mid/Far", counts);
  });
});
