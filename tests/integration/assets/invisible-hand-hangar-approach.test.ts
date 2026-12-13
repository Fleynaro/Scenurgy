import { expect, it } from "vitest";
import type { Vec3 } from "@scenurgy/contracts";
import { buildMainHangar } from "@scenurgy/star-wars-pack/levels/invisible-hand/main-hangar";
import { approachMainHangar } from "@scenurgy/star-wars-pack/levels/invisible-hand/main-hangar-scene/approach";
import { blocked } from "./triangle-contact-fixture";

it("fits one reusable transfer sweep to either hangar opening and preserves both floors", async () => {
  const hall = await buildMainHangar(1, { spaceView: false });
  expect(hall.doors.length).toBe(2);
  for (const door of hall.doors) {
    const actual = hall.construction.attachments.find((p) => p.id === "shell." + door.port.id);
    if (!actual) throw Error("Hangar does not publish its actual opening");
    const link = await approachMainHangar(
      1,
      { ...door, port: actual },
      {
        turn: Math.cos(door.socket.yaw) < 0 ? -23 : 23,
        endProfile: "round",
        endWidth: 3.6,
      },
    );
    expect(link.run.b.profile).toBe("round");
    const {
      at: [x, y, z],
      yaw,
    } = door.socket;
    const d = [Math.cos(yaw), 0, Math.sin(yaw)] as const;
    const solids = [{ positions: hall.contact }, { positions: link.contact }];
    const sights = [...hall.complete, ...link.intact];
    for (const a of [-0.46, 0, 0.46]) {
      const p = (advance: number, height: number): Vec3 => [
        x + advance * d[0] - a * d[2],
        y + height,
        z + advance * d[2] + a * d[0],
      ];
      expect(blocked(solids, p(0, 1.49), d, 0.25)).toBe(false);
      expect(blocked(sights, p(0, 1.49), d, 0.25)).toBe(false);
      expect(blocked(solids, p(-0.09, 0), [0, 1, 0], 0.032)).toBe(true);
      expect(blocked(solids, p(0.09, 0), [0, 1, 0], 0.032)).toBe(true);
    }
  }
});
