import { expect, it } from "vitest";
import {
  measureBearingSeat,
  type RoadBearingRequest,
} from "@scenurgy/settlement-pack/transport/bearing";
import { elevated } from "./frontier-road-demand";
import { id, read, retain, samples } from "./frontier-road-source";

const noHeight = (held: RoadBearingRequest) => {
  const { groundMm: ignored, ...profile } = held;
  // Deliberately don't suggest the separately observed elevation.
  expect(Number.isSafeInteger(ignored)).toBe(true);
  return profile;
};

it.each(samples)(
  "chooses only physically occupied flat seats without a height request, seed $seed",
  async (profile) => {
    const world = await retain(profile);
    const source = await read(world.cold(), profile);
    const fixtures = elevated(source);
    for (const seat of [fixtures.west, fixtures.east, fixtures.upper]) {
      expect(measureBearingSeat(noHeight(seat.request), seat.foundation)).toEqual({
        kind: "Measured",
        request: seat.request,
      });
      const missing = {
        ...seat.foundation,
        collision: {
          ...seat.foundation.collision,
          positions: seat.foundation.collision.positions.map((n, i) =>
            i % 3 === 1 ? n - 0.125 : n,
          ),
        },
      };
      expect(measureBearingSeat(noHeight(seat.request), missing)).toEqual({
        kind: "Rejected",
        reason: "MissingFoundationContact",
      });
    }

    const changed = await retain(profile, 0.125);
    const inclines = elevated(await read(changed.cold(), profile));
    expect(measureBearingSeat(noHeight(inclines.west.request), inclines.west.foundation)).toEqual({
      kind: "Rejected",
      reason: "MissingFoundationContact",
    });
  },
);

it("bounds mixed elevation evidence before treating it as a physical refusal", () => {
  const request = {
    frame: id("seat-frame"),
    id: id("footing"),
    deckId: id("deck"),
    foundationId: id("soil"),
    kind: "column" as const,
    fromMm: [0, 6000, 0] as const,
    toMm: [2500, 6000, 0] as const,
    widthMm: 1250,
  };
  const stack = (count: number) => {
    const positions = [];
    const indices = [];
    for (let i = 0; i < count; i++) {
      const y = i / 8;
      positions.push(0, y, -1, 0, y, 1, 3, y, 1, 3, y, -1);
      indices.push(4 * i, 4 * i + 1, 4 * i + 2, 4 * i, 4 * i + 2, 4 * i + 3);
    }
    return { positions: Float32Array.from(positions), indices: Uint16Array.from(indices) };
  };
  const source = (count: number) => ({
    id: request.foundationId,
    frame: request.frame,
    kind: "soil" as const,
    geometry: stack(count),
    collision: stack(count),
  });
  expect(measureBearingSeat(request, source(8))).toEqual({
    kind: "Measured",
    request: { ...request, groundMm: 875 },
  });
  expect(measureBearingSeat(request, source(9))).toEqual({
    kind: "Rejected",
    reason: "BudgetExceeded",
  });
  const stopped = new AbortController();
  stopped.abort();
  expect(() => measureBearingSeat(request, source(1), stopped.signal)).toThrow();
});
