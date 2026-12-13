import { expect, it } from "vitest";
import { baseFinish, passageAttachment, point, type Run, type Socket } from "@scenurgy/levels-pack";
import { verifyRouteJoin } from "@scenurgy/star-wars-pack/levels/invisible-hand/observation-route/placement";

function loft(yaw: number, turn: number, rise: number) {
  const a: Socket = {
    at: [1.75, 4.05, 2.85],
    yaw,
    width: 4.2,
    height: 3.8,
    profile: "chamfer",
    via: "link",
  };
  const length = 12;
  const b: Socket = {
    ...a,
    at: point(a.at, yaw, turn, length, rise, 1),
    yaw: yaw + turn + Math.PI,
    width: 3.3,
    profile: "round",
  };
  const run: Run = {
    id: "link",
    from: "room",
    to: "lobby",
    a,
    b,
    turn,
    length,
    steps: 0,
    finish: baseFinish,
    door: "none",
    open: true,
  };
  const room = passageAttachment("landing", "landing.enter", a);
  const lobby = passageAttachment("lift", "lift.enter", b);
  const sweepA = passageAttachment("corridor", "corridor.start", a, "sweep");
  const sweepB = passageAttachment("corridor", "corridor.end", b, "sweep");
  return { run, room, lobby, sweepA, sweepB, corridor: { attachments: [sweepA, sweepB] } };
}

it.each([
  [0, 0, 0],
  [Math.PI - 0.000001, 0.5, 1.8],
  [-Math.PI - 0.000001, -0.6, -2.1],
])(
  "attests independent construction frames on a tapered Levels sweep (%f, %f, %f)",
  (yaw, turn, rise) => {
    const { run, room, lobby, corridor, sweepA, sweepB } = loft(yaw, turn, rise);
    expect(verifyRouteJoin("start", run.a, run, 0, room, corridor).corridorPort).toBe(sweepA);
    expect(verifyRouteJoin("end", run.b, run, 1, lobby, corridor).corridorPort).toBe(sweepB);
  },
);

it("rejects incompatible apertures, wrong ends, duplicate frames and same-facing construction", () => {
  const { run, room, corridor, sweepA } = loft(1.3, 0.44, 0);
  expect(() =>
    verifyRouteJoin("shape", { ...run.a, profile: "arch" }, run, 0, room, corridor),
  ).toThrow(/opening/);
  expect(() => verifyRouteJoin("end", run.a, run, 1, room, corridor)).toThrow(/wrong end/);
  expect(() =>
    verifyRouteJoin("duplicate", run.a, run, 0, room, { attachments: [sweepA, sweepA] }),
  ).toThrow(/unique/);
  expect(() => verifyRouteJoin("normal", run.a, run, 0, room, { attachments: [room] })).toThrow(
    /face each other/,
  );
});
