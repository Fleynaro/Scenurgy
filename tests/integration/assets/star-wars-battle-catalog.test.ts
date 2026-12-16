import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { describe, expect, it } from "vitest";
import {
  battlePlanets,
  battleShips,
  candidateShips,
  flightLore,
  type BattleEra,
  type BattleSide,
} from "@scenurgy/star-wars-pack/spacecraft/battle-catalog";
import {
  flightDrawing,
  flightProfiles,
  supportsFlight,
} from "@scenurgy/star-wars-pack/spacecraft/flight-catalog";
import { contextHost } from "../../../apps/client/gallery/rendering/context";

describe("SpaceSim scenario assets", () => {
  it("attaches one factual dossier per registered hull without granting proposals a loader", () => {
    const ids = flightProfiles.map((p) => p.id);
    expect(flightLore.map((p) => p.id).sort()).toEqual(ids.sort());
    expect(structuredClone(flightLore)).toEqual(flightLore);
    for (const lore of flightLore) {
      expect(lore.description.length).toBeGreaterThan(65);
      expect(lore.duty).toBeTruthy();
      expect(flightDrawing(lore.id)?.profile).toMatchObject({ name: lore.name, lore });
      expect(flightProfiles.find((p) => p.id === lore.id)?.lore).toBe(lore);
      expect(supportsFlight("star-wars/" + lore.id)).toBe(true);
      if (lore.id !== "arclight-cruiser") expect(lore.source).toMatch(/^https:\/\//u);
    }
    expect(new Set(candidateShips.map((s) => s.reference)).size).toBe(candidateShips.length);
    for (const next of candidateShips) {
      expect(next).not.toHaveProperty("id");
      expect(next.source).toMatch(/^https:\/\//u);
      expect(next.description.length).toBeGreaterThan(65);
      expect(supportsFlight("star-wars/" + next.reference)).toBe(false);
      expect(flightDrawing(next.reference)).toBeUndefined();
    }
  });

  it("keeps service era, faction, scenario scale and actual duty independent", () => {
    const eras: Record<BattleSide, BattleEra> = {
      republic: "republic",
      separatists: "republic",
      empire: "empire",
      rebels: "empire",
    };
    for (const ship of [...battleShips, ...candidateShips]) {
      expect(ship.era).toBe(eras[ship.side]);
    }
    for (const side of Object.keys(eras)) {
      const entries = battleShips.filter((s) => s.side === side);
      expect(entries.some((s) => s.role === "capital")).toBe(true);
      expect(entries.some((s) => s.role === "fighter")).toBe(true);
      expect(entries.some((s) => s.role === "other")).toBe(true);
    }
    const assigned = new Map(battleShips.map((s) => [s.id, s]));
    expect(assigned.size).toBe(battleShips.length);
    expect(assigned.get("venator")).toMatchObject({ side: "republic", duty: "carrier" });
    expect(assigned.get("alpha3-vwing")?.side).toBe("republic");
    expect(assigned.get("y-wing")).toMatchObject({ side: "rebels", duty: "bomber" });
    expect(battleShips.filter((s) => s.side === "rebels" && s.role === "capital").map((s) => [s.id, s.duty])).toEqual([
      ["mc80", "carrier"],
      ["mc75", "flagship"],
      ["ef76-nebulon-b", "frigate"],
    ]);
    expect(assigned.has("cr90")).toBe(false);
    expect(flightDrawing("cr90")?.profile.lore).toMatchObject({ side: "rebels", duty: "escort" });
    for (const id of ["slave-i", "naboo-n1-starfighter", "naboo-royal-starship", "arclight-cruiser"]) {
      expect(assigned.has(id)).toBe(false);
    }
  });

  it("keeps the five deterministic orbit assets distinct without imported sky images", () => {
    expect(battlePlanets.map((p) => p.id).sort()).toEqual([
      "coruscant", "geonosis", "hoth", "mustafar", "scarif",
    ]);
    expect(structuredClone(battlePlanets)).toEqual(battlePlanets);
    expect(new Set(battlePlanets.map((p) => p.surface.low)).size).toBe(5);
    for (const { surface, source } of battlePlanets) {
      expect(source).toMatch(/^https:\/\/www\.starwars\.com\/databank\//u);
      expect(surface.scale).toBeGreaterThan(0);
      for (const [key, value] of Object.entries(surface)) {
        expect(Number.isFinite(value)).toBe(true);
        if (["low", "high", "cloud", "atmosphere", "glow"].includes(key)) {
          expect(Number.isInteger(value)).toBe(true);
          expect(value).toBeLessThanOrEqual(0xffffff);
        } else if (key !== "scale") expect(value).toBeLessThanOrEqual(1);
        expect(value).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("releases changed horizons, reuses identical looks and respects bare-star contexts", () => {
    const engine = new NullEngine();
    try {
      const scene = new Scene(engine);
      const key = new DirectionalLight("Live key", Vector3.Down(), scene);
      const host = contextHost(scene, key);
      const orbit = { profile: "orbit" } as const;
      const showSky = host.apply.bind(host);
      let previous = scene.meshes.at(0);
      for (const { surface } of battlePlanets) {
        showSky(orbit, false, surface);
        const sky = scene.meshes.at(0);
        expect(sky).toBeDefined();
        expect(scene.meshes).toHaveLength(1);
        expect(sky?.isPickable).toBe(false);
        expect(sky?.getTotalVertices()).toBe(8);
        expect(scene.textures).toHaveLength(1);
        expect(scene.textures[0]?.getSize()).toMatchObject({ width: 64, height: 64 });
        if (previous) expect(previous.isDisposed()).toBe(true);
        showSky(orbit, false, surface);
        expect(scene.meshes[0]).toBe(sky);
        previous = sky;
      }
      showSky(orbit, false);
      expect(previous?.isDisposed()).toBe(true);
      expect(scene.textures).toHaveLength(1);
      const starsOnly = { ...orbit, sky: "stars" } as const;
      showSky(starsOnly, false, battlePlanets[0]?.surface);
      expect(scene.textures).toHaveLength(0);
      showSky(undefined, false);
      expect(scene.meshes).toHaveLength(0);
      expect(key.isDisposed()).toBe(false);
    } finally {
      engine.dispose();
    }
  });
});
