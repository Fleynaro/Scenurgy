import { strict as check } from "node:assert";
import { it } from "vitest";
import { openVectorGeneration, type Instance, type VectorMap, type XZ } from "@scenurgy/generation-pack";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
import { ResidentGround } from "../../../apps/client/games/drive/ground";
// eslint-disable-next-line no-restricted-imports -- original signed parcel IDs and native local frames.
import { address, offset, relative } from "../../../asset-packs/generation/urban/metric";

const page=(x:number,z:number)=>({x,z});
const target=[
 {seed:162,cost:.42,page:page(0,-2),receiver:page(0,-2),id:address("~auto:0:0:region","parcel",1,-1,"s",1),painted:true},
 {seed:273,cost:.26,page:page(0,-1),receiver:page(0,-2),id:address("~auto:0:0:region","parcel",0,-1,"e",1),painted:false},
] as const;
const ambient={region:"russia",era:"modern",density:.71,urbanDetail:.85,warmth:.46} as const;
for(const f of target)it("publishes the whole drivable and walkable yard on "+String(f.seed),async()=>{
  const drawing:VectorMap={version:1,mode:"exterior",seed:f.seed,context:{...ambient,cost:f.cost},features:[]};
  const key=f.id+":long-residential-court:";
  const get=(r:readonly Instance[],name:string)=>{
    const inst=r.find(i=>i.id===key+name);
    check.ok(inst,"missing "+name);
    return inst;
  };
  const world=openVectorGeneration(drawing);
  for(const lod of [2,1,0] as const){
    const r=await world.page({page:f.page,lod});
    check.deepEqual(r.issues,[],JSON.stringify(r.issues));
    const deck=get(r.instances,"parking"), walk=get(r.instances,"path-1"), entry=get(r.instances,"yard-access");
    const play=get(r.instances,"yard-play"), bench=get(r.instances,"yard-seat"), lawn=get(r.instances,"yard-lawn");
    const sandbox=r.instances.find(i=>i.id===key+"yard-sand"), activity=get(r.instances,"yard-activity");
    const rest=get(r.instances,"yard-rest"), shrub=get(r.instances,"yard-planted-edge");
    check.equal(deck.params?.bays,10);
    if(lod===1)check.equal(deck.parking?.placed,10);
    check.equal(Number(entry.params?.depth).toFixed(2),"1.94");
    check.ok(play.meshes.some(m=>m.stock==="rubber"));
    check.ok(lawn.meshes.some(m=>m.material==="garden-soil"));
    check.equal(bench.classId,"bench");check.equal(shrub.classId,"planter");
    check.equal(activity.classId,f.seed===162?"play-slide":"climbing-frame");
    check.equal(!!sandbox,f.seed===273);
    check.ok(!r.instances.some(i=>i.id.startsWith(key)&&["vehicle","automobile","animal","person","human"].includes(i.classId)));
    if(lod===1)check.equal(deck.meshes.some(m=>m.part==="estate-stall-lines"),f.painted);
    const receiving=f.page.z!==f.receiver.z?await world.page({page:f.receiver,lod}):r;
    check.deepEqual(receiving.issues,[]);
    const rows=[...new Map([...r.instances,...receiving.instances].map(i=>[i.id,i])).values()];
    const ground=new ResidentGround({center:f.page,radius:1,instances:rows});
    const stair=get(r.instances,"stair-1.0");
    const local=(i:Instance)=>relative(walk.at,walk.yaw,i.at);
    const s=local(stair), e=local(entry), path=local(play);
    check.ok(s.x<0&&e.x<0&&path.x<e.x); // same protected flank, never across motor court
    const grid=new SurfaceGrid({min:{x:-128,z:-384},max:{x:256,z:0}});
    for(const i of [stair,walk,entry,play,rest])for(const mesh of i.meshes)Array.from(grid.add(i,mesh));
    const adult=local(rest), width=Number(rest.params?.width);
    const points=[{x:s.x,z:s.z},{x:0,z:s.z},{x:0,z:e.z},{x:e.x,z:e.z},
      {x:path.x,z:e.z},{x:adult.x+width/2-.38,z:adult.z}];
    let count=0;
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i];
      check.ok(a&&b);
      const dist=Math.hypot(a.x-b.x,a.z-b.z);
      for(let j=0;j<=Math.ceil(dist/.06);j++){
        const t=Math.min(1,j*.06/dist),p=offset(walk.at,walk.yaw,a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t);
        const hit=grid.sample(p.x,p.z,5.23), physical=ground.sample(p.x,p.z,5.23);
        check.ok(hit?.kind==="walk"&&Math.abs(hit.y-5.23)<.011&&physical?.kind==="walk",
          JSON.stringify({seed:f.seed,lod,i,p,hit,physical}));
        count++;
      }
    }
    const p=(s:number,x:number):XZ=>offset(deck.at,deck.yaw,x,(Number(deck.params?.run)-2.16-Number(deck.params?.apron))/2-s);
    for(const hand of [-1,1])for(let n=0;n<5;n++){
      const q=p(2.71+n*5.56,hand*4.36);
      check.equal(ground.sample(q.x,q.z,5.23)?.kind,"road");
    }
    const livingArea=Number(lawn.params?.width)*Number(lawn.params?.depth);
    check.ok(livingArea>=11&&livingArea<=13,`unexpected lawn area: ${String(livingArea)}`);
    check.ok(count>=500,`unexpectedly short protected route: ${String(count)} samples`);
    const triangles=r.instances.filter(i=>i.id.startsWith(key+"yard-"))
      .reduce((sum,i)=>sum+i.meshes.reduce((n,m)=>n+m.indices.length/3,0),0);
    check.ok(triangles>0&&triangles<=([12_000,7_000,3_100] as const)[lod],`yard LOD ${String(lod)}: ${String(triangles)} triangles`);
  }
},70_000);

// Leave the street and all existing motor-court contacts eligible. This
// ordinary editor override only reserves a small patch inside the admissible
// child pad; the alternative flank is too narrow for the complete programme.
it("preserves the former full courtyard when only the play flank is unavailable",async()=>{
  const f=target[0];
  const drawing:VectorMap={version:1,mode:"exterior",seed:f.seed,context:{...ambient,cost:f.cost},features:[{
    id:"keep-quiet-soil-by-the-house",kind:"area",role:"context",context:{urbanDetail:.72},
    points:[{x:79.74,z:-152.91},{x:80.82,z:-152.91},{x:80.82,z:-151.83},{x:79.74,z:-151.83}],
  }]};
  const result=await openVectorGeneration(drawing).page({page:f.page,lod:1});
  check.deepEqual(result.issues,[]);
  check.ok(!result.instances.some(i=>i.id.startsWith(f.id+":long-residential-court:")),
    "no asphalt, bank cut or quarter building can survive without playable shared land");
  const old=result.instances.filter(i=>i.id.startsWith(f.id+":inward-block:"));
  check.equal(old.filter(i=>i.classId==="apartment").length,3);
  check.equal(old.filter(i=>i.classId==="entry-path-light").length,2);
  check.ok(old.some(i=>i.id.endsWith(":pocket:walk")&&i.params?.depth===2));
},35_000);
