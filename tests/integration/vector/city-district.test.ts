import { packetBytes } from "../../../apps/client/generation/packet";
import { expect, it } from "vitest";
import { openVectorGeneration } from "@scenurgy/generation-pack";
import {
  district,
  mixedStreet,
  oldTown,
  theatreSquare,
} from "../../../apps/client/games/city/district";
import { ResidentGround } from "../../../apps/client/games/drive/ground";
import { citySpawn, standAt, stepWalk } from "../../../apps/client/games/city/walk";

it.each([0, 1, 2] as const)(
  "admits street, parked group and native doorways at LOD %s",
  async (lod) => {
    const session = openVectorGeneration(district);
    const center = { x: 0, z: 0 };
    const page = await session.page({ page: center, lod });
    expect(page.issues).toEqual([]);
    const homes = page.instances.filter((i) => i.params?.interior);
    const ground = new ResidentGround({ instances: page.instances, center, radius: 0 });
    const spawn = ground.spawn(0.94, 2.24, undefined, 1.58);
    if (!spawn) throw Error("No road spawn");
    const parked = citySpawn(
      ground,
      spawn,
      Array(3).fill({ halfWidth: 0.94, halfLength: 2.24, height: 1.58 }),
    );
    for (const home of homes) {
      const sign = Math.sign(home.yaw);
      const x = home.at.x + sign * 9;
      const z = home.at.z;
      const start = standAt(ground, { x, z, y: home.at.y, yaw: home.yaw + Math.PI });
      if (!start) throw Error(JSON.stringify({ x, z, at: home.at }));
      let p = start;
      for (let i = 0; i < 420 && (p.x - home.at.x) * sign > 4.5; i++) {
        const q = stepWalk(
          ground,
          p,
          { right: 0, forward: 1, running: false, yaw: home.yaw + Math.PI },
          1 / 120,
        );
        if (q.blocked || q.waiting)
          throw Error(JSON.stringify({ home: home.id, at: home.at, p, q }));
        p = q;
      }
      expect((p.x - home.at.x) * sign).toBeLessThanOrEqual(4.5);
      expect(p.y).toBeCloseTo(home.at.y + 0.4, 2);
    }
    expect(homes).toHaveLength(2);
    expect(parked?.cars.length).toBeGreaterThan(1);
    ground.dispose();
  },
  30000,
);

for (const [map, addresses] of [
  [mixedStreet, 6],
  [oldTown, 5],
  [theatreSquare, 3],
] as const)
  it.each([0, 1, 2] as const)(
    "walks from the grade into " + String(addresses) + " distinct neighbours at tier %s",
    async (lod) => {
      const center = { x: 0, z: 0 };
      const page = await openVectorGeneration(map).page({ page: center, lod });
      expect(page.issues).toEqual([]);
      const cost = packetBytes({
        result: page,
        stamp: { revision: 1, epoch: 1, page: center, lod },
        elapsedMs: 0,
      });
      expect(cost).toBeLessThan(16 * 1024 * 1024);
      const homes = page.instances.filter((i) => i.params?.interior);
      expect(homes).toHaveLength(addresses);
      const ground = new ResidentGround({ instances: page.instances, center, radius: 0 });
      for (const home of homes) {
        // Measure the intended portal datum independently of its meshes.
        // The twist reservation includes the diagonal swing and plaza.
        const sign = Math.sign(home.yaw),
          hotel = home.id === "pin:Hotel",
          theatre = home.id === "pin:Theatre",
          arcade = home.id === "pin:Arcade",
          width = hotel
            ? 11 * Math.SQRT2 + 2
            : theatre
              ? 0
              : arcade
                ? 10
                : Number(home.params?.depth) / 2;
        let pose = standAt(ground, {
          x: home.at.x + sign * (width + (theatre ? 7 : 5)),
          z: home.at.z,
          y: home.at.y,
          yaw: home.yaw + Math.PI,
        });
        if (!pose) throw Error("Missing approach " + home.id);
        // The pine porch faces the middle of the two stair flights.
        // Follow the cross passage and turn into the room beside the well.
        const pine = home.id === "pin:Pine";
        for (let j = 0; j < (pine ? 625 : theatre ? 650 : 485); j++) {
          const cross =
            pine && (pose.x - home.at.x) * sign < width - 0.87 && pose.z - home.at.z < 1.83;
          const next = stepWalk(
            ground,
            pose,
            { right: 0, forward: 1, running: false, yaw: cross ? 0 : home.yaw + Math.PI },
            1 / 120,
          );
          if (next.blocked || next.waiting)
            throw Error(JSON.stringify({ id: home.id, at: home.at, next }));
          pose = next;
        }
        expect((pose.x - home.at.x) * sign).toBeLessThan(width - 1.6);
        expect(pose.y).toBeCloseTo(
          home.at.y +
            (hotel ? 0.54 : Number(home.params?.plinth ?? home.params?.slab ?? 0)) +
            (home.id.includes("Church") ? 0.018 : pine ? 0.012 : 0),
          2,
        );
      }
      ground.dispose();
    },
    30000,
  );
