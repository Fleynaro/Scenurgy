import { expect, it } from "vitest";
import { openVectorGeneration, type VectorMap } from "@scenurgy/generation-pack";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";

const plan: VectorMap = {
  version: 1,
  mode: "exterior",
  seed: 909,
  features: [
    {
      kind: "area",
      id: "homes",
      role: "city",
      context: { density: 0.43 },
      points: [
        { x: -520, z: -520 },
        { x: 520, z: -520 },
        { x: 520, z: 520 },
        { x: -520, z: 520 },
      ],
    },
    {
      kind: "line",
      id: "Main-street",
      role: "road",
      width: 12,
      points: [
        { x: -401, z: 81 },
        { x: 412, z: 81 },
      ],
    },
    {
      kind: "line",
      id: "Cross-street",
      role: "road",
      width: 11,
      points: [
        { x: 41, z: -387 },
        { x: 41, z: 431 },
      ],
    },
  ],
};

it.each([0, 1, 2] as const)(
  "lifts actual street and junction surfaces at both kerbs without moving their plan at LOD %i",
  async (lod) => {
    const map = { ...plan, context: { urbanRelief: 1 } };
    const surface = surfaceFor(map);
    const flat = openVectorGeneration(plan),
      lifted = openVectorGeneration(map);
    let count = 0,
      largest = 0,
      difference = 0,
      grade = 0,
      note = 0;
    for (const x of [-1, 0]) {
      const page = { x, z: 0 };
      const crop = { min: { x: -36, z: 67 }, max: { x: 57, z: 95 } };
      const reference = await flat.page({ page, lod, crop });
      const result = await lifted.page({ page, lod, crop });
      expect(result.issues).toEqual([]);
      for (const route of result.instances) {
        if (
          route.providerId !== "routes:network" &&
          !["traffic-sign", "traffic-signal"].includes(route.classId)
        )
          continue;
        const ref = reference.instances.find((i) => i.id === route.id);
        if (!ref) throw Error("Grade changed the plan");
        expect(route.at.x).toBe(ref.at.x);
        expect(route.at.z).toBe(ref.at.z);
        const h = surface.urbanLiftAt(route.at);
        largest = Math.max(largest, Math.abs(h));
        expect(route.at.y).toBeCloseTo(ref.at.y + h, 2);
        if (route.providerId !== "routes:network") {
          note++;
          continue;
        }
        grade = Math.max(grade, Number(route.params?.grade));
        for (const [i, m] of route.meshes.entries()) {
          const old = ref.meshes[i];
          expect(old?.positions.length).toBe(m.positions.length);
          const c = Math.cos(route.yaw),
            s = Math.sin(route.yaw),
            p = m.positions;
          for (let j = 0; j < p.length; j += 3) {
            const a = Number(p[j]),
              b = Number(p[j + 2]);
            const point = { x: route.at.x + c * a + s * b, z: route.at.z + c * b - s * a };
            const dy = surface.urbanLiftAt(point);
            const delta = route.at.y + Number(p[j + 1]) - ref.at.y - Number(old?.positions[j + 1]);
            difference = Math.max(difference, Math.abs(delta - dy));
            count++;
          }
        }
      }
    }
    expect(count).toBeGreaterThan(100);
    expect(largest).toBeGreaterThan(0.12);
    expect(difference).toBeLessThan(0.004);
    expect(grade).toBeGreaterThan(0.003);
    expect(grade).toBeLessThan(0.1);
    expect(note).toBeGreaterThan(0);
  },
  30000,
);
