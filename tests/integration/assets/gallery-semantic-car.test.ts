import { expect, it } from "vitest";
import vehicles from "@scenurgy/vehicles-pack/gallery";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
import { indexGalleryParts } from "../../../apps/client/gallery/semantic-parts";

it.each(["near", "mid", "far"])(
  "the installed %s car keeps tyre, side glass, mirror and door identities after its motion split",
  async (lod) => {
    const car = vehicles.find(({ id }) => id === "modern-car");
    const preset = car?.presets[0];
    if (!car || !preset) throw Error("Missing installed automobile");
    const model = bindMechanisms(await car.build({ ...preset.values, lod }));
    const parts = indexGalleryParts(model.meshes);
    for (const [id, label] of [
      ["frontRight.tyre", /tyre/i],
      ["cabin.right.front", /side window/i],
      ["cabin.right.mirror", /wing mirror/i],
      ["rightFrontDoor", /door/i],
    ] as const) {
      const part = parts.byId.get(id);
      if (!part) throw Error("Missing " + id);
      expect(part.label).toMatch(label);
      expect(part.triangles).toBeGreaterThan(0);
      for (const { draw, ranges } of part.draws)
        for (const range of ranges) expect(parts.at(draw, range.firstIndex / 3)?.part).toBe(id);
    }

    // The four tyres are not four GPU materials. The near right one must
    // lease only its own intervals even though its paint batch covers others.
    const tyre = parts.byId.get("frontRight.tyre");
    const common = tyre?.draws.find(({ draw }) =>
      model.meshes[draw]?.surfaces?.some(({ part }) => part === "rearRight.tyre"),
    );
    if (!common) throw Error("Expected a combined tyre batch");
    const batched = model.meshes[common.draw];
    if (!batched) throw Error("Missing tyre batch");
    expect(common.ranges.reduce((n, range) => n + range.indexCount, 0)).toBeLessThan(
      batched.indices.length,
    );
    expect(common.ranges.length).toBeLessThanOrEqual(2);
    const rear = batched.surfaces?.find(({ part }) => part === "rearRight.tyre");
    expect(parts.at(common.draw, Number(rear?.firstIndex) / 3)?.part).toBe("rearRight.tyre");
    const right = model.mechanisms?.controls.find(({ id }) => id === "rightFrontDoor");
    expect(right?.outputs.map(({ part }) => part)).toEqual(
      expect.arrayContaining(["rightFrontDoor", "cabin.right.front", "cabin.right.mirror"]),
    );
    expect(right?.outputs.some(({ part }) => part === "frontRight.tyre")).toBe(false);
  },
);
