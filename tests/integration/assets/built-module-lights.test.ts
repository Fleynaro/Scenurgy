import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import levels from "@scenurgy/levels-pack/gallery";
import publicSpace from "@scenurgy/public-space-pack/gallery";
import streetscape from "@scenurgy/streetscape-pack/gallery";
import transit from "@scenurgy/transit-fixtures-pack/gallery";
import { expect, it } from "vitest";
import { bindMechanisms } from "../../../apps/client/gallery/interactions/partition";
import { createInteractionPlayer } from "../../../apps/client/gallery/interactions/player";

it.each(["gate", "adapter", "corridor", "stairs", "chamber", "layout"])(
  "dims only the %s bank that owns the sampled source",
  async (id) => {
    const b = levels.find((c) => c.id === id);
    if (!b) throw Error("Missing level");
    const values = { ...b.presets[0]?.values, cut: 1, lod: 0, destructible: true };
    const raw = await b.build(values),
      model = bindMechanisms(raw);
    const banks = model.emissionControls ?? [];
    const lights = model.stage?.lights ?? [];
    expect(lights.length).toBeGreaterThan(0);
    expect(lights.length).toBeLessThanOrEqual(2);
    expect(banks.flatMap((b) => b.practicals ?? []).sort()).toEqual(lights.map((l) => l.id).sort());
    const bank = banks.find((c) => c.practicals?.length);
    const guide = banks.find((c) => c.path?.[1] === "guides");
    if (!bank || !guide) throw Error("Expected a diffuser and independent guides");
    for (const id of bank.practicals ?? []) expect(bank.parts).toContain(id);
    const powers = new Map<string, number>();
    const player = createInteractionPlayer(
      model.mechanisms,
      [],
      () => {},
      undefined,
      model.lightControls,
      undefined,
      model,
      (c, value) => {
        for (const id of c.practicals ?? []) powers.set(id, value);
      },
    );
    player.target(bank, 0.28);
    player.advance(1);
    for (const id of bank.practicals ?? []) expect(powers.get(id)).toBeCloseTo(0.28);
    expect(player.read(guide).current).toBe(1);
    if (id === "layout") {
      expect(
        banks.some((c) => c.path?.[0] !== bank.path?.[0] && player.read(c).current === 1),
      ).toBe(true);
      expect(model.mechanisms?.controls.length).toBe(2);
    }
    const cut = bindMechanisms(await b.build({ ...values, cut: 0.4, destructible: false }));
    expect(cut.emissionControls?.flatMap((c) => c.practicals ?? []) ?? []).toHaveLength(0);
    expect(cut.stage?.lights ?? []).toHaveLength(0);
  },
  25000,
);

it("preserves the ten wired public fixtures with independent continuous power levels", async () => {
  const cards: readonly GalleryBuilder[] = [...publicSpace, ...streetscape, ...transit];
  const ids = new Set<string>();
  for (const b of cards) {
    for (const p of b.presets) {
      const model = bindMechanisms(await b.build(p.values));
      const lamp = model.lightControls?.[0];
      if (!lamp) continue;
      ids.add(b.id);
      expect(model.lightControls.every((c) => c.continuous)).toBe(true);
      const player = createInteractionPlayer(
        model.mechanisms,
        [],
        () => {},
        undefined,
        model.lightControls,
      );
      player.target(lamp, 0.42);
      player.advance(2);
      expect(player.read(lamp).current).toBeCloseTo(0.42);
      break;
    }
  }
  expect([...ids].sort()).toEqual([
    "bollard",
    "fare-gate",
    "fountain",
    "memorial",
    "platform-screen",
    "shelter",
    "stair-hood",
    "street-clock",
    "street-light",
    "ticket-machine",
  ]);
}, 25000);
