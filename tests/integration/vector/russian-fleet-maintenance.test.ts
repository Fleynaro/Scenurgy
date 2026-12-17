import { expect, it } from "vitest";
import {
  openVectorGeneration,
  pageBounds,
  type Instance,
  type VectorMap,
} from "@scenurgy/generation-pack";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import {
  corners,
  offset,
  relative,
} from "../../../asset-packs/generation/urban/metric";

const sites = [
  {
    seed: 162,
    page: { x: 0, z: -2 },
    at: { x: 51.65577796721267, z: -212.54983661495206 },
    yaw: 0.25921583380322566,
  },
  {
    seed: 194,
    page: { x: -1, z: -1 },
    at: { x: -36.72584459426331, z: -52.51009276065837 },
    yaw: 0.2463900898400198,
  },
] as const;
type Site = (typeof sites)[number];
const crop = ({ at }: Site) => ({
  min: { x: at.x - 32, z: at.z - 32 },
  max: { x: at.x + 32, z: at.z + 32 },
});
function map(
  site: Site,
  region: "russia" | "american" = "russia",
  landUse: "service" | "residential" = "service",
): VectorMap {
  return {
    version: 1,
    mode: "exterior",
    seed: site.seed,
    context: {
      era: "modern",
      region,
      density: 0.71,
      cost: 0.42,
      urbanDetail: 0.85,
      warmth: 0.46,
    },
    features: [
      {
        kind: "area",
        role: "context",
        id: "Municipal-lease",
        priority: 9,
        points: corners(site.at, site.yaw, 50, 52),
        context: { landUse, industry: 0 },
      },
    ],
  };
}
const fleet = (i: Instance) => i.id.includes(":fleet-service:");
/** Read actual jamb coordinates; dimensions requested from the building provider alone cannot prove access. */
function openings(hall: Instance) {
  const edges = new Map<
    string,
    { left: number[]; right: number[]; front: number[] }
  >();
  for (const mesh of hall.meshes)
    for (const s of mesh.surfaces ?? []) {
      if (s.part.includes(".staff.")) continue; // Measure only vehicle openings.
      const m = /^(.*\.entry)\.jamb([AB])$/.exec(s.part);
      if (!m?.[1]) continue;
      const k = m[1],
        g = edges.get(k) ?? { left: [], right: [], front: [] };
      for (let i = s.firstIndex; i < s.firstIndex + s.indexCount; i++) {
        const n = 3 * Number(mesh.indices[i]);
        (m[2] === "A" ? g.left : g.right).push(Number(mesh.positions[n]));
        g.front.push(Number(mesh.positions[n + 2]));
      }
      edges.set(k, g);
    }
  return [...edges.values()].map((g) => ({
    x: (Math.max(...g.left) + Math.min(...g.right)) / 2,
    clear: Math.min(...g.right) - Math.max(...g.left),
    z: Math.max(...g.front),
  }));
}
for (const site of sites)
  it(
    "links each real fleet bay to the existing road on the signed service parcel " +
      site.seed,
    async () => {
      const world = openVectorGeneration(map(site));
      for (const lod of site.seed === 162
        ? ([0, 1, 2] as const)
        : ([1] as const)) {
        const result = await world.page({
          page: site.page,
          lod,
          crop: crop(site),
        });
        expect(result.issues).toEqual([]);
        const parts = result.instances.filter(fleet),
          hall = parts.find((i) => i.id.endsWith(":maintenance")),
          apron = parts.find((i) => i.id.endsWith(":approach"));
        if (!hall || !apron)
          throw Error("missing fleet hall or vehicle access");
        expect(parts).toHaveLength(2);
        expect(hall.params?.purpose).toBe("depot");
        expect(hall.params?.stacks).toBe(0);
        expect(hall.context?.landUse).toBe("service");
        expect(apron.context?.landUse).toBe("service");
        expect(hall.params?.cladding).toBe(
          site.seed === 162 ? "brick" : "metal",
        );
        const grid = new SurfaceGrid(pageBounds(site.page));
        for (const i of [
          apron,
          ...result.instances.filter(
            (i) => i.classId === "road" || i.classId === "junction",
          ),
        ])
          for (const mesh of i.meshes) Array.from(grid.add(i, mesh));
        const mouth = Number(apron.params?.depth) / 2;
        const aisle =
          Number(apron.params?.bankFront) - Number(apron.params?.apron) / 2 - 1;
        const gates = openings(hall);
        expect(gates.length).toBeGreaterThanOrEqual(2);
        let samples = 0;
        for (const gate of gates) {
          expect(gate.clear).toBeGreaterThan(3.2);
          const target = relative(
            apron.at,
            apron.yaw,
            offset(hall.at, hall.yaw, gate.x, gate.z),
          );
          expect(aisle - target.z).toBeGreaterThan(6);
          const path = [
            [0, mouth + 3.5],
            [0, aisle],
            [target.x, aisle],
            [target.x, target.z + 0.05],
          ] as const;
          for (const wheel of [-0.85, 0.85]) {
            let last: number | undefined;
            for (let leg = 1; leg < path.length; leg++) {
              const a = path[leg - 1]!,
                b = path[leg]!;
              const n = Math.max(
                1,
                Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.2),
              );
              for (let t = 0; t <= n; t++) {
                const u = t / n;
                const p = offset(
                  apron.at,
                  apron.yaw,
                  a[0] + (b[0] - a[0]) * u + wheel,
                  a[1] + (b[1] - a[1]) * u,
                );
                const contact = grid.sample(p.x, p.z, 5.3);
                if (
                  !contact ||
                  contact.y < 5.06 ||
                  contact.y > 5.26 ||
                  (last !== undefined && Math.abs(last - contact.y) > 0.065)
                )
                  throw Error(
                    "broken service access " +
                      JSON.stringify({ leg, wheel, p, contact }),
                  );
                last = contact.y;
                samples++;
              }
            }
          }
        }
        expect(samples).toBeGreaterThan(350);
      }
    },
    60000,
  );
it("leaves American service and Russian residential stock alone; respects a residential override inside the service contour", async () => {
  const site = sites[0],
    base = map(site);
  const protectedPlot: VectorMap = {
    ...base,
    features: [
      ...base.features,
      {
        kind: "area",
        role: "context",
        priority: 12,
        id: "Householder",
        points: corners(site.at, site.yaw, 1.5, 2),
        context: { landUse: "residential" },
      },
    ],
  };
  for (const src of [
    map(site, "american"),
    map(site, "russia", "residential"),
    protectedPlot,
  ]) {
    const result = await openVectorGeneration(src).page({
      page: site.page,
      lod: 1,
      crop: crop(site),
    });
    expect(result.issues).toEqual([]);
    expect(result.instances.filter(fleet)).toEqual([]);
  }
}, 45000);
