import { expect, it } from "vitest";
import { matchPassageEndpoint, passageAttachment, planLevel } from "@scenurgy/levels-pack";

it("mates an independently named square mouth to the near end of a rising profile adapter", () => {
  const result = planLevel({
    rooms: [
      { id: "home", shape: "box", at: [0, 2, 3] },
      { id: "target", shape: "round" },
    ],
    links: [
      {
        id: "adapter",
        from: "home",
        to: "target",
        bearing: 180,
        width: 4.2,
        height: 3.1,
        profile: "square",
        endWidth: 3.2,
        endHeight: 3.3,
        endProfile: "round",
        turn: 36,
        run: 15,
        rise: 1.7,
        stairs: false,
      },
    ],
  });
  const run = result.links[0];
  if (!run) throw Error("The ordinary Levels adapter did not fit");
  const socket = { ...run.a, via: "independent-mount", yaw: run.a.yaw - Math.PI * 2 };
  expect(matchPassageEndpoint(socket, run)).toBe(0);
  expect(matchPassageEndpoint(run.b, run)).toBe(1);

  const room = passageAttachment("custom", "custom.mouth", socket);
  const sweep = passageAttachment("corridor", "corridor.mouth", run.a, "sweep");
  expect(room.contract).toBe("levels:Passage");
  expect(sweep.contract).toBe(room.contract);
  expect(room.pose.position).toEqual(sweep.pose.position);
  expect(
    room.pose.rotation[1] * sweep.pose.rotation[1] + room.pose.rotation[3] * sweep.pose.rotation[3],
  ).toBeCloseTo(0, 9);

  for (const invalid of [
    { ...socket, width: socket.width + 0.001 },
    { ...socket, height: socket.height - 0.002 },
    { ...socket, profile: "arch" as const },
    { ...socket, yaw: socket.yaw + Math.PI },
    { ...socket, at: [socket.at[0], socket.at[1] + 0.002, socket.at[2]] as const },
  ])
    expect(() => matchPassageEndpoint(invalid, run)).toThrow("does not fit");
});
