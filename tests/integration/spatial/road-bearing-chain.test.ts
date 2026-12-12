import { parseDurableId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import type { RouteMesh } from "@scenurgy/generation/routes/mesh";
import { selectSupportedSpan } from "@scenurgy/settlement-pack/transport/bearing-chain";
import type {
  BearingCandidate,
  SupportedSpanDemand,
} from "@scenurgy/settlement-pack/transport/bearing-chain";
import { buildPlanarRoadDeck } from "@scenurgy/settlement-pack/transport/planar-deck";
import { expect, it } from "vitest";

function ground([x, y, z]: Vec3, alternate: boolean): RouteMesh {
  return {
    positions: Float32Array.from(
      [x - 750, y, z - 750, x - 750, y, z + 750, x + 750, y, z + 750, x + 750, y, z - 750],
      (coordinate) => coordinate / 1000,
    ),
    indices: new Uint16Array(alternate ? [0, 1, 3, 1, 2, 3] : [0, 1, 2, 0, 2, 3]),
  };
}

function survey(name: string, yaw: number, ox: number, oz: number) {
  const key = (part: string) => parseDurableId("test:" + name + "-" + part, "");
  const frame = key("section"),
    deckId = key("main-deck");
  const at = (distance: number, y: number, lateral = 0): Vec3 => {
    switch (yaw) {
      case 0:
        return [ox + distance, y, oz + lateral];
      case 1:
        return [ox - lateral, y, oz + distance];
      case 2:
        return [ox - distance, y, oz - lateral];
      default:
        return [ox + lateral, y, oz - distance];
    }
  };
  const start = at(0, 6000),
    end = at(16000, 6000);
  const deck = {
    ...buildPlanarRoadDeck({ frame, fromMm: start, toMm: end, widthMm: 3000, thicknessMm: 500 }),
    id: deckId,
  };
  const candidate = (station: number, name: string, cost: number): BearingCandidate => {
    const centre = at(station, 0),
      foundationId = key(name + "-soil");
    return {
      cost,
      request: {
        id: key(name),
        frame,
        deckId,
        foundationId,
        kind: "column",
        widthMm: 1000,
        groundMm: 0,
        fromMm: at(station - 500, 5500),
        toMm: at(station + 500, 5500),
      },
      foundation: {
        id: foundationId,
        frame,
        kind: "soil",
        geometry: ground(centre, false),
        collision: ground(centre, true),
      },
    };
  };
  const [u, v] = [at(6500, -1000, -2250), at(8750, 4000, 2250)];
  const demand: SupportedSpanDemand = {
    deck,
    fromMm: start,
    toMm: end,
    minCount: 2,
    maxGapMm: 6000,
    candidates: [
      candidate(3000, "north", 2),
      candidate(8000, "lower-traffic", 0),
      candidate(10000, "grove", 4),
      candidate(13000, "lot", 0),
    ],
    clearances: [
      {
        minMm: [Math.min(u[0], v[0]), u[1], Math.min(u[2], v[2])],
        maxMm: [Math.max(u[0], v[0]), v[1], Math.max(u[2], v[2])],
      },
    ],
  };
  return { demand, key };
}

it.each([
  { name: "estuary", yaw: 0, ox: 1250, oz: -7750 },
  { name: "switchbank", yaw: 1, ox: -3625, oz: -4125 },
  { name: "cliff-edge", yaw: 2, ox: 6250, oz: 5250 },
  { name: "quarry", yaw: 3, ox: -1250, oz: 9750 },
])("proves enough real bearings while avoiding lower clearance: $name", ({ name, yaw, ox, oz }) => {
  const { demand, key } = survey(name, yaw, ox, oz);
  const result = selectSupportedSpan(demand);
  const permuted = selectSupportedSpan({ ...demand, candidates: [...demand.candidates].reverse() });
  expect(
    result.kind === "Verified" && result.bearings.map(({ evidence }) => evidence.bearing),
  ).toEqual([key("north"), key("grove")]);
  expect(permuted).toEqual(result);
});

it("cannot replace a pinned obstructing pier or cure missing terrain by finding a cheaper metadata offer", () => {
  const { demand, key } = survey("terrace", 3, 5000, 2000);
  expect(
    selectSupportedSpan({
      ...demand,
      candidates: demand.candidates.map((option) =>
        option.request.id === key("lower-traffic") ? { ...option, pinned: true } : option,
      ),
    }),
  ).toMatchObject({
    kind: "Unresolved",
    reason: "PinnedBearing",
    bearing: key("lower-traffic"),
    physical: { reason: "Clearance" },
  });
  expect(
    selectSupportedSpan({
      ...demand,
      candidates: demand.candidates.map((option) =>
        option.request.id === key("grove")
          ? {
              ...option,
              foundation: {
                ...option.foundation,
                collision: {
                  ...option.foundation.collision,
                  indices: option.foundation.collision.indices.slice(3),
                },
              },
            }
          : option,
      ),
    }),
  ).toEqual({ kind: "Unresolved", reason: "NoSupportedChain" });
  expect(selectSupportedSpan({ ...demand, maxGapMm: 5999 })).toEqual({
    kind: "Unresolved",
    reason: "NoSupportedChain",
  });
});

it("uses the literal width of perpendicular bearings rather than treating them as points", () => {
  const { demand, key } = survey("angular", 0, 0, 0);
  const options = [3500, 4250].map((x, index): BearingCandidate => {
    const sample = demand.candidates[index];
    if (!sample) throw Error("Missing source identity");
    return {
      ...sample,
      request: { ...sample.request, fromMm: [x, 5500, -500], toMm: [x, 5500, 500] },
      foundation: {
        ...sample.foundation,
        geometry: ground([x, 0, 0], false),
        collision: ground([x, 0, 0], true),
      },
    };
  });
  const strict = { ...demand, clearances: [], candidates: options, maxGapMm: 13000 };
  expect(selectSupportedSpan(strict)).toEqual({ kind: "Unresolved", reason: "NoSupportedChain" });
  expect(selectSupportedSpan({ ...strict, minCount: 1 })).toMatchObject({
    kind: "Verified",
    bearings: [{ evidence: { bearing: key("lower-traffic") } }],
  });
});
