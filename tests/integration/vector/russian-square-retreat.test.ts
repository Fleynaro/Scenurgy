import { strict as check } from "node:assert";
import { it } from "vitest";
import { LIMITS, openVectorGeneration, owner, type Instance, type VectorMap, type XZ } from "@scenurgy/generation-pack";
import { relative } from "@scenurgy/generation-pack/urban";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
const capital = russiaWorldExamples.find(x => x.name.endsWith("Capital avenue"))?.map;
check.ok(capital);
const fixtures = [
  { seed: 138, page: { x: 1, z: -1 }, other: { x: 1, z: 0 }, side: 1, row: "w", block: 2, lot: 0, bays: 1 },
  { seed: 267, page: { x: 1, z: 0 }, other: { x: 1, z: -1 }, side: -1, row: "s", block: 2, lot: 1, bays: 2 },
] as const;

/** @param i - The native asset's real pivot and yaw. @param x - Lateral
 * coordinates in metres (local right). @param z - Metres toward its street.
 * @returns World-space horizontal coordinates for physical probes. */
function world(i: Instance, x: number, z: number): XZ {
  return { x: i.at.x + Math.cos(i.yaw)*x + Math.sin(i.yaw)*z,
    z: i.at.z - Math.sin(i.yaw)*x + Math.cos(i.yaw)*z };
}

/** @param map - Original drawing with a surveyed square.
 * @param roof - Installed hall, used only to place a narrow alternate area.
 * @returns A policy overlay across the path, beyond the original planting. */
function noRetreat(map: VectorMap, roof: Instance): VectorMap {
  return { ...map, features: [...map.features, { id:"Quiet-entry-strip",kind:"area",role:"context",priority:4,
    context:{urbanDetail:0},points:[world(roof,-2.5,5.88),world(roof,2.5,5.88),world(roof,2.5,6.12),world(roof,-2.5,6.12)] }] };
}

for (const fixture of fixtures) it("walks from the actual side sidewalk through an independently shaped shade hall, seed " + String(fixture.seed), async () => {
  const { page, other, side, row, block, lot, bays, seed } = fixture;
  const id = JSON.stringify(["streets", "Editor-Witness", "parcel", block, 0, row, lot]);
  const map = { ...capital, seed };
  const normal = openVectorGeneration(map);
  const mid = await normal.page({ page, lod: 1 });
  const installed = mid.instances.find(v => v.id === id + ":square-retreat:trellis");
  check.ok(installed,"Missing initial shade hall");
  const original = await openVectorGeneration(noRetreat(map,installed)).page({ page,lod:1 });
  check.deepEqual(original.issues, []);
  const fountain = original.instances.find(v => v.id === id + ":garden:0:destination");
  check.ok(fountain && fountain.classId === "fountain");
  const anchors: unknown[] = [];
  for (const lod of [2,1,0] as const) {
    const neighbour = await normal.page({ page: other, lod });
    const result = await normal.page({ page, lod });
    check.deepEqual(result.issues, []);
    check.deepEqual(neighbour.issues, []);
    const pad = result.instances.find(v => v.id === id + ":paving");
    const rooms = result.instances.filter(v => v.id.startsWith(id + ":square-retreat:"));
    const roof = rooms.find(v => v.classId === "pergola");
    const seats = rooms.filter(v => v.classId === "bench");
    const link = [...result.instances,...neighbour.instances].find(v => v.id === id + ":return:" + String(side));
    check.ok(pad && roof && link);
    check.equal(pad.params?.squareAccess,true);
    check.deepEqual([roof.at, roof.yaw], [fountain.at, fountain.yaw]);
    check.equal(roof.params?.bays,bays); check.equal(seats.length,bays);
    check.ok(rooms.every(v => owner(v.at).x===page.x && owner(v.at).z===page.z));
    check.ok(!result.instances.some(v => v.id === fountain.id));
    check.ok(!neighbour.instances.some(v => v.id.startsWith(id + ":square-retreat:")));
    const stamp = { page, lod, epoch: 1, revision: 1 };
    check.ok(packetBytes(readPacket({ stamp, result, elapsedMs: 0 },stamp)) < LIMITS.pageBytes);
    // Include neighbouring owner meshes; at these oblique sites the exit
    // and timber hall are deliberately allowed to have different owners.
    const min = { x: Math.min(result.bounds.min.x,neighbour.bounds.min.x), z: Math.min(result.bounds.min.z,neighbour.bounds.min.z) };
    const extent = Math.max(Math.max(result.bounds.max.x,neighbour.bounds.max.x)-min.x,
      Math.max(result.bounds.max.z,neighbour.bounds.max.z)-min.z);
    const access = new SurfaceGrid({ min,max:{x:min.x+extent,z:min.z+extent} });
    for (const item of [...result.instances, ...neighbour.instances])
      if (item.classId === "road" || item.classId === "junction" || item.classId === "public-paving")
        for (const m of item.meshes) Array.from(access.add(item, m));
    const touch = (x: number,z: number) => {
      const p=world(roof,x,z), sample=access.sample(p.x,p.z,5.23);
      check.ok(sample?.kind === "walk" && Math.abs(sample.y-5.23)<.023, JSON.stringify({seed,lod,x,z,p,sample}));
    };
    const exit = relative(roof.at,roof.yaw,link.at), exitWidth = Number(link.params?.width);
    for (const z of [-.5,0,.5])
      for (let n=0;n<=120;n++) touch((exit.x+side*(exitWidth/2+.24))*n/120, exit.z+z);
    for (const x of [-.52,0,.52])
      for (let n=0;n<=100;n++) touch(x, exit.z - (exit.z+4.4)*n/100);
    // All indexed collision-level vertices stay outside the 2.2 m aisle;
    // at least one actual contact foot must rest on the slab per object.
    for (const item of rooms) {
      let feet = 0;
      for (const mesh of item.meshes) for (const vertex of mesh.indices) {
        const v=3*vertex, y=item.at.y+Number(mesh.positions[v+1]);
        const p=world(item,Number(mesh.positions[v]),Number(mesh.positions[v+2]));
        if (y<7.15) check.ok(Math.abs(relative(roof.at,roof.yaw,p).x)>1.1);
        if (Math.abs(y-5.23)<.003) {
          check.ok(Math.abs((access.sample(p.x,p.z,5.23)?.y ?? 0)-5.23)<.023);feet++;
        }
      }
      check.ok(feet>0);
    }
    anchors.push(rooms.map(s => [s.id,s.params?.span,s.at,s.yaw]));
    if (lod===1) {
      const originalPad = original.instances.find(v => v.id === pad.id);
      check.ok(originalPad);
      check.deepEqual([pad.at,pad.yaw,pad.params.width,pad.params.depth,pad.params.rise],
        [originalPad.at,originalPad.yaw,originalPad.params?.width,originalPad.params?.depth,originalPad.params?.rise]);
      check.equal(originalPad.params?.squareAccess,undefined);
      const plant = (v:Instance) => v.id.startsWith(id + ":garden:") && v.classId === "tree";
      const marks = (v:Instance) => [v.id,v.at,v.yaw,v.providerId];
      check.deepEqual(result.instances.filter(plant).map(marks),original.instances.filter(plant).map(marks));
    }
  }
  check.deepEqual(anchors[0],anchors[1]);check.deepEqual(anchors[0],anchors[2]);
},40_000);
