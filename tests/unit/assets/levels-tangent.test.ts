import { assert, expect, it } from "vitest";
import type { Vec3 } from "@scenurgy/contracts";
import { planLevel, station, matchPassageEndpoint, type LevelIntent } from "@scenurgy/levels-pack";

// Independent construction: only the two centres, signed angle, grade
// and arc length survive as requirements. The solver never sees yaw.
function pinned(yaw: number, turn: number, width: number, endWidth: number, rise: number) {
  const start: Vec3 = [-23.1, 5, 12.75];
  const heading = (yaw * Math.PI) / 180,
    arc = (turn * Math.PI) / 180,
    arrival = heading + arc,
    run = 10.7;
  const box = (angle: number, w: number, d: number, opening: number) => {
    const c = Math.abs(Math.cos(angle)),
      s = Math.abs(Math.sin(angle));
    return Math.min((w - s * (opening + 0.4)) / (2 * c), (d - c * (opening + 0.4)) / (2 * s));
  };
  const a = box(heading, 12, 6, width),
    b = box(arrival, 6, 14, endWidth);
  const end: Vec3 = [
    start[0] +
      a * Math.cos(heading) +
      b * Math.cos(arrival) +
      (run / arc) * (Math.sin(arrival) - Math.sin(heading)),
    start[1] + rise,
    start[2] +
      a * Math.sin(heading) +
      b * Math.sin(arrival) +
      (run / arc) * (Math.cos(heading) - Math.cos(arrival)),
  ];
  const rooms = [
    { id: "west", shape: "box", width: 12, depth: 6, at: start },
    { id: "tower", shape: "box", width: 6, depth: 14, at: end },
  ] as const;
  const span = {
    id: "taper",
    from: "west",
    to: "tower",
    profile: "square",
    endProfile: "round",
    width,
    endWidth,
    height: 2.88,
    endHeight: 3.33,
    turn,
    run,
    rise,
    stairs: true,
  } as const;
  return { rooms, span };
}

it("solves two immutable pins even where iterated clipped faces alternate on either handedness", () => {
  let retried = 0;
  for (const flip of [-1, 1])
    for (const half of [0, 180])
      for (const bend of [63.7, 64, 64.3])
        for (const width of [3.36, 3.4]) {
          const yaw = half + flip * 12;
          const { rooms, span } = pinned(yaw, flip * bend, width, 2.6, 2.7 * flip);
          const request: LevelIntent = { rooms, links: [span], decks: 2 };
          const pinnedAnswer = planLevel({ ...request, links: [{ ...span, bearing: yaw }] }, 7, 1);
          const solved = planLevel(request, 7, 2);
          const run = solved.links[0];
          assert(run);
          if (solved.trials === 2) retried++;
          expect(solved.rooms.map((r) => r.at)).toEqual(pinnedAnswer.rooms.map((r) => r.at));
          for (const c of solved.rooms) {
            const port = c.ports[0];
            assert(port);
            const index = matchPassageEndpoint(port, run);
            const known = pinnedAnswer.links[0];
            assert(known);
            const expected = station(known, index);
            const recovered = station(run, index);
            expect(
              Math.hypot(...recovered.at.map((v, i) => v - Number(expected.at[i]))),
            ).toBeLessThan(0.000001);
            expect(Math.cos(recovered.yaw - expected.yaw)).toBeCloseTo(1, 11);
          }
          expect(planLevel({ ...request, rooms: [...rooms].reverse() }, 7)).toEqual(solved);
        }
  expect(retried).toBeGreaterThanOrEqual(12);
});

it("charges a retry to the unchanged placement budget and never repairs a hard heading or length", () => {
  const { rooms, span } = pinned(12, 64, 3.4, 2.6, 2.7);
  const request = { rooms, links: [span] };
  expect(() => planLevel(request, 0, 1)).toThrow(/budget/u);
  expect(planLevel(request, 0, 2).trials).toBe(2);
  expect(() => planLevel({ ...request, links: [{ ...span, bearing: 12.1 }] })).toThrow(/verified/u);
  expect(() => planLevel({ ...request, links: [{ ...span, run: 10.701 }] })).toThrow(/verified/u);
  expect(() => planLevel({ ...request, links: [{ ...span, rise: 2.701 }] })).toThrow(/verified/u);
  const { run: length, ...variable } = span;
  expect(planLevel({ rooms, links: [variable] }).links[0]?.length).toBeCloseTo(length, 6);
});
