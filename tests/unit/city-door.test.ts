import { expect, it } from "vitest";
import type { DriveGround, GroundBlock } from "../../apps/client/games/drive/contact";
import { frontDoor, planApproach } from "../../apps/client/games/city/door";
import { parkedBlock, type WalkPose } from "../../apps/client/games/city/walk";

it("reaches either mirror and latch, routes round obstructions, never through parked stock", () => {
  for (const side of [1, -1])
    for (const yaw of [0, -1.17, 2.31]) {
      for (const [w, l] of [
        [0.78, 1.85],
        [0.91, 2.35],
        [1.1, 3.15],
      ] as const) {
        const c = Math.cos(yaw),
          s = Math.sin(yaw);
        const at = (x: number, z: number): WalkPose => ({
          x: -215 + x * c + z * s,
          y: 0,
          z: 448 + z * c - x * s,
          yaw,
        });
        const box = parkedBlock("parked", at(0, 0), { halfWidth: w, halfLength: l, height: 1.5 });
        const door = { sillX: side * (w - 0.04), front: 1.13, rear: -0.45, readyZ: -0.53 };
        const driver = side * (w + 0.32);
        for (const z of [door.rear - 0.15, 0.26, door.front + 0.12]) {
          expect(frontDoor([driver, 0, z], door)?.passenger).toBe(false);
          expect(frontDoor([-driver, 0.16, z], door)?.passenger).toBe(true);
        }
        expect(frontDoor([0, 0, 0], door)).toBeUndefined();
        expect(frontDoor([driver, 1.5, 0], door)).toBeUndefined();
        const obstacles: GroundBlock[] = [];
        const street: DriveGround = {
          sample: (x, z) => ({ x, y: 0, z, nx: 0, ny: 1, nz: 0, kind: "road" }),
          nearby(_x, _z, _r, visit) {
            obstacles.forEach(visit);
          },
        };
        const route = () => planApproach(street, at(-driver, door.front), box, door, true, [box]);
        const first = route()?.[0];
        if (!first) throw Error("Missing exterior route");
        const end = (point: Pick<WalkPose, "x" | "z">) =>
          (point.x - box.x) * s + (point.z - box.z) * c;
        expect(end(first)).toBeGreaterThan(l);
        const post = (sign: number) =>
          parkedBlock("post", at(0, sign * (l + 0.45)), {
            halfWidth: 0.05,
            halfLength: 0.03,
            height: 2,
          });
        obstacles.push(post(1));
        const other = route()?.[0];
        if (!other) throw Error("Missing route around tail");
        expect(end(other)).toBeLessThan(-l);
        obstacles.push(post(-1));
        expect(route()).toBeUndefined();
        expect(planApproach(street, at(driver, door.front), box, door, false, [box])).toEqual([]);
      }
    }
});
