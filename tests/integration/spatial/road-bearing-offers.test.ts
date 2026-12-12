import { expect, it } from "vitest";
import type { Vec3 } from "@scenurgy/contracts";
import { measureBearingOffers } from "@scenurgy/settlement-pack/transport/bearing-offers";
import { buildRoadBearing, verifyRoadBearing } from "@scenurgy/settlement-pack/transport/bearing";
import { buildPlanarRoadDeck } from "@scenurgy/settlement-pack/transport/planar-deck";
import { id, read, retain } from "./frontier-road-source";

const heldout = [
  { seed: 9835117, yaw: 0 },
  { seed: 77514, yaw: 3 },
] as const;

it.each(heldout)(
  "finds unknown-height exact offered seats and leaves the retained road clear: $seed",
  async (profile) => {
    const { cold } = await retain(profile);
    const { land, mm, mouth } = await read(cold(), profile);
    const deckId = id("nomination-ramp");
    // The roof is a 50‰ line. The surveyed land may nominate its own level;
    // neither the command nor placement grid provides a candidate bottom.
    const start = mm(-15000, 5000, 0);
    const end = mm(15000, 6500, 0);
    const windows = [
      { firstMm: 2500, lastMm: 5000 },
      { firstMm: 25000, lastMm: 27500 },
    ];
    const profileInput = {
      frame: land.frame,
      foundationId: land.id,
      deckId,
      start,
      end,
      widthMm: 1000,
      windows,
      lengthMm: 2500,
      cap: 4,
    };
    const identify = (i: number) => ({ id: id("nomination:" + String(i)), cost: 9 - i });
    const result = measureBearingOffers(profileInput, land, identify);
    if (result.kind !== "Measured") throw Error("Expected a bounded survey");
    expect(result.tested).toBe(2);
    expect(result.truncated).toBe(false);
    expect(result.candidates.map((candidate) => candidate.request.groundMm)).toEqual([1000, 625]);
    // The ordinary deck supplier signs separate render and contact surfaces.
    const down = (p: Vec3): Vec3 => [p[0], p[1] + 500, p[2]];
    const deck = {
      ...buildPlanarRoadDeck({
        frame: land.frame,
        fromMm: down(start),
        toMm: down(end),
        widthMm: 2500,
        thicknessMm: 500,
      }),
      id: deckId,
    };
    const cross = mouth.retainedRim.map((p) => p.map((m) => m * 1000));
    const lower = {
      minMm: [
        Math.floor(Math.min(...cross.map((p) => Number(p[0])))) - 250,
        Math.floor(Math.min(...cross.map((p) => Number(p[1])))),
        Math.floor(Math.min(...cross.map((p) => Number(p[2])))) - 250,
      ] as const,
      maxMm: [
        Math.ceil(Math.max(...cross.map((p) => Number(p[0])))) + 250,
        Math.ceil(Math.max(...cross.map((p) => Number(p[1])))) + 2500,
        Math.ceil(Math.max(...cross.map((p) => Number(p[2])))) + 250,
      ] as const,
    };
    for (const { request, foundation } of result.candidates) {
      const stock = buildRoadBearing(request);
      expect(
        verifyRoadBearing(request, stock, { deck, foundation, clearances: [lower] }).kind,
      ).toBe("Verified");
    }
    expect(measureBearingOffers(profileInput, land, () => ({ id: id("reused"), cost: 0 }))).toEqual(
      { kind: "Invalid" },
    );
    expect(
      measureBearingOffers(profileInput, land, (i) => ({
        ...identify(i),
        cost: 1_000_001,
      })),
    ).toEqual({ kind: "Invalid" });
    const aborted = new AbortController();
    aborted.abort(new Error("survey released"));
    expect(() => measureBearingOffers(profileInput, land, identify, aborted.signal)).toThrow(
      "survey released",
    );
    const independentNativeDrop = {
      ...land,
      collision: {
        ...land.collision,
        positions: land.collision.positions.map((n, i) => (i % 3 === 1 ? n - 0.125 : n)),
      },
    };
    expect(measureBearingOffers(profileInput, independentNativeDrop, identify)).toMatchObject({
      kind: "Measured",
      tested: 2,
      candidates: [],
    });
  },
);
