import { strict as assert } from "node:assert";
import { it } from "vitest";
import { openVectorGeneration,type VectorMap } from "@scenurgy/generation-pack";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { readPacket } from "../../../apps/client/generation/packet";
import type { Instance } from "../../../asset-packs/generation/contracts";
import { offset, relative } from "../../../asset-packs/generation/urban/metric";

const addresses=[
 {name:"Seeded panel estates",address:["~auto:0:0:region",1,-2,"s",1],role:"clinic",
  at:{x:182.9994449656983,z:-107.80332911033156,y:5.23},yaw:3.0178296487106517,
  page:{x:1,z:-1},streetEdge:20,originalArea:31*35.5},
 {name:"River town",address:["River-town",-1,2,"e",0],role:"community",
  at:{x:-152.26486090840783,z:183.0995603396701,y:5.23},yaw:1.240132358861199,
  page:{x:-2,z:1},streetEdge:19.5,originalArea:33.8108078777319*34.5},
] as const;
type Ward=(typeof addresses)[number];

function input(ward:Ward) {
  const map=russiaWorldExamples.find(e=>e.name.endsWith(ward.name))?.map;
  assert(map);
  return map;
}
const parcel=(ward:Ward)=>JSON.stringify(["streets",ward.address[0],"parcel",...ward.address.slice(1)]);
const extent=(ward:Ward)=>({min:{x:ward.at.x-26,z:ward.at.z-26},max:{x:ward.at.x+26,z:ward.at.z+26}});
const approximate=(a:number,b:number,d=.0001)=>Math.abs(a-b)<=d;

async function street(ward:Ward,map:VectorMap,lod:0|1|2) {
  const stamp={epoch:1,revision:1,page:ward.page,lod};
  const p=await openVectorGeneration(map).page({page:ward.page,lod,crop:extent(ward)});
  assert.deepEqual(p.issues,[]);
  readPacket({result:p,stamp,elapsedMs:0},stamp);
  const id=parcel(ward), stock=p.instances.filter(i=>i.id===id||i.id.startsWith(id+":"));
  const building=stock.find(i=>i.id===id);
  assert.equal(building?.params?.purpose,ward.role);
  assert.equal(building?.providerId,"buildings.commercial");
  assert.deepEqual(building?.at,ward.at);
  assert.equal(building?.yaw,ward.yaw);
  return {page:p,stock,roads:p.instances.filter(i=>i.classId==="road")};
}

for(const ward of addresses) it("fits native "+ward.role+" public rooms without narrowing the stair-free route",async()=>{
  const exact=input(ward);
  const lineage:unknown[]=[];
  for(const lod of [2,1,0] as const){
    const {page,stock,roads}=await street(ward,exact,lod);
    const spaces=stock.filter(i=>i.id.startsWith(parcel(ward)+":institution:"));
    assert(spaces.length>=6);
    const named=(part:string)=>spaces.find(i=>i.id.endsWith(":institution:"+part));
    const ground=spaces.filter(i=>i.classId==="public-paving");
    assert(named("foundation")&&named("sidewalk"));
    const area=ground.reduce((sum,i)=>sum+Number(i.params?.width)*Number(i.params?.depth),0);
    assert(ward.originalArea-area>70,JSON.stringify({area,old:ward.originalArea,lod}));
    const grid=new SurfaceGrid(page.bounds);
    for(const piece of [...roads,...ground])for(const mesh of piece.meshes)Array.from(grid.add(piece,mesh));
    // This traverses the two real joins, foundations and the actual road
    // sidewalk. Cropping, model size and roof detail cannot move a step-free
    // entrance, or let a prop become the effective walking surface.
    for(const x of [-1.12,0,1.12])for(let z=14.22;z<=ward.streetEdge+.10;z+=.14){
      const p=offset(ward.at,ward.yaw,x,z), s=grid.sample(p.x,p.z);
      assert(s&&s.kind==="walk"&&approximate(s.y,5.23,.0003),JSON.stringify({ward:ward.role,lod,x,z,s}));
    }
    const props=spaces.filter(i=>i.classId!=="public-paving");
    for(const f of props){
      assert.equal(f.at.y,5.23);
      const centre=relative(ward.at,ward.yaw,f.at).x, hand=centre>0?1:-1;
      assert(Math.abs(centre)>2);
      const delta=f.yaw-ward.yaw, c=Math.cos(delta), s=Math.sin(delta);
      for(const mesh of f.meshes)for(let i=0;i<mesh.positions.length;i+=3){
        const x=centre+c*Number(mesh.positions[i])+s*Number(mesh.positions[i+2]);
        assert(hand*x>=1.45,"A real roof/planter/seat blocked the cleared entrance lane");
      }
      // Native support at the asset's actual origin, not a nominal
      // height tag. The same slab is physically there across all tiers.
      const t=grid.sample(f.at.x,f.at.z);
      assert(t&&t.kind==="walk"&&approximate(t.y,f.at.y,.0003));
    }
    if(ward.role==="clinic"){
      const canopy=named("waiting-roof"), seat=named("clinic-seat"), rack=named("cycle-rack");
      assert(canopy?.classId==="shelter"&&seat?.classId==="bench"&&rack?.classId==="cycle-rack");
      const x=(i:Instance)=>relative(ward.at,ward.yaw,i.at).x;
      assert(Math.sign(x(canopy))===Math.sign(x(seat))&&Math.sign(x(canopy))!==Math.sign(x(rack)));
      assert(Math.abs(x(canopy)-x(seat))<1);
      assert(named("waiting-bay")&&named("cycle-bay")&&!named("event-board"));
    }else{
      assert(named("meeting-apron")&&named("event-board")?.params?.artwork==="festival"&&!named("waiting-roof"));
      assert.equal(props.filter(i=>i.classId==="bench").length,2);
      assert.equal(props.find(i=>i.classId==="advertising-board")?.params?.clearance,.7);
    }
    if(lod===1)console.log(JSON.stringify({role:ward.role,seed:exact.seed,slabArea:area,
      released:ward.originalArea-area,parts:spaces.length}));
    lineage.push(spaces.map(p=>[p.id,p.at,p.yaw,p.params?.width,p.params?.depth]));
  }
  assert.deepEqual(lineage[0],lineage[1]);
  assert.deepEqual(lineage[1],lineage[2]);
},60000);

it("keeps the original clinic and paving if an authored working strip bisects its outside approach",async()=>{
  const ward=addresses[0], map=input(ward);
  const outline=[
    offset(ward.at,ward.yaw,-8,17.1),offset(ward.at,ward.yaw,8,17.1),
    offset(ward.at,ward.yaw,8,17.42),offset(ward.at,ward.yaw,-8,17.42),
  ];
  const drawn:VectorMap={...map,features:[...map.features,{id:"Retained-municipal-strip",kind:"area",
    role:"context",priority:12,points:outline,context:{landUse:"service"}}]};
  const {stock}=await street(ward,drawn,1);
  assert(!stock.some(i=>i.id.includes(":institution:")));
  assert(stock.some(i=>i.id===parcel(ward)+":paving"));
},35000);
