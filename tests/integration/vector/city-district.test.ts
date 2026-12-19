import { expect, it } from "vitest";
import { openVectorGeneration } from "@scenurgy/generation-pack";
import { district } from "../../../apps/client/games/city/district";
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
