import { describe, expect, it } from "vitest";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { Mesh } from "@babylonjs/core/Meshes/mesh";
import { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
import { admitSpaceRequest } from "../../apps/client/games/space-launch";
import {
  defaultRules,
  eras,
  fleetLabels,
  pilotRoster,
  roster,
} from "../../apps/client/games/space/battle-roster";
import { shieldLayer } from "../../apps/client/games/space/shield";
import { battlePlanets } from "@scenurgy/star-wars-pack/spacecraft/battle-catalog";
import { supportsFlight } from "@scenurgy/star-wars-pack/spacecraft/flight-catalog";

const basic = {
  pilot: { model: "star-wars/arc-170" },
  contacts: [],
  seed: 144,
  materials: "hd",
  quality: "standard",
  planet: "coruscant",
  battle: defaultRules,
};
describe("fleet admission", () => {
  it("keeps only a unique visitor's individual designation", () => {
    const title = "CR90 corvette · Tantive IV";
    expect(fleetLabels([title])).toEqual([title]);
    expect(fleetLabels([title, "Millennium Falcon", title])).toEqual([
      "01 · CR90 corvette",
      "Millennium Falcon",
      "02 · CR90 corvette",
    ]);
  });
  it("constructs an installed deterministic cast for each side and era", () => {
    for (const era of ["republic", "empire"] as const)
      for (const side of eras[era]) {
        const player = pilotRoster.find((p) => p.side === side);
        if (!player) throw Error("Missing pilot.");
        const battle = { ...defaultRules, era, side, fighters: 10, capitals: 2 };
        const pilot = { model: "star-wars/" + player.id };
        const admitted = admitSpaceRequest({ ...basic, pilot, battle });
        const cast = roster(battle, basic.seed, pilot);
        expect(admitted.contacts).toHaveLength(26);
        expect(admitted.contacts.every((c) => supportsFlight(c.model))).toBe(true);
        expect(cast).toEqual(roster(battle, basic.seed, pilot));
        expect(cast.every((x) => x.era === era)).toBe(true);
        for (const faction of eras[era]) {
          const remote = cast.slice(1).filter((p) => p.side === faction);
          expect(remote.filter((p) => p.role === "fighter")).toHaveLength(10);
          expect(remote.filter((p) => p.role === "capital")).toHaveLength(2);
          expect(remote.filter((p) => p.role === "other")).toHaveLength(1);
        }
      }
  });
  it("launches eight fighters and two capital hulls per side with or without a pilot", () => {
    expect(defaultRules.fighters).toBe(8);
    expect(defaultRules.capitals).toBe(2);
    for (const era of ["republic", "empire"] as const) {
      const sides = eras[era];
      const pilot = { model: "star-wars/" + (era === "republic" ? "arc-170" : "x-wing") };
      const rules = { ...defaultRules, era, side: sides[0] };
      const cast = roster(rules, basic.seed, pilot);
      const observed = roster({ ...rules, observe: true }, basic.seed);
      expect(cast).toHaveLength(23);
      expect(observed).toHaveLength(22);
      expect(cast.slice(1)).toEqual(observed);
      for (const side of sides) {
        const wing = observed.filter((p) => p.side === side && p.role === "fighter");
        expect(wing).toHaveLength(8);
        expect(observed.filter((p) => p.side === side && p.role === "capital")).toHaveLength(2);
        const count = { republic: 5, separatists: 2, empire: 3, rebels: 3 }[side];
        expect(new Set(wing.slice(0, count).map((p) => p.id)).size).toBe(count);
        expect(new Set(wing.map((p) => p.id)).size).toBe(count);
      }
    }
  });
  it("keeps the previous compact wing and seven-fighter intermediate budget", () => {
    const republic = (fighters: number) =>
      roster({ ...defaultRules, fighters, observe: true }, 321)
        .filter((p) => p.side === "republic" && p.role === "fighter").map((p) => p.id);
    const compact = republic(6), middle = republic(7), standard = republic(8);
    expect(compact).toHaveLength(6);
    expect(compact.slice(3)).toEqual(compact.slice(0, 3));
    expect(standard.slice(0, 3)).toEqual(compact.slice(0, 3));
    expect(new Set(middle).size).toBe(4);
    expect(new Set(republic(2)).size).toBe(2);
  });
  it("respects seed variation and keeps candidate-only entries out of the game", () => {
    const out = Array.from({ length: 12 }, (_, seed) =>
      JSON.stringify(admitSpaceRequest({ ...basic, seed }).contacts),
    );
    expect(new Set(out).size).toBeGreaterThan(2);
    for (const p of battlePlanets)
      expect(admitSpaceRequest({ ...basic, planet: p.id }).planet).toBe(p.id);
    for (const change of [
      { fighters: 11 },
      { fighters: 1 },
      { capitals: 0 },
      { capitals: 3 },
      { support: 1 },
      { side: "empire" },
      { scale: NaN },
      { difficulty: "impossible" },
      { spawn: true },
    ])
      expect(() =>
        admitSpaceRequest({ ...basic, battle: { ...defaultRules, ...change } }),
      ).toThrow();
    for (const input of [
      { pilot: { model: "star-wars/x-wing" } },
      { planet: "unknown" },
      { resolution: "72" },
      { contacts: [basic.pilot] },
    ])
      expect(() => admitSpaceRequest({ ...basic, ...input })).toThrow();
  });
});
it("flashes the actual nearby pages, not a sphere; reuses position buffers and clears", () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    const draws = [0, 20].map((x) => {
      const mesh = new Mesh("hull", scene);
      const data = new VertexData();
      data.positions = [x, 0, 0, x + 1, 0, 0, x, 1, 0];
      data.indices = [0, 1, 2];
      data.applyToMesh(mesh);
      return mesh;
    });
    const layer = shieldLayer(scene, draws, 4);
    const field = scene.meshes.filter((m) => m.name === "fleet.field.surface");
    expect(field).toHaveLength(2);
    expect(field[0]?.getVerticesData("position")).toBe(draws[0]?.getVerticesData("position"));
    layer.pulse({ x: 0, y: 0, z: 0 });
    expect(field.map((f) => f.isEnabled())).toEqual([true, false]);
    layer.frame(0, false);
    expect(field[0]?.isEnabled()).toBe(true);
    layer.pulse({ x: 20, y: 0, z: 0 });
    expect(field.map((f) => f.isEnabled())).toEqual([false, true]);
    layer.frame(1, false);
    expect(field.every((f) => !f.isEnabled())).toBe(true);
    layer.pulse({ x: 0, y: 0, z: 0 });
    layer.frame(0, true);
    expect(field.every((f) => !f.isEnabled())).toBe(true);
    layer.dispose();
    expect(scene.meshes).toHaveLength(2);
    expect(draws[0]?.getTotalVertices()).toBe(3);
  } finally {
    scene.dispose();
    engine.dispose();
  }
});
