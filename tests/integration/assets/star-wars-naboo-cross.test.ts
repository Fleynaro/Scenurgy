import { expect, it } from "vitest";
import { baseFinish, buildModule, matchPassageEndpoint } from "@scenurgy/levels-pack";
import type { Run, Socket } from "@scenurgy/levels-pack";
import { planPowerHall } from "@scenurgy/star-wars-pack/levels/theed-power-core";
import { planNabooHangar } from "@scenurgy/star-wars-pack/levels/naboo-hangar";

it("joins the independently authored Theed modules by a real Levels adapter", async () => {
  const core = planPowerHall({ radius: 23.25, portalWidth: 3.6, portalHeight: 3.4 });
  const hangar = planNabooHangar();
  const mouth = core.spans.find((span) => span.socket.at[2] > 0)?.socket;
  if (!mouth) throw Error("Expected the positive-Z Core passage mouth");

  // Place the two unmodified modules apart, then build only the tapered bridge
  // between their mouths. Keep the hangar fixed and translate the Core so this
  // uncurved corridor has 11.7 m of threshold-to-threshold space.
  const separation = 11.7;
  const b: Socket = hangar.socket;
  const a: Socket = { ...mouth, at: [b.at[0], b.at[1], b.at[2] - separation] };
  expect(a.width).not.toBe(b.width);
  const run: Run = {
    id: "theed-adapter",
    from: "theed-power-core",
    to: "theed-palace-hangar",
    a,
    b,
    door: "none",
    open: true,
    length: separation,
    turn: 0,
    steps: 0,
    finish: baseFinish,
  };
  expect(matchPassageEndpoint(a, run)).toBe(0);
  expect(matchPassageEndpoint(b, run)).toBe(1);
  expect(() => matchPassageEndpoint({ ...b, profile: "round" }, run)).toThrow();
  const middle = await buildModule(run, 241, 1);
  for (const [i, end] of [a, b].entries()) {
    const out = middle.construction.attachments[i];
    if (!out) throw Error("The compiled adapter has no attachment");
    expect(out.pose.position).toEqual(end.at);
    expect(out.contract).toBe("levels:Passage");
    const vertices = middle.contact;
    const thresholdXs = [];
    for (let k = 0; k < vertices.length; k += 3) {
      const [x = NaN, y = NaN, z = NaN] = vertices.subarray(k, k + 3);
      if (Math.abs(y - end.at[1]) < 1e-5 && Math.abs(z - end.at[2]) < 3e-5) thresholdXs.push(x);
    }
    expect(thresholdXs).toContainEqual(expect.closeTo(end.at[0] - end.width / 2, 4));
    expect(thresholdXs).toContainEqual(expect.closeTo(end.at[0] + end.width / 2, 4));
  }
});
