import { strict as check } from "node:assert";
import { expect, it } from "vitest";
import { openVectorGeneration, type Instance, type VectorMap } from "@scenurgy/generation-pack";
import { SurfaceGrid } from "../../../apps/client/games/drive/surface";
// eslint-disable-next-line no-restricted-imports -- real rotated estate geometry in signed coordinates.
import { address, corners, offset, relative } from "../../../asset-packs/generation/urban/metric";

const cases=[
  {seed:162,cost:.42,page:{x:0,z:-2},id:address("~auto:0:0:region","parcel",1,-1,"s",1)},
  {seed:273,cost:.26,page:{x:0,z:-1},id:address("~auto:0:0:region","parcel",0,-1,"e",1)},
] as const;
const drawing=(f:typeof cases[number]):VectorMap=>({version:1,mode:"exterior",seed:f.seed,features:[],
  context:{region:"russia",era:"modern",density:.71,urbanDetail:.85,warmth:.46,cost:f.cost}});
const stock=(rows:readonly Instance[],id:string)=>{const entry=rows.find(i=>i.id===id);check.ok(entry,id);return entry;};

/** Actual native triangle envelope in the common parking chart, not `params.width`. */
function outline(item:Instance,pivot:Instance){
  const points=item.meshes.flatMap(m=>Array.from({length:m.positions.length/3},(_,i)=>
    relative(pivot.at,pivot.yaw,offset(item.at,item.yaw,Number(m.positions[i*3]),Number(m.positions[i*3+2])))));
  return {x0:Math.min(...points.map(p=>p.x)),x1:Math.max(...points.map(p=>p.x)),
    z0:Math.min(...points.map(p=>p.z)),z1:Math.max(...points.map(p=>p.z))};
}
const separated=(a:ReturnType<typeof outline>,b:ReturnType<typeof outline>,gap:number)=>
  a.x0>=b.x1+gap||a.x1<=b.x0-gap||a.z0>=b.z1+gap||a.z1<=b.z0-gap;

/** An independently intersected vertical segment must cross a real native leaf
 * face, not just its AABB or the planned nominal height. */
function groundedBuds(rows:readonly Instance[],prefix:string) {
  let supported=0;
  for(const item of rows.filter(i=>i.id.startsWith(prefix))){
    const leaves=item.meshes.find(m=>m.part==="estate-low-planting");
    const buds=item.meshes.find(m=>m.part==="estate-seasonal-buds");
    const stalks=item.meshes.find(m=>m.part==="estate-seasonal-stems");
    if(!buds){check.equal(stalks,undefined);continue;}
    check.ok(leaves&&stalks);
    check.equal(stalks.positions.length,buds.positions.length);
    check.equal(stalks.indices.length*2,buds.indices.length);
    for(let i=0;i<buds.positions.length;i+=15){
      const x=Number(buds.positions[i]),head=Number(buds.positions[i+1]),z=Number(buds.positions[i+2]);
      check.deepEqual(stalks.positions.slice(i,i+3),buds.positions.slice(i,i+3));
      const base:number=Number(stalks.positions[i+4]);
      for(let j=7;j<15;j+=3)check.equal(stalks.positions[i+j],base);
      const heights:number[]=[];
      for(let j=0;j<leaves.indices.length;j+=3){
        const corners3=Array.from(leaves.indices.slice(j,j+3),v=>
          [Number(leaves.positions[3*v]),Number(leaves.positions[3*v+1]),Number(leaves.positions[3*v+2])] as const);
        const [a,b,c]=corners3;check.ok(a&&b&&c);
        const area=(p:typeof a,q:typeof a)=>(p[0]-x)*(q[2]-z)-(p[2]-z)*(q[0]-x);
        const u=area(b,c),v=area(c,a),w=area(a,b),sum=u+v+w;
        if(Math.abs(sum)<1e-10||Math.min(u/sum,v/sum,w/sum)<-1e-7)continue;
        heights.push((u*a[1]+v*b[1]+w*c[1])/sum);
      }
      const canopy=Math.max(...heights);
      check.ok(canopy-base>=.0179&&canopy-base<=.0181,"stem foot must be embedded in the supported canopy");
      check.ok(head-canopy>=.0289&&head-canopy<=.0621,"petal fan and stalk must share a raised physical junction");
      supported++;
    }
  }
  return supported;
}

it.each(cases)("adds interrupted native beds without narrowing the installed stairs on $seed",async f=>{
  const world=openVectorGeneration(drawing(f)), group=f.id+":long-residential-court:", prefix=f.id+":estate-door-bed:";
  const top=await world.page({page:f.page,lod:0});check.deepEqual(top.issues,[]);
  const mid=await world.page({page:f.page,lod:1});check.deepEqual(mid.issues,[]);
  const far=await world.page({page:f.page,lod:2});check.deepEqual(far.issues,[]);
  const buds=[groundedBuds(top.instances,prefix),groundedBuds(mid.instances,prefix),groundedBuds(far.instances,prefix)];
  check.ok(buds[0]!>=8&&buds[1]!>=4&&buds[2]===0,JSON.stringify(buds));
  const deck=stock(top.instances,group+"parking"), beds=top.instances.filter(r=>r.id.startsWith(prefix));
  check.ok(beds.length>=3&&beds.length<=4,beds.map(b=>b.id).join(" | "));
  expect(beds.map(b=>[b.id,b.at,b.params])).toEqual(far.instances.filter(b=>b.id.startsWith(prefix)).map(b=>[b.id,b.at,b.params]));
  const apron=top.instances.filter(i=>i.id.startsWith(group)&&(["path","stair","base","parking","yard-access"].some(x=>i.id.slice(group.length).startsWith(x))));
  const feet=new SurfaceGrid({min:{x:-128,z:-384},max:{x:256,z:0}});
  for(const a of apron)for(const m of a.meshes)Array.from(feet.add(a,m));
  for(const a of beds){
    const s=outline(a,deck),st=Number(a.params?.width);
    check.ok(st>=.94&&st<1.6);
    check.ok(a.providerId==="generation:estate-door-bed"&&a.classId==="grass");
    check.ok(a.meshes.some(m=>m.material==="garden-soil")&&a.meshes.some(m=>m.part==="estate-low-planting"));
    for(const i of apron){
      const spacing=i.id.startsWith(group+"stair")?.49:.1;
      expect(separated(s,outline(i,deck),spacing),JSON.stringify({seed:f.seed,id:a.id,near:i.id,s,spacing})).toBe(true);
    }
  }
  let samples=0;
  for(const stair of apron.filter(i=>i.id.startsWith(group+"stair"))){
    const p=relative(deck.at,deck.yaw,stair.at),hand=Math.sign(p.x);
    const wall=stock(top.instances,group+"base"+String(hand));
    const path=stock(top.instances,group+"path"+String(hand));
    const a=relative(deck.at,deck.yaw,path.at),b=relative(deck.at,deck.yaw,wall.at);
    const end=b.x-hand*(Number(wall.params?.width)*.5-.07);
    for(const lane of [-.51,0,.51])for(let d=0;d<=Math.abs(end-a.x);d+=.05){
      const v=offset(deck.at,deck.yaw,a.x+hand*d,p.z+lane);
      check.equal(feet.sample(v.x,v.z,5.23)?.kind,"walk");samples++;
    }
  }
  check.ok(samples>550,`unexpectedly short native entry lanes: ${String(samples)}`);
  console.log("FRONTAGE_FIT",JSON.stringify({seed:f.seed,walk:samples,buds,beds:beds.map(b=>({at:b.at,width:b.params?.width,length:b.params?.depth,triangles:b.meshes.reduce((n,m)=>n+m.indices.length/3,0)}))}));
},40_000);

it("obeys a locally bare doorstep without changing the paired court or its circulation",async()=>{
  const f=cases[1],map=drawing(f),prefix=f.id+":estate-door-bed:",key=f.id+":long-residential-court:";
  const base=await openVectorGeneration(map).page({page:f.page,lod:1});
  const bed=base.instances.find(i=>i.id.startsWith(prefix));check.ok(bed);
  const quiet:VectorMap={...map,features:[{id:"keep-recess-bare",kind:"area",role:"context",context:{plantCover:0},
    points:corners(bed.at,bed.yaw,Number(bed.params?.width)+.08,Number(bed.params?.depth)+.08)}]};
  const next=await openVectorGeneration(quiet).page({page:f.page,lod:1});check.deepEqual(next.issues,[]);
  check.ok(!next.instances.some(i=>i.id===bed.id));
  check.ok(next.instances.some(i=>i.id.startsWith(prefix)));
  const sameRole=(rows:readonly Instance[])=>rows.filter(i=>i.id.startsWith(key)&&/:(bar|path|stair|parking)/.test(i.id))
    .map(i=>[i.id,i.params,i.at,i.yaw,i.meshes]);
  expect(sameRole(next.instances)).toEqual(sameRole(base.instances));
},35_000);
