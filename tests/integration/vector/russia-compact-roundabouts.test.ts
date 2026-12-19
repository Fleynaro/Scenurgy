import assert from "node:assert/strict";
import { it } from "vitest";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import type { Bounds, Instance, Lod, VectorMap, XZ } from "../../../asset-packs/generation/contracts";
import { owner, pageBounds } from "../../../asset-packs/generation/core/geometry";
import { openVectorGeneration } from "../../../asset-packs/generation/core/page";
import { prepareMap } from "../../../asset-packs/generation/core/prepare";
import { caveReservations, surfaceFor } from "../../../asset-packs/generation/terrain";
import { distance, offset } from "../../../asset-packs/generation/urban/metric";
import { streets } from "../../../asset-packs/generation/urban/network";

const key = (p: XZ) => p.x + ":" + p.z;
const fixtures = [
  { seed: 149, at: { x: -338.00457822554563, z: -7.740340443356235 }, owners: 2 },
  { seed: 162, at: { x: 263.50326924032396, z: -170.92087648459423 }, owners: 3 },
];
const request = (seed: number, roadWear?: number): VectorMap => ({
  version: 1, mode: "exterior", seed, features: [],
  context: { region: "russia", era: "modern", density: .71, urbanDetail: .85,
    ...(roadWear !== undefined && { roadWear }) },
});
const area = (p: XZ, r: number) => ({ min: offset(p,0,-r,-r), max: offset(p,0,r,r) });
const roadParts = (item: Instance, material: string) =>
  item.meshes.filter(m=>m.material===material).flatMap(mesh=>
    (mesh.surfaces??[]).filter(span=>span.indexCount>0).map(span=>span.part));

/** Query generation at the actual owner's grid and the three receiving
 * socket owners; an observer must not repair a gap with duplicate stock. */
function planned(map: VectorMap, at: XZ) {
  const { prepared } = prepareMap(map);
  assert(prepared);
  function survey(bounds: Bounds) {
    const native = prepared!.featuresFor(bounds);
    const surface = surfaceFor(native);
    return { map: native, bounds, surface, contextAt: prepared!.contextAt,
      reservations: caveReservations(native,surface),
      ...(prepared!.protectedLand && { protectedLand: prepared!.protectedLand }) };
  }
  function read(page: XZ) {
    const tile = survey(pageBounds(page));
    const result = streets({ ...tile, transitAt: survey, surveyAt: p => survey(pageBounds(owner(p))) },tile.surface);
    assert.deepEqual(result.issues,[]);
    return result.pieces;
  }
  const main = owner(at), pieces = read(main);
  const hub = pieces.find(p=>p.classId==="junction" && distance(p.at,at)<1e-6);
  assert(hub);
  const ports = hub.route.links.map(link=>{
    const socket=hub.route.nodes[link.to];
    assert(socket);
    const absolute=offset(hub.at,hub.yaw,socket.x,socket.z);
    const length=Math.hypot(socket.x,socket.z);
    const yaw=hub.yaw+Math.atan2(socket.x,socket.z);
    const road=pieces.filter(p=>p.classId==="road" &&
      p.route.nodes.some(n=>distance(offset(p.at,p.yaw,n.x,n.z),absolute)<1e-6));
    assert.equal(road.length,1,"one original through road must receive each surviving arm");
    const receiver=road[0]!;
    assert.equal(receiver.route.links[0]?.width,link.width);
    const page=owner(receiver.at);
    assert.deepEqual(read(page).find(p=>p.id===receiver.id),receiver);
    return { length, yaw, width:link.width, page, id:receiver.id };
  });
  return { main, hub, ports };
}

async function native(map: VectorMap, at: XZ, lod: Lod, owners: readonly XZ[]) {
  const page = openVectorGeneration(map), focus = owner(at);
  const order = [...new Map([focus,...owners].map(p=>[key(p),p])).values()];
  if (lod===2) order.reverse();
  const instances: Instance[]=[];
  for (const wanted of order) {
    const packet=await page.page({ page: wanted, lod, crop: area(at,39) });
    assert.deepEqual(packet.issues,[]);
    instances.push(...packet.instances);
  }
  assert.equal(new Set(instances.map(i=>i.id)).size,instances.length);
  return instances;
}

for (const witness of fixtures) {
  it("installs a physical compact three-way ring and connects six walk banks, seed "+witness.seed, async ()=>{
    const map=request(witness.seed), layout=planned(map,witness.at);
    assert.equal(layout.hub.route.nodes[0]?.roundaboutRadius,4.5);
    assert.equal(layout.hub.route.nodes[0]?.roundaboutAnnular,true);
    assert.equal(layout.ports.length,3);
    assert.equal(new Set([layout.main,...layout.ports.map(p=>p.page)].map(key)).size,witness.owners);
    const x0=Math.floor(witness.at.x/8)*8-32,z0=Math.floor(witness.at.z/8)*8-32;
    const bounds={ min:{x:x0,z:z0}, max:{x:x0+72,z:z0+72} };
    for (const lod of [0,2] as const) {
      const items=await native(map,witness.at,lod,layout.ports.map(p=>p.page));
      const hub=items.find(i=>i.id===layout.hub.id);
      assert(hub);
      assert.equal(hub.params?.junctionKind,"roundabout");
      assert.equal(hub.params?.roundaboutStyle,"annular");
      assert.equal(hub.params?.exits,3);
      assert.equal(hub.params?.joins,9); // one carriageway and two walk sockets per arm
      assert.equal(hub.params?.circulationLanes,1);
      const ports=layout.ports.map(p=>{
        const road=items.find(i=>i.id===p.id); assert(road);
        const lanes=new Set(roadParts(road,"routes:road").filter(p=>/\.lane\.[01]$/.test(p)));
        assert.equal(lanes.size,2,"both traffic lanes must remain on the receiving approach");
        return road;
      });
      const motor=new SurfaceGrid(bounds), walk=new SurfaceGrid(bounds);
      for (const i of [hub,...ports]) for (const mesh of i.meshes) {
        for (const _ of walk.add(i,mesh)) void _;
        if (mesh.material==="routes:road") for (const _ of motor.add(i,mesh)) void _;
      }
      assert.equal(motor.sample(hub.at.x,hub.at.z),undefined);
      assert((walk.sample(hub.at.x,hub.at.z)?.y??0)>hub.at.y+.30);
      for (let angle=0; angle<360; angle+=2)
        for (const r of [4.74,5.4,6.8,8.2,8.65]) {
          const p=offset(hub.at,angle*Math.PI/180,0,r);
          assert.equal(motor.sample(p.x,p.z)?.kind,"road");
        }
      for (const { yaw, length } of layout.ports) {
        assert(Math.abs(length-15.2)<1e-6);
        for (const x of [-2.35,-1.05,1.05,2.35])
          for (let s=8.87;s<length+1.9;s+=.0625) {
            const p=offset(hub.at,yaw,x,s);
            const q=motor.sample(p.x,p.z);
            assert(q?.kind==="road" && Math.abs(q.y-hub.at.y)<.003);
          }
        for (const side of [-1,1])
          for (let s=length - .62; s<length + .9; s+=.042) {
            const p=offset(hub.at,yaw,side*4.35,s);
            assert.equal(walk.sample(p.x,p.z)?.kind,"walk");
          }
        // One complete zebra, not a paint-only bridge across a 15 cm kerb.
        let last:number|undefined;
        for (let x=-4.3;x<=4.3;x+=.045) {
          const p=offset(hub.at,yaw,x,13.65), next=walk.sample(p.x,p.z);
          assert(next && (next.kind==="walk" || next.kind==="road"));
          assert(last===undefined||Math.abs(next.y-last)<.012);
          last=next.y;
        }
      }
      const stripes=roadParts(hub,"routes:paint").filter(p=>p.includes(".crossing.")&&p.includes(".stripe."));
      assert.equal(new Set(stripes.map(p=>p.split(".crossing.")[0])).size,3);
      assert.equal(items.filter(i=>i.classId==="traffic-sign"&&i.params?.symbol==="yield"&&
        [1,2,3].some(s=>i.id===JSON.stringify(["streets",hub.id,"indication",s]))).length,3);
      const ordered=layout.ports.map(p=>(p.yaw+4*Math.PI)%(2*Math.PI)).sort((a,b)=>a-b);
      const wide=ordered.map((lower,i)=>({lower,arc:(ordered[i+1]??ordered[0]!+2*Math.PI)-lower}))
        .sort((a,b)=>b.arc-a.arc)[0]!;
      for(const t of [.28,.39,.5,.61,.72]){
        const yaw=wide.lower+wide.arc*t;
        const curve=offset(hub.at,yaw,0,8.72), bank=offset(hub.at,yaw,0,9.36), absent=offset(hub.at,yaw,0,13.75);
        assert.equal(motor.sample(curve.x,curve.z)?.kind,"road");
        assert.equal(motor.sample(bank.x,bank.z),undefined);
        assert.equal(walk.sample(bank.x,bank.z)?.kind,"walk");
        assert.equal(motor.sample(absent.x,absent.z),undefined,"no invented fourth approach or rectangular fan");
      }
    }
  },90_000);
}

it("retains the ordinary three-arm junction when a signed local appearance policy excludes the optional stock",async()=>{
  const map=request(149,.21), at=fixtures[0]!.at;
  const ordinary=planned(map,at), changed=planned(request(149),at);
  assert.equal(ordinary.ports.length,3);
  assert.equal(ordinary.hub.route.nodes[0]?.roundaboutRadius,undefined);
  assert.deepEqual(ordinary.hub.route.links.map(l=>l.width),changed.hub.route.links.map(l=>l.width));
  assert.deepEqual(ordinary.hub.at,changed.hub.at);
  const items=await native(map,at,2,ordinary.ports.map(p=>p.page));
  const hub=items.find(p=>p.id===ordinary.hub.id); assert(hub);
  assert.notEqual(hub.params?.junctionKind,"roundabout");
  assert.equal(roadParts(hub,"routes:roundisland").length,0);
  assert(ordinary.ports.every(p=>items.some(i=>i.id===p.id)));
},60_000);

it("keeps the original four-arm radius and all 12 socket partners on existing fitted stock",async()=>{
  const map=request(121),at={x:-101.6636683903942,z:-351.09252946923766};
  const layout=planned(map,at);
  assert.equal(layout.hub.route.nodes[0]?.roundaboutRadius,5.2);
  assert.equal(layout.ports.length,4);
  const items=await native(map,at,2,layout.ports.map(p=>p.page));
  const hub=items.find(i=>i.id===layout.hub.id); assert(hub);
  assert.equal(hub.params?.joins,12);
  assert.equal(hub.params?.roundaboutStyle,"annular");
  assert(layout.ports.every(p=>items.some(i=>i.id===p.id)));
},60_000);

