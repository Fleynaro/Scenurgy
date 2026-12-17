import { test } from "vitest";
import assert from "node:assert/strict";
import {
  openVectorGeneration,
  pageBounds,
  type Instance,
  type LandUse,
  type Lod,
  type VectorMap,
  type XZ,
} from "@scenurgy/generation-pack";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
// eslint-disable-next-line no-restricted-imports -- measure the actual native road and gate frames.
import {
  distance,
  offset,
  relative,
} from "../../../asset-packs/generation/urban/metric";

const point = (x: number, z: number): XZ => ({ x, z });
const example = russiaWorldExamples.find((e) =>
  e.name.endsWith("Tram service yard"),
);
assert(example);

/** Explicit city around both the working and residential neighbourhoods.
 * Retain the drawn river and original transport topology; this case
 * certifies interleaved frontage land use, not a tram turnout. */
function drawing(seed: number, landUse: LandUse): VectorMap {
  const sources = example!.map.features
    .filter((f) => !["Service-ground", "East-service-yard"].includes(f.id))
    .map((f) =>
      f.id === "Depot-banks" && f.kind === "area"
        ? {
            ...f,
            points: [
              point(-745, -662),
              point(-319, -758),
              point(1244, -713),
              point(1239, 461),
              point(777, 714),
              point(-614, 758),
            ],
          }
        : f,
    );
  return {
    ...example!.map,
    seed,
    features: [
      ...sources,
      {
        kind: "area",
        role: "district",
        id: "Industrial-inside",
        priority: 11,
        points: [
          point(723, -319),
          point(1105, -319),
          point(1105, 132),
          point(723, 132),
        ],
        context: { landUse, density: 0.67, urbanRelief: 0, industry: 0 },
      },
    ],
  };
}

function jambs(hall: Instance) {
  function edge(name: string) {
    const xyz: { x: number; y: number; z: number }[] = [];
    for (const mesh of hall.meshes)
      for (const s of mesh.surfaces ?? []) {
        if (!s.part.endsWith(".entry." + name)) continue;
        for (let j = s.firstIndex; j < s.firstIndex + s.indexCount; j++) {
          const k = 3 * Number(mesh.indices[j]);
          xyz.push({
            x: Number(mesh.positions[k]),
            y: Number(mesh.positions[k + 1]),
            z: Number(mesh.positions[k + 2]),
          });
        }
      }
    assert(xyz.length > 0, name + " not present on " + hall.id);
    return {
      min: Math.min(...xyz.map((v) => v.x)),
      max: Math.max(...xyz.map((v) => v.x)),
      top: Math.max(...xyz.map((v) => v.y)),
      front: Math.max(...xyz.map((v) => v.z)),
    };
  }
  return ["jambA", "jambB"].map(edge).sort((a, b) => a.min - b.min);
}
const isRoad = (i: Instance) =>
  i.classId === "road" || i.classId === "junction";
const isCompact = (i: Instance) => i.id.includes(":compact-workyard:");
const houses = (items: readonly Instance[], at: XZ) =>
  items.filter(
    (i) =>
      distance(i.at, at) < 68 && ["house", "apartment"].includes(i.classId),
  ).length;

function paths(
  hall: Instance,
  pad: Instance,
  roads: readonly Instance[],
  page: XZ,
) {
  const grid = new SurfaceGrid(pageBounds(page));
  for (const item of [pad, ...roads])
    for (const mesh of item.meshes)
      for (const _ of grid.add(item, mesh)) {
      }
  const [a, b] = jambs(hall);
  assert(a && b && b.min - a.max > 3.1 && Math.min(a.top, b.top) > 3.1);
  const target = relative(
    pad.at,
    pad.yaw,
    offset(hall.at, hall.yaw, (a.max + b.min) / 2, Math.max(a.front, b.front)),
  );
  const head = Number(pad.params?.bankFront) - Number(pad.params?.apron) / 2;
  assert(head - target.z > 6.2, "A van must fit before the gate");
  assert(
    Math.abs(target.x) < 0.02,
    "The compact gate must be centred on its vehicle approach",
  );
  const end = Number(pad.params?.depth) / 2;
  const mouth = offset(pad.at, pad.yaw, 0, end);
  let min = Infinity,
    max = 0;
  let samples = 0;
  for (const wheel of [-0.85, 0.85]) {
    let last: number | undefined;
    const steps = Math.ceil((end + 3 - target.z) / 0.15);
    for (let n = 0; n <= steps; n++) {
      const q = offset(
        pad.at,
        pad.yaw,
        target.x + wheel,
        end + 3 + ((target.z + 0.025 - end - 3) * n) / steps,
      );
      const s = grid.sample(q.x, q.z, 5.25);
      assert(
        s &&
          s.y >= 5.06 &&
          s.y <= 5.25 &&
          (last === undefined || Math.abs(last - s.y) < 0.055),
        JSON.stringify({
          hall: hall.id,
          n,
          wheel,
          q,
          s,
          last,
          target,
          head,
          end,
        }),
      );
      last = s.y;
      min = Math.min(min, s.y);
      max = Math.max(max, s.y);
      samples++;
    }
  }
  const fitted = roads.filter((r) =>
    r.meshes.some((m) =>
      m.surfaces?.some((s) => {
        if (!s.part.includes("drive-ramp")) return false;
        for (let k = s.firstIndex; k < s.firstIndex + s.indexCount; k++) {
          const v = 3 * Number(m.indices[k]);
          const near = offset(
            r.at,
            r.yaw,
            Number(m.positions[v]),
            Number(m.positions[v + 2]),
          );
          if (
            distance(near, mouth) < 1.905 &&
            Math.abs(Number(m.positions[v + 1]) + r.at.y - 5.23) < 0.002
          )
            return true;
        }
        return false;
      }),
    ),
  );
  assert.equal(
    fitted.length,
    1,
    "Need exactly one actual public kerb table for each hall",
  );
  return {
    id: hall.id,
    purpose: hall.params?.purpose,
    roof: hall.params?.roof,
    triangles: hall.meshes.reduce((sum, m) => sum + m.indices.length / 3, 0),
    gateWidth: b.min - a.max,
    clearance: head - target.z,
    samples,
    min,
    max,
  };
}

const sites = [
  {
    seed: 1467,
    page: point(7, -2),
    at: point(927, -204),
    purpose: ["warehouse", "warehouse"],
  },
  {
    seed: 30691,
    page: point(7, -1),
    at: point(950, -54),
    purpose: ["warehouse", "warehouse"],
  },
  {
    seed: 30691,
    page: point(8, -1),
    at: point(1042, -18),
    purpose: ["workshop"],
  },
] as const;
for (const site of sites)
  test(
    "builds separate compact industrial frontage on a real road, " +
      site.seed +
      "/" +
      site.page.x,
    async () => {
      const source = drawing(site.seed, "industrial");
      const crop = {
        min: point(site.at.x - 65, site.at.z - 65),
        max: point(site.at.x + 65, site.at.z + 65),
      };
      const original = await openVectorGeneration(
        drawing(site.seed, "residential"),
      ).page({ page: site.page, lod: 1, crop });
      assert.deepEqual(original.issues, []);
      assert(houses(original.instances, site.at) > 0);
      assert(!original.instances.some(isCompact));
      let stable: string[] | undefined;
      for (const lod of [1, 2, 0] as const satisfies readonly Lod[]) {
        const next = await openVectorGeneration(source).page({
          page: site.page,
          lod,
          crop,
        });
        assert.deepEqual(next.issues, []);
        const offers = next.instances.filter(isCompact);
        const halls = offers.filter((i) => i.classId === "industrial");
        assert.deepEqual(
          halls.map((i) => i.params?.purpose),
          site.purpose,
        );
        assert.equal(offers.length, halls.length * 2);
        assert(
          halls.every(
            (i) =>
              i.providerId === "buildings.industrial" &&
              i.context?.landUse === "industrial",
          ),
        );
        assert.equal(houses(next.instances, site.at), 0);
        if (lod === 1) {
          const roads = (items: readonly Instance[]) =>
            items.filter(isRoad).map((i) => [i.id, i.at, i.yaw]);
          assert.deepEqual(roads(next.instances), roads(original.instances));
        }
        const ids = offers.map((i) => i.id);
        if (stable) assert.deepEqual(ids, stable);
        else stable = ids;
        for (const hall of halls) {
          const pad = offers.find(
            (i) =>
              i.id === hall.id.slice(0, hall.id.lastIndexOf(":")) + ":approach",
          );
          assert(
            pad &&
              pad.providerId === "base.public-paving" &&
              pad.context?.landUse === "industrial",
          );
          const check = paths(
            hall,
            pad,
            next.instances.filter(isRoad),
            site.page,
          );
          assert(check.samples > 180 && check.min < 5.09 && check.max > 5.22);
        }
      }
    },
    30000,
  );
