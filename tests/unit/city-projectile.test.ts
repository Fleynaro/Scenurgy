import { expect, it } from "vitest";
import { flyRocket, localImpact, type Rocket } from "../../apps/client/games/city/projectile";
import type { DriveGround } from "../../apps/client/games/drive/contact";

it("sweeps thin moving-window glass before masonry at arbitrary signed bearings", () => {
  for (let i = 0; i < 80; i++) {
    const yaw = i * 0.49,
      c = Math.cos(yaw),
      s = Math.sin(yaw),
      at = { x: -5990, y: 8, z: 901 };
    const panel = {
      x: at.x,
      z: at.z,
      yMin: 8,
      yMax: 10,
      halfWidth: 1,
      halfLength: 0.004,
      yaw,
      id: "pane",
      building: "east",
    };
    const wall = { ...panel, x: at.x + 0.12 * s, z: at.z + 0.12 * c, id: "wall", building: "west" };
    const ground: DriveGround = {
      sample: () => undefined,
      nearby: (_x, _z, _radius, visit) => {
        for (const entry of i % 2 ? [panel, wall] : [wall, panel]) visit(entry);
      },
    };
    const shot: Rocket = {
      point: [at.x - 0.18 * s, 9, at.z - 0.18 * c],
      velocity: [64 * s, 0, 64 * c],
      life: 1,
    };
    const impact = flyRocket(ground, shot, 1 / 120);
    expect(impact?.building).toBe("east");
    const p = localImpact({ at, yaw }, shot.point);
    expect(p[0]).toBeCloseTo(0, 7);
    expect(p[2]).toBeCloseTo(-0.004, 7);
    expect(flyRocket(ground, shot, 1 / 120)).toBeUndefined();
  }
});
it("clears an overhead slab, hits grade and expires at an unloaded edge", () => {
  const ground: DriveGround = {
    sample: (x, z) => ({ x, z, y: 0, nx: 0, ny: 1, nz: 0, kind: "terrain" }),
    nearby: (_x, _z, _radius, visit) => {
      visit({ id: "roof", x: 0, z: 0, yMin: 2, yMax: 2.1, halfWidth: 4, halfLength: 4, yaw: 0 });
    },
  };
  const shot: Rocket = { point: [0, 0.2, 0], velocity: [0, -2, 3], life: 2 };
  expect(flyRocket(ground, shot, 0.05)).toBeUndefined();
  expect(flyRocket(ground, shot, 0.05)?.point[1]).toBeCloseTo(0);
  shot.life = 1;
  expect(flyRocket({ ...ground, covers: () => false }, shot, 0.01)).toBeUndefined();
  expect(shot.life).toBe(0);
  shot.life = 1;
  expect(() => flyRocket(ground, shot, -1)).toThrow();
});
