import { strict as assert } from "node:assert";
import { it } from "vitest";
import {
  LIMITS, openVectorGeneration, owner, pageBounds, type Instance, type VectorMap, type XZ,
} from "@scenurgy/generation-pack";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { offset } from "../../../asset-packs/generation/urban/metric";

const p = (x: number, z: number) => ({ x, z });
function fixture(name: string) {
  const draw = russiaWorldExamples.find(e => e.name.endsWith("· " + name));
  assert.ok(draw);
  return draw.map;
}
const cases = [
  {
    name: "River town", page: p(-1, 0), purpose: "community",
    id: JSON.stringify(["streets", "River-town", "parcel", -1, 0, "e", 1]),
    formerFloorCount: 6,
  },
  {
    name: "Capital avenue", page: p(1, 0), purpose: "clinic",
    id: JSON.stringify(["streets", "Editor-Witness", "parcel", 1, 1, "n", 1]),
    formerFloorCount: 6,
  },
] as const;
const road = (i: Instance) => ["road", "junction", "bridge"].includes(i.classId);

async function view(world: ReturnType<typeof openVectorGeneration>, page: XZ, lod: 0 | 1 | 2) {
  const result = await world.page({ page, lod });
  assert.deepEqual(result.issues, []);
  const stamp = { page, lod, revision: 1, epoch: 1 };
  const bytes = packetBytes(readPacket({ result, stamp, elapsedMs: 0 }, stamp));
  assert.ok(bytes <= LIMITS.pageBytes);
  return result;
}

function program(i: Instance | undefined) {
  assert.ok(i);
  return { id: i.id, at: i.at, yaw: i.yaw, purpose: i.params?.purpose };
}

it("keeps a locally signed house of culture and clinic on existing streets at all native detail levels", async () => {
  for (const {name, page, purpose, id} of cases) {
    const world = openVectorGeneration(fixture(name));
    let original: ReturnType<typeof program> | undefined;
    for (const lod of [0, 1, 2] as const) {
      const r = await view(world, page, lod);
      const hall = r.instances.find(i => i.id === id);
      const access = r.instances.find(i => i.id === id + ":paving");
      assert.ok(hall && access && hall.meshes.reduce((n,m)=>n + m.indices.length,0) > 3000);
      assert.equal(hall.providerId, "buildings.commercial");
      assert.equal(hall.params?.purpose, purpose);
      assert.equal(hall.params?.signScript, "cyrillic");
      assert.ok(hall.meshes.some(m => m.surfaces?.some(s => s.part.includes(".sign.letter") && s.indexCount > 0)));
      const current = program(hall);
      if (original) assert.deepEqual(current, original);
      else original = current;
      const grid = new SurfaceGrid(pageBounds(page));
      const add = (items: readonly Instance[]) => {
        for (const i of items) if (road(i) || i.classId === "public-paving") {
          for (const mesh of i.meshes) for (const _ of grid.add(i, mesh)) { /* index native support */ }
        }
      };
      add(r.instances);
      const end = Number(access.params?.depth) / 2;
      const terminus = offset(access.at, access.yaw, 0, end + .95);
      const side = owner(terminus);
      if (side.x !== page.x || side.z !== page.z) add((await view(world, side, lod)).instances);
      for (const d of [-1, -.2, .14, .95]) {
        const at = offset(access.at, access.yaw, 0, end + d);
        const s = grid.sample(at.x, at.z, 5.23);
        assert.ok(s?.kind === "walk" && Math.abs(s.y - 5.23) <= .025, JSON.stringify({ id, lod, at, s }));
      }
    }
  }
}, 40_000);

it("keeps working, regional and explicit-level masks ahead of an optional district institution", async () => {
  const {name, page, id, purpose, formerFloorCount} = cases[0];
  const map = fixture(name);
  const r = await view(openVectorGeneration(map), page, 1);
  const i = r.instances.find(i => i.id === id);
  assert.ok(i);
  const centre = offset(i.at, i.yaw, 8.4, .22);
  const boundary = [[-.35,-.4],[.35,-.4],[.35,.4],[-.35,.4]].map(
    ([x,z]) => offset(centre, i.yaw, x ?? 0, z ?? 0),
  );
  const street = (items: readonly Instance[]) => items.filter(road).map(j => [j.id, j.at, j.yaw]);
  for (const context of [{ landUse: "service" }, { landUse: "industrial" }, { region: "american" }, { density: 0 }] as const) {
    const edit: VectorMap = {...map, features:[...map.features,
      {kind:"area", id:"Kept-yard", role:"context", points:boundary, priority:19, context},
    ]};
    const result = await view(openVectorGeneration(edit), page, 1);
    const j = result.instances.find(k => k.id === id);
    assert.notEqual(j?.params?.purpose, purpose);
    if (!("density" in context)) {
      assert.equal(j?.providerId, "russia.civic-commercial");
      assert.equal(j?.params?.floors, formerFloorCount);
    }
    assert.deepEqual(street(result.instances), street(r.instances));
  }
}, 35_000);

it("does not duplicate a centre in reverse page order or perturb the legacy market owner packet", async () => {
  const {name, page, id} = cases[1];
  const map = fixture(name), direct = await view(openVectorGeneration(map), page, 1);
  const other = openVectorGeneration({...map,features:[...map.features].reverse()});
  await view(other, p(page.x - 1, page.z), 1);
  const result = await view(other, page, 1);
  const programme = (items: readonly Instance[]) =>
    items.filter(i => i.id === id || i.params?.purpose === "community" || i.params?.purpose === "clinic").map(program);
  assert.deepEqual(programme(result.instances), programme(direct.instances));

  const old = fixture("Seeded market town"), legacyPage = p(1, 0), lod = 1;
  const present = await view(openVectorGeneration(old), legacyPage, lod);
  const stamp = { page: legacyPage, lod, revision: 1, epoch: 1 } as const;
  assert.ok(packetBytes(readPacket({ result:present,stamp,elapsedMs:0 },stamp)) < 8_600_000);
}, 25_000);
