import { expect, it } from "vitest";
import { openVectorGeneration, type Instance, type VectorMap } from "@scenurgy/generation-pack";
import { ResidentGround } from "../../../apps/client/games/drive/ground";
// eslint-disable-next-line no-restricted-imports -- use the real signed native lot frame.
import { address, offset, relative } from "../../../asset-packs/generation/urban/metric";

const specimens=[
  {seed:162,cost:.42,page:{x:0,z:-2},road:{x:0,z:-2},id:address("~auto:0:0:region","parcel",1,-1,"s",1)},
  {seed:273,cost:.26,page:{x:0,z:-1},road:{x:0,z:-2},id:address("~auto:0:0:region","parcel",0,-1,"e",1)},
] as const;

/** Actual native roof/eave and lawn triangles, not the planning box. */
function dimensions(origin:Instance,item:Instance){
  const p=relative(origin.at,origin.yaw,item.at);
  let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;
  for(const mesh of item.meshes)for(let k=0;k<mesh.positions.length;k+=3){
    const q=relative(origin.at,origin.yaw,offset(item.at,item.yaw,mesh.positions[k]!,mesh.positions[k+2]!));
    x0=Math.min(x0,q.x);z0=Math.min(z0,q.z);x1=Math.max(x1,q.x);z1=Math.max(z1,q.z);
  }
  return {x:p.x,z:p.z,x0,x1,z0,z1,width:x1-x0,depth:z1-z0};
}

it.each(specimens)("spreads the same native house stock around a bigger protected garden at $seed",async w=>{
  const {seed,cost,page,road,id}=w;
  const root=id+":long-residential-court:",lod=1;
  async function materialized(detail:number){
    const map:VectorMap={version:1,mode:"exterior",seed,features:[],context:{region:"russia",era:"modern",
      density:.71,cost,urbanDetail:detail,warmth:.46}};
    const gen=openVectorGeneration(map), batch=await gen.page({page,lod});
    const other=page.x===road.x&&page.z===road.z?batch:await gen.page({page:road,lod});
    expect(batch.issues).toEqual([]);expect(other.issues).toEqual([]);
    const all=[...new Map([...batch.instances,...other.instances].map(i=>[i.id,i])).values()];
    const find=(k:string)=>{
      const a=all.find(i=>i.id===root+k);
      if(!a)throw Error("Missing the actual signed court role "+k);
      return a;
    };
    const motor=find("parking"), low=find("bar-1"), high=find("bar1"),lawn=find("yard-lawn");
    const left=dimensions(motor,low),right=dimensions(motor,high),green=dimensions(motor,lawn);
    return {motor,low,high,lawn,green,left,right,find,
      facing:Math.min(left.z1,right.z1)-Math.max(left.z0,right.z0),
      span:Math.max(left.z1,right.z1)-Math.min(left.z0,right.z0),
      aisleGap:right.x0-left.x1,
      all};
  }
  // Ordinary gates stay live at lower optional greenery detail; changing
  // that setting cannot turn off vehicle or household support.
  const basic=await materialized(.78), broad=await materialized(.85);
  expect(basic.facing).toBeGreaterThan(13);
  expect(broad.facing).toBeLessThan(6.7);
  expect(broad.span-basic.span).toBeGreaterThan(8.5);
  expect(broad.aisleGap).toBeCloseTo(basic.aisleGap,4);
  expect(broad.green.width*broad.green.depth).toBeGreaterThan(basic.green.width*basic.green.depth+7.5);
  expect([broad.low.params,broad.high.params]).toEqual([basic.low.params,basic.high.params]);
  for(const bank of ["left","right"] as const){
    expect(broad[bank].width).toBeCloseTo(basic[bank].width,6);
    expect(broad[bank].depth).toBeCloseTo(basic[bank].depth,6);
  }
  for(const edge of ["path-1","path1","rear-walk","public-left","public-right"]){
    expect(broad.find(edge).at).toEqual(basic.find(edge).at);
    expect(broad.find(edge).meshes).toEqual(basic.find(edge).meshes);
  }
  expect(broad.motor.at).toEqual(basic.motor.at);
  expect(broad.motor.params?.bays).toBe(10);
  expect(broad.motor.meshes).toEqual(basic.motor.meshes);
  const resident=new ResidentGround({center:page,radius:1,instances:broad.all});
  const run=Number(broad.motor.params?.run), apron=Number(broad.motor.params?.apron);
  const p=(s:number,x:number)=>offset(broad.motor.at,broad.motor.yaw,x,(run-2.16-apron)/2-s);
  let contact=0;
  for(const bank of [-1,1]){
    for(let i=0;i<5;i++)for(const ax of [-1.4,1.4])for(const w of [-.88,.88]){
      const q=p(2.71+i*5.56+ax,bank*4.36+w),g=resident.sample(q.x,q.z,5.23);
      expect(g?.kind).toBe("road");contact++;
    }
    for(let s=-2.16-apron+.10;s<run+1.85;s+=.24){
      const q=p(s,bank*6.86),g=resident.sample(q.x,q.z,5.23);
      expect(g?.kind).toBe("walk");contact++;
    }
  }
  for(const key of ["yard-access","yard-play","yard-rest"]){
    const {at}=broad.find(key);
    expect(resident.sample(at.x,at.z,5.23)?.kind).toBe("walk");contact++;
  }
  console.log("ROOMY_ESTATE",JSON.stringify({seed,oldFacing:basic.facing,facing:broad.facing,
    oldSpan:basic.span,span:broad.span,oldLawn:basic.green.width*basic.green.depth,
    newLawn:broad.green.width*broad.green.depth,aisleGap:broad.aisleGap,contact}));
},45000);
