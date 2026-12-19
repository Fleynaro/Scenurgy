import { occludedInstruments } from "./tie-live-sightlines";
import { describe, it, expect } from "vitest";
import { buildTieFighter } from "../../../asset-packs/star-wars/spacecraft/ships/tie-fighter";
import { buildTieInterceptor } from "../../../asset-packs/star-wars/spacecraft/ships/tie-interceptor";
import { buildTieBomber } from "../../../asset-packs/star-wars/spacecraft/ships/tie-bomber";
const ships = [
  ["ln", buildTieFighter, 4],
  ["in", buildTieInterceptor, 3],
  ["sa", buildTieBomber, 4],
] as const;
describe("three fitted Imperial workstations", () => {
  for (const [id, build, n] of ships)
    it(
      id + " supplies actual display quads, movable levers and its own LODs",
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
          expect(screens.every((s) => s.indexCount === 6)).toBe(true);
          if (level < 2) {
            expect(occludedInstruments(model.meshes, model.anchors.eye!)).toEqual([]);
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
          const blank = await build(0, patch);
          expect(
            blank.meshes.flatMap((m) => m.surfaces ?? []).some((s) => s.part.startsWith("live.")),
          ).toBe(false);
        }
      },
      45_000,
    );
});
