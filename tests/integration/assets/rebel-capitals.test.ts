import { expect, it } from "vitest";
import { buildFlight, flightCard } from "@scenurgy/star-wars-pack/spacecraft/flight";
import { admitSpaceRequest } from "../../../apps/client/games/space-launch";
import { defaultRules, roster } from "../../../apps/client/games/space/battle-roster";
import { buildFleet } from "../../../apps/client/games/space/fleet";
import { deployment } from "../../../apps/client/games/space/battle-fleet";

const pilot = { model: "star-wars/x-wing" };
const settings = { ...defaultRules, era: "empire", side: "rebels" } as const;
const drawings = [
  { id: "mc80", outlets: 9, length: 1200 },
  { id: "mc75", outlets: 4, length: 1200 },
  { id: "ef76-nebulon-b", outlets: 7, length: 300 },
] as const;

it("selects distinct Alliance capital hulls without changing pilots, guests or era", () => {
  const ids = drawings.map((d) => d.id);
  const solo = new Set<string>();
  for (let seed = 0; seed < 64; seed++) {
    const cast = roster(settings, seed, pilot);
    expect(cast).toEqual(roster(settings, seed, pilot));
    const capitals = cast
      .filter((p) => p.side === "rebels" && p.role === "capital")
      .map((p) => p.id);
    expect(new Set(capitals).size).toBe(2);
    for (const id of capitals) expect(ids).toContain(id);
    const single = roster({ ...settings, capitals: 1 }, seed, pilot);
    const first = single.filter((p) => p.side === "rebels" && p.role === "capital");
    expect(first.map((p) => p.id)).toEqual(capitals.slice(0, 1));
    for (const p of first) solo.add(p.id);
    expect(cast[0]?.id).toBe("x-wing");
    expect(cast.filter((p) => p.side === "rebels" && p.role === "other").map((p) => p.id)).toEqual([
      "millennium-falcon",
    ]);
    expect(cast.some((p) => p.id === "cr90")).toBe(false);
    const republic = roster(defaultRules, seed, { model: "star-wars/arc-170" });
    expect(republic.every((p) => p.era === "republic" && p.side !== "rebels")).toBe(true);
  }
  expect(solo).toEqual(new Set(ids));
});

it.each(drawings)(
  "$id: preserves the exterior, size and real optical bank at all tiers",
  async ({ id, length, outlets }) => {
    const card = await flightCard(id);
    if (!card) throw Error("No flight card for " + id);
    let previous = Infinity;
    for (const lod of ["near", "mid", "far"] as const) {
      const {
        model,
        profile,
        half,
        center,
        exhausts,
        engines,
        pilot: seat,
      } = await buildFlight(id, { lod, damage: true });
      expect(profile.lore).toMatchObject({ era: "empire", side: "rebels", role: "capital" });
      expect(card.description.startsWith(profile.lore?.description ?? "missing")).toBe(true);
      expect(seat).toBeUndefined();
      expect(half[2] * 2).toBeGreaterThan(length * 0.95);
      expect(half[2] * 2).toBeLessThan(length * 1.05);
      expect(engines).toHaveLength(1);
      expect(engines[0]?.path).toEqual(["engines"]);
      expect(exhausts).toHaveLength(outlets);
      for (const e of exhausts) {
        expect(e.position[2]).toBeLessThan(center[2] - half[2] * 0.65);
        expect(e.direction[2]).toBeLessThan(-0.5);
      }
      const faces = model.meshes.reduce((sum, m) => sum + m.indices.length / 3, 0);
      expect(faces).toBeGreaterThan(0);
      expect(faces).toBeLessThan(previous);
      previous = faces;
      expect(model.fracture?.components.some((p) => p.structure === "root")).toBe(true);
      if (id !== "ef76-nebulon-b") {
        const bay = model.fracture?.section?.clearances?.[0];
        if (!bay) throw Error("Missing open deck on " + id);
        const side = id === "mc80" ? 1 : -1;
        expect(Math.sign(bay.min[0])).toBe(side);
        expect(Math.sign(bay.max[0])).toBe(side);
        for (const k of [0, 1, 2] as const) expect(bay.max[k]).toBeGreaterThan(bay.min[k]);
      }
    }
  },
  30000,
);

it.each([
  { seed: 859, ships: ["mc80", "mc75"] },
  { seed: 860, ships: ["mc75", "ef76-nebulon-b"] },
])(
  "loads the actual shielded Alliance cast for seed $seed",
  async ({ seed, ships }) => {
    const request = admitSpaceRequest({
      pilot,
      seed,
      battle: settings,
      contacts: [],
      quality: "standard",
      materials: "hd",
      planet: "scarif",
    });
    const fleet = await buildFleet(request);
    if (!fleet.battle) throw Error("Missing fleet");
    expect(fleet.ships).toHaveLength(19);
    expect(fleet.battle.parts.filter((p) => p.capital)).toHaveLength(4);
    const opening = deployment(fleet.ships, seed, fleet.battle);
    const alliance: string[] = [];
    for (const [index, part] of fleet.battle.parts.entries()) {
      if (!part.capital || !part.ally) continue;
      const hull = fleet.ships[index];
      if (!hull) throw Error("Missing capital");
      const drawing = drawings.find((d) => d.id === hull.profile.id);
      if (!drawing) throw Error("Unexpected Rebel hull");
      alliance.push(drawing.id);
      expect(hull.profile.lore?.duty).toBe(part.duty);
      expect(hull.exhausts).toHaveLength(drawing.outlets);
      expect(hull.contactShell).toBeDefined();
      expect(opening[index]?.contactShell).toBeDefined();
      expect(hull.meshes.length).toBeGreaterThan(1);
    }
    expect(alliance).toEqual(ships);
  },
  60000,
);
