import { describe, expect, it } from "vitest";
import {
  canonicalWearableSlots,
  planWearableComposition,
  type CharacterAppearanceTarget,
  type EquippedWearable,
  type WearableDefinition,
} from "@scenurgy/asset-sdk";

const target: CharacterAppearanceTarget = {
  instanceId: "actor-1",
  stature: 1.8,
  rig: {
    family: "humanoid",
    version: 1,
    capabilities: ["skinning", "socket-attachments"],
    bones: { head: "head", spine: "spine" },
    sockets: {},
  },
  morphs: [{ id: "body:fat", value: 0.4, min: 0, max: 1 }],
  morphology: { species: "human", tags: ["biped"], appendages: [], excludedRegions: [] },
  bodyRegions: [
    { id: "torso", visible: true },
    { id: "head", visible: true },
  ],
};

const wearable = (overrides: Partial<WearableDefinition> = {}): WearableDefinition => ({
  id: "wardrobe:shirt",
  provider: "wardrobe:clothing",
  providerVersion: "1.0.0",
  category: "clothing",
  slots: ["body:torso"],
  layer: "base",
  priority: 10,
  exclusiveGroups: [],
  tags: ["shirt"],
  coverage: ["torso"],
  replacesRegions: [],
  fit: {
    strategy: "skinned",
    supportedRigFamilies: ["humanoid"],
    supportedSpecies: ["human", "biped"],
    requiredCapabilities: ["skinning"],
    excludedMorphologies: [],
    ease: 0.1,
    compression: 0,
    oversize: 0,
    morphResponses: {},
    clearance: {},
  },
  parameterSchema: "wardrobe:shirt-parameters",
  ...overrides,
});

const item = (instanceId: string, id = "wardrobe:shirt"): EquippedWearable => ({
  instanceId,
  item: id,
  provider: "wardrobe:clothing",
  parameters: {},
  enabled: true,
});

describe("wearable composition admission", () => {
  it("ships extensible canonical slots with separate layer policies", () => {
    expect(
      canonicalWearableSlots.find((slot) => slot.id === "body:torso")?.allowedLayers,
    ).toContain("armor");
    expect(canonicalWearableSlots.some((slot) => slot.id === "body:back")).toBe(true);
  });

  it("accepts compatible items and reports covered body regions", () => {
    const result = planWearableComposition(target, new Map([["wardrobe:shirt", wearable()]]), [
      item("shirt-1"),
    ]);
    expect(result.accepted.map((value) => value.instanceId)).toEqual(["shirt-1"]);
    expect(result.rejected).toHaveLength(0);
    expect(result.hiddenBodyRegions).toEqual(["torso"]);
  });

  it("rejects unsupported rigs before geometry generation", () => {
    const definition = wearable({
      fit: { ...wearable().fit, supportedRigFamilies: ["quadruped"] },
    });
    const result = planWearableComposition(target, new Map([[definition.id, definition]]), [
      item("shirt-1"),
    ]);
    expect(result.rejected).toHaveLength(1);
    expect(result.diagnostics[0]?.code).toBe("unsupported-rig");
  });

  it("resolves exclusive slot conflicts deterministically by priority then instance ID", () => {
    const high = wearable({ id: "armor:chest", category: "armor", layer: "armor", priority: 100 });
    const low = wearable({ id: "wardrobe:shirt", priority: 1 });
    const result = planWearableComposition(
      target,
      new Map([
        [high.id, high],
        [low.id, low],
      ]),
      [item("shirt", low.id), item("chest", high.id)],
      // Canonical torso is ordered, not exclusive. Supply the policy this
      // fixture claims to exercise rather than denying legitimate layering.
      canonicalWearableSlots.map((slot) =>
        slot.id === "body:torso" ? { ...slot, capacity: 1, stacking: "exclusive" as const } : slot,
      ),
    );
    expect(result.accepted.map((value) => value.instanceId)).toEqual(["chest"]);
    expect(result.rejected.map((value) => value.instanceId)).toEqual(["shirt"]);
    expect(result.diagnostics[0]?.code).toBe("slot-capacity");
  });

  it("allows a base and armor together in the ordinary ordered torso slot", () => {
    const high = wearable({ id: "armor:chest", category: "armor", layer: "armor", priority: 100 });
    const low = wearable({ id: "wardrobe:shirt", priority: 1 });
    const result = planWearableComposition(
      target,
      new Map([
        [high.id, high],
        [low.id, low],
      ]),
      [item("shirt", low.id), item("chest", high.id)],
    );
    expect(result.accepted.map((value) => value.instanceId)).toEqual(["chest", "shirt"]);
    expect(result.rejected).toEqual([]);
    expect(result.diagnostics).toEqual([]);
  });

  it("supports pack-defined slots and aliases without a closed enum", () => {
    const custom = wearable({ slots: ["sw:helmet-mount"], category: "armor", layer: "armor" });
    const slots = [
      ...canonicalWearableSlots,
      {
        id: "sw:helmet-mount",
        label: "Helmet mount",
        capacity: 1,
        allowedLayers: ["armor"] as const,
        stacking: "exclusive" as const,
        aliases: ["sw:helmet"],
        tags: ["star-wars", "head"],
      },
    ];
    const result = planWearableComposition(
      target,
      new Map([[custom.id, custom]]),
      [item("helmet", custom.id)],
      slots,
    );
    expect(result.accepted).toHaveLength(1);
  });

  it("reports unknown slots rather than silently attaching an item at the origin", () => {
    const custom = wearable({ slots: ["unknown:socket"] });
    const result = planWearableComposition(target, new Map([[custom.id, custom]]), [
      item("bad", custom.id),
    ]);
    expect(result.rejected).toHaveLength(1);
    expect(result.diagnostics[0]?.code).toBe("unknown-slot");
  });
});
