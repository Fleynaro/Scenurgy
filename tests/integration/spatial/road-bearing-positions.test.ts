import { expect, it } from "vitest";
import type { Vec3 } from "@scenurgy/contracts";
import {
  bearingPositions,
  type BearingPositions,
} from "@scenurgy/settlement-pack/transport/bearing-positions";
import { id } from "./frontier-road-source";

const identity = {
  frame: id("bearing-frame"),
  deckId: id("onramp"),
  foundationId: id("original-earth"),
};
const widthMm = 1250;
it("agrees with independently enumerated exact grade points in both axes, both directions and signed locations", () => {
  let checked = 0;
  for (const axis of [0, 2] as const)
    for (const direction of [-1, 1])
      for (const x of [-12500, 16250])
        for (const run of [1875, 3625, 12500, 30000])
          for (const rise of [-1250, -375, 0, 375, 1250]) {
            const a: Vec3 = [x, 4000, -11250];
            const b: Vec3 = [
              a[0] + (axis === 0 ? run * direction : 0),
              a[1] + rise,
              a[2] + (axis === 2 ? run * direction : 0),
            ];
            const windows = [{ firstMm: 111, lastMm: run - 24 }];
            const lengthMm = run < 2000 ? 750 : 1250;
            const actual = bearingPositions({
              ...identity,
              start: a,
              end: b,
              widthMm,
              windows,
              lengthMm,
              cap: 32,
            });
            const legal: number[] = [];
            for (let pos = 125; pos + lengthMm <= run - 24; pos += 125) {
              const fits = (mm: number) => (rise * mm) % (run * 125) === 0;
              if (fits(pos) && fits(pos + lengthMm)) legal.push(pos);
            }
            if (!legal.length) {
              expect(actual).toEqual({ kind: "Empty" });
            } else {
              expect(actual.kind).toBe("Candidates");
              if (actual.kind !== "Candidates") throw Error("Physical lattice had eligible points");
              expect(actual.truncated).toBe(legal.length > 32);
              expect(actual.alternatives[0]?.firstMm).toBe(legal[0]);
              expect(actual.alternatives.at(-1)?.firstMm).toBe(legal.at(-1));
              for (const { firstMm, seat } of actual.alternatives) {
                expect(legal).toContain(firstMm);
                const final = firstMm + lengthMm;
                expect(seat.fromMm[axis]).toBe(a[axis] + direction * firstMm);
                expect(seat.toMm[axis]).toBe(a[axis] + direction * final);
                expect(seat.fromMm[1]).toBe(a[1] + (rise * firstMm) / run);
                expect(seat.toMm[1]).toBe(a[1] + (rise * final) / run);
                expect(Object.hasOwn(seat, "groundMm")).toBe(false);
              }
            }
            checked++;
          }
  expect(checked).toBe(160);
});

it("retains a forbidden gap, chooses short defaults, and never rounds an authored length", () => {
  const full: BearingPositions = {
    ...identity,
    start: [0, 6500, -1000],
    end: [8000, 6500, -1000],
    widthMm,
    windows: [
      { firstMm: 0, lastMm: 3000 },
      { firstMm: 5000, lastMm: 8000 },
    ],
    cap: 7,
  };
  const split = bearingPositions(full);
  if (split.kind !== "Candidates") throw Error("Expected both admitted windows");
  expect(split.alternatives).toHaveLength(7);
  expect(split.truncated).toBe(true);
  expect(
    split.alternatives.every(({ seat }) => seat.toMm[0] <= 3000 || seat.fromMm[0] >= 5000),
  ).toBe(true);
  expect(bearingPositions({ ...full, windows: [...full.windows].reverse() })).toEqual(split);
  const short = bearingPositions({
    ...full,
    end: [875, 6500, -1000],
    windows: [{ firstMm: 0, lastMm: 875 }],
  });
  expect(short).toMatchObject({
    kind: "Candidates",
    truncated: false,
    alternatives: [{ firstMm: 0 }],
  });
  const exact = bearingPositions({ ...full, end: [8000, 7500, -1000], lengthMm: 875 });
  expect(exact).toEqual({ kind: "Empty" });
  expect(bearingPositions({ ...full, cap: 33 })).toEqual({ kind: "BudgetExceeded" });
  expect(bearingPositions({ ...full, end: [8000, 6500, 1000] })).toEqual({ kind: "Invalid" });
});
