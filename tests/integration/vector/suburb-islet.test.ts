import { expect, it } from "vitest";
import {
  createResolver,
  pageBounds,
  openVectorGeneration,
  type Instance,
} from "@scenurgy/generation-pack";
import { streets, frontages } from "@scenurgy/generation-pack/urban";
import { surfaceFor } from "@scenurgy/generation-pack/terrain";
import { LIMITS } from "@scenurgy/generation-pack/authoring";
import { readPacket, packetBytes, type Stamp } from "../../../apps/client/generation/packet";
import { urbanExamples } from "../../../apps/client/generation/urban-examples";

const island = (i: Instance) => i.params?.habitat === "island" || i.params?.habitat === "swale";

it("keeps low planting behind the transit verge off both tracks and through routes", async () => {
  const sample = urbanExamples.find((i) => i.name === "Market tram ring")?.map;
  if (!sample) throw Error("Missing tram survey");
  const map = { ...sample, seed: 1169 };
  const field = surfaceFor(map);
  const world = openVectorGeneration(map);
  const page = { x: -2, z: -1 };
  const stamp: Stamp = { page, lod: 0, epoch: 1, revision: 1 };
  const current = await world.page({ page, lod: stamp.lod });
  expect(current.issues).toEqual([]);
  expect(packetBytes(readPacket({ stamp, result: current, elapsedMs: 0 }, stamp))).toBeLessThan(
    LIMITS.pageBytes,
  );
  const sites = current.instances.filter(island);
  expect(sites.length).toBeGreaterThan(3);
  expect(sites.length).toBeLessThan(160);
  expect(new Set(sites.map((i) => i.meshes[0])).size).toBeLessThanOrEqual(2);
  const materials = new Set(sites.map((i) => i.meshes[0]?.surfaceMap?.rgba));
  expect(materials.size).toBe(1);
  const input = {
    map,
    page,
    lod: stamp.lod,
    bounds: pageBounds(page),
    resolve: createResolver(),
    contextAt: () => map.context ?? {},
    reservations: [],
  };
  const roads = streets(input, field);
  const claims = [
    ...roads.paved.map((r) => r.run.bounds),
    ...frontages(roads, input, field).map((p) => p.bounds),
  ];
  let ok = true;
  for (const s of sites) {
    const d = field.landscape.survey(s.at);
    expect(d.major).toBeLessThan(35);
    expect(d.road).toBeGreaterThan(6.5);
    // Use every real road claim (including connectors), not just the
    // artist's centreline, plus the whole of every nearby city parcel.
    expect(
      claims.some(
        (b) =>
          s.at.x + 3.84 > b.min.x &&
          s.at.x - 3.84 < b.max.x &&
          s.at.z + 3.84 > b.min.z &&
          s.at.z - 3.84 < b.max.z,
      ),
    ).toBe(false);
    if (d.major < 13) expect(s.params?.brush).toBe(false);
    expect(s.at.y).toBeCloseTo(field.groundAt(s.at), 4);
    expect(s.contact).toBeUndefined();
    for (const mesh of s.meshes) {
      for (let k = 1; k < mesh.positions.length; k += 3)
        if (Number(mesh.positions[k]) > 0.6) ok = false;
    }
  }
  expect(ok).toBe(true);
  const mid = await world.page({ page, lod: 1 });
  expect(mid.instances.filter(island).map((i) => i.id)).toEqual(sites.map((i) => i.id));
  expect((await world.page({ page, lod: 2 })).instances.some(island)).toBe(false);
  for (const change of [{ urbanDetail: 0 }, { snow: 1 }]) {
    const quiet = openVectorGeneration({ ...map, context: { ...map.context, ...change } });
    expect((await quiet.page({ page, lod: 1 })).instances.some(island)).toBe(false);
  }
}, 60000);
