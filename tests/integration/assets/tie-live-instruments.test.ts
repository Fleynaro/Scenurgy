import { occludedInstruments } from "./tie-live-sightlines";
import { describe, it, expect } from "vitest";
import { buildTieFighter } from "../../../asset-packs/star-wars/spacecraft/ships/tie-fighter";
import { buildTieInterceptor } from "../../../asset-packs/star-wars/spacecraft/ships/tie-interceptor";
import { buildTieBomber } from "../../../asset-packs/star-wars/spacecraft/ships/tie-bomber";
const ships = [
  ["ln", buildTieFighter, 4],
  ["in", buildTieInterceptor, 4],
  ["sa", buildTieBomber, 4],
] as const;
describe("three fitted Imperial workstations", () => {
  for (const [id, build, n] of ships)
    it(
      id + " supplies fitted display surfaces, movable levers and its own LODs",
      async () => {
        const models = await Promise.all(
          [0, 1, 2].map((level) => build(level, { detailedCockpit: true }, "high")),
        );
        const counts = models.map((model) =>
          model.meshes.reduce((s, m) => s + m.indices.length / 3, 0),
        );
        expect(counts[0]!).toBeGreaterThan(counts[1]!);
        expect(counts[1]!).toBeGreaterThan(counts[2]!);
        for (const [level, model] of models.entries()) {
          const ranges = model.meshes.flatMap((m) => m.surfaces ?? []),
            screens = ranges.filter((s) => s.part.startsWith("live.screen."));
          expect(screens).toHaveLength(level === 2 ? 0 : n);
          for (const screen of screens)
            expect(screen.indexCount).toBe(/(radar|systems)$/.test(screen.part) ? 18 : 6);
          if (level < 2) {
            expect(occludedInstruments(model.meshes, model.anchors.eye!)).toEqual([]);
            for (const stock of [
              "portBank.display",
              "starboardBank.display",
              "column.display",
              "wallL.front",
              "wallR.front",
            ])
              expect(ranges.some((r) => r.part === stock)).toBe(false);
            for (const owner of [
              "live.stick.leftGrip",
              "live.stick.rightGrip",
              "live.throttle",
              "live.lamp.threat",
            ])
              expect(ranges.some((r) => r.part === owner)).toBe(true);
            for (const m of model.meshes) expect(m.positions.every(Number.isFinite)).toBe(true);
          }
        }
        for (const patch of [{}, { detailedCockpit: true, interior: false }]) {
          const blank = await build(0, patch, "high");
          const names = new Set(blank.meshes.flatMap((m) => (m.surfaces ?? []).map((s) => s.part)));
          expect([...names].some((id) => id.startsWith("live."))).toBe(false);
          // Keep the original edition: removing an overlapping stock bank from
          // detailed rendering must not hollow out the legacy cockpit.
          expect(names.has("portBank.display")).toBe(!("interior" in patch));
          expect(names.has("wallR.front")).toBe(!("interior" in patch));
          expect(names.has("column.display")).toBe(!("interior" in patch));
        }
      },
      45_000,
    );
});
