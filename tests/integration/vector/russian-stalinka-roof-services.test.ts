import { createHash } from "node:crypto";
import { readFileSync,writeFileSync } from "node:fs";
import { createResolver, LIMITS, openVectorGeneration, type Instance, type Page } from "@scenurgy/generation-pack";
import { expect,it } from "vitest";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { packetBytes,readPacket } from "../../../apps/client/generation/packet";

const pair = [
  { key:[-1,0,"e",0], x:-7.62, z:39.65, floors:5, stacks:3 },
  { key:[-1,0,"e",1], x:-12.06, z:65.25, floors:4, stacks:2 },
] as const;
const stock101 = [{ key:[0,0,"n",1], x:76.65, z:34.89, floors:6, stacks:3 }] as const;
const target = (key: readonly (string|number)[]) => JSON.stringify(["streets","~auto:0:0:region","parcel",...key]);
const owner = {x:-1,z:0};
const old = process.env.ROOF_CATALOG_BEFORE === "1";
const output = process.env.ROOF_SIGNED_RESULT;
const baseline = process.env.ROOF_SIGNED_BASE;
const stackPattern = /^(street|corner|wing)\.roof\.stack(\d+)(\.cap)?$/;
const roofPattern = /^(street|corner|wing)\.roof\.(?:sheet|slope-?1|end-?1|deck)$/;
const roofOrRidge = /^(street|corner|wing)\.roof\.(?:sheet|slope-?1|end-?1|deck|ridge)$/;
type Surface = {part:string; tone:readonly number[]; verts:readonly number[]};

function collect(i:Instance, parts:(id:string)=>boolean) {
  const out:Surface[]=[];
  for (const m of i.meshes) for (const s of m.surfaces??[]) if (parts(s.part)) {
    const verts=[];
    for(let at=s.firstIndex;at<s.firstIndex+s.indexCount;at++) {
      const j=3*Number(m.indices[at]);
      verts.push(Number(m.positions[j]),Number(m.positions[j+1]),Number(m.positions[j+2]));
    }
    out.push({part:s.part,tone:m.color??[],verts});
  }
  return out;
}
const sha = (x:unknown) => createHash("sha256").update(JSON.stringify(x)).digest("hex");

/** Trace a vertical ray onto the section's actual installed weather
 * triangles. Vertical gable faces have no bearing area. Native projected
 * profiles are not reconstructed from params or inferred by shape name. */
function roofHeight(parts: readonly Surface[], x:number,z:number) {
  let y=-Infinity;
  for(const {verts:p} of parts) for(let i=0;i<p.length;i+=9) {
    const ax=Number(p[i]), az=Number(p[i+2]), ay=Number(p[i+1]);
    const ux=Number(p[i+3])-ax,uz=Number(p[i+5])-az,uy=Number(p[i+4])-ay;
    const vx=Number(p[i+6])-ax,vz=Number(p[i+8])-az,vy=Number(p[i+7])-ay;
    const d=ux*vz-uz*vx;
    if(Math.abs(d)<1e-9)continue;
    const a=((x-ax)*vz-(z-az)*vx)/d,b=(ux*(z-az)-uz*(x-ax))/d;
    if(a>=-1e-5&&b>=-1e-5&&a+b<=1+1e-5)y=Math.max(y,ay+a*uy+b*vy);
  }
  return y;
}
function extents(parts: readonly Surface[]) {
  const min:[number,number,number]=[Infinity,Infinity,Infinity];
  const max:[number,number,number]=[-Infinity,-Infinity,-Infinity];
  for(const {verts} of parts)for(let k=0;k<verts.length;k+=3)
    for(const d of [0,1,2] as const) {
      min[d]=Math.min(min[d],Number(verts[k+d]));
      max[d]=Math.max(max[d],Number(verts[k+d]));
    }
  return {min,max};
}

function geometry(i:Instance, desired:number) {
  const solids=collect(i,p=>stackPattern.test(p));
  const slopes=collect(i,p=>roofPattern.test(p));
  const roofs=Array.from(new Set(slopes.map(s=>s.part.split(".")[0])));
  expect(roofs).toContain("street");
  if(i.params?.corner!=="none") expect(roofs).toContain("corner");
  if(i.params?.corner!=="none"&&Number(i.params?.wingBays)>0) expect(roofs).toContain("wing");
  expect(i.params?.chimneys).toBe(desired);
  const layouts=[];
  const support={minimumPenetration:Infinity,minimumFreeRise:Infinity,minimumCapGap:Infinity};
  for(const key of roofs) {
    const section=slopes.filter(s=>s.part.startsWith(key+"."));
    const boxes=solids.filter(s=>s.part.startsWith(key+".")&&!s.part.endsWith(".cap"));
    const ids=Array.from(new Set(boxes.map(s=>s.part)));
    const hoodBounds=[];
    expect(ids).toHaveLength(desired);
    for(const id of ids) {
      const body=extents(boxes.filter(s=>s.part===id)), hood=extents(solids.filter(s=>s.part===id+".cap"));
      expect(Number.isFinite(hood.min[0])).toBe(true);
      const intervals=[0.02,0.5,0.98];
      for(const sx of intervals) for(const sz of intervals) {
        const x=body.min[0]+(body.max[0]-body.min[0])*sx;
        const z=body.min[2]+(body.max[2]-body.min[2])*sz;
        const y=roofHeight(section,x,z);
        expect(Number.isFinite(y)).toBe(true);
        // Bodies actually enter weather faces and remain above them.
        expect(y-body.min[1]).toBeGreaterThan(-0.002);
        expect(body.max[1]-y).toBeGreaterThan(0.45);
        support.minimumPenetration=Math.min(support.minimumPenetration,y-body.min[1]);
        support.minimumFreeRise=Math.min(support.minimumFreeRise,body.max[1]-y);
      }
      hoodBounds.push(hood);
    }
    hoodBounds.sort((a,b)=>a.min[0]-b.min[0]);
    for(let j=1;j<hoodBounds.length;j++) {
      const a=hoodBounds[j-1],b=hoodBounds[j];
      if(!a||!b)throw Error("Missing emitted cap");
      expect(b.min[0]-a.max[0]).toBeGreaterThan(0.23);
      support.minimumCapGap=Math.min(support.minimumCapGap,b.min[0]-a.max[0]);
    }
    layouts.push({key,stations:ids,hoodBounds});
  }
  return {layouts, support, shape:sha(solids.map(({part,verts})=>[part,verts])),
    rest:sha(collect(i,p=>!stackPattern.test(p))),
    roof:sha(collect(i,p=>roofOrRidge.test(p)).map(({part,verts})=>[part,verts])),
    paint:sha(slopes.map(({part,tone})=>[part,tone]))};
}
function town(seed:number,snow?:number) {
  const example=russiaWorldExamples.find(e=>e.map.seed===seed);
  if(!example)throw Error("Missing real Russian preset");
  return openVectorGeneration(snow===undefined?example.map:{...example.map,context:{...example.map.context,snow}});
}
async function tile(session:ReturnType<typeof town>,page:Page,lod:0|1|2) {
  const result=await session.page({page,lod});
  expect(result.issues).toEqual([]);
  const stamp={page,lod,epoch:1,revision:1};
  const bytes=packetBytes(readPacket({stamp,result,elapsedMs:0},stamp));
  expect(bytes).toBeLessThanOrEqual(LIMITS.pageBytes);
  const rows=result.instances;
  const routes=rows.filter(i=>["road","junction","public-paving","entry-apron"].includes(i.classId));
  const audit=createHash("sha256");
  for(const i of routes) {
    audit.update(JSON.stringify([i.id,i.at,i.yaw,i.params]));
    for(const m of i.meshes) {
      audit.update(m.part);
      for(const a of [m.positions,m.indices]) audit.update(new Uint8Array(a.buffer,a.byteOffset,a.byteLength));
    }
  }
  const contact=audit.digest("hex");
  return {rows,bytes,contact};
}

function check(x:Awaited<ReturnType<typeof tile>>,h:{key:readonly (number|string)[];x:number;z:number;floors:number;stacks:number}) {
  const i=x.rows.find(r=>r.id===target(h.key));
  if(!i)throw Error("Missing exact native Stalinka "+target(h.key));
  expect(i.providerId).toBe("russia.stalinka");
  expect(i.at.x).toBeCloseTo(h.x,2);
  expect(i.at.z).toBeCloseTo(h.z,2);
  expect(i.params?.floors).toBe(h.floors);
  const fit=geometry(i,old?3:h.stacks);
  const {chimneys,...params}=i.params??{};
  const windows=collect(i,p=>p.includes(".front")&&!p.includes(".roof"));
  expect(windows.length).toBeGreaterThan(0);
  return {id:i.id,at:i.at,yaw:i.yaw,params,chimneys,fit,meshes:i.meshes.length};
}

it("varies supported stack banks on the two real city leases in all native tiers", async()=>{
  const session=town(176);
  const tiers=[];
  for(const lod of [1,0,2] as const) {
    const p=await tile(session,owner,lod);
    const roofs=pair.map(c=>check(p,c));
    tiers.push({lod,roofs,contact:p.contact,bytes:p.bytes});
    if(!old)expect(roofs[0]?.fit.layouts[0]?.stations.length).not.toBe(roofs[1]?.fit.layouts[0]?.stations.length);
    console.log("StackSurvey",lod,p.bytes,roofs.map(r=>[r.id,r.chimneys,r.fit.layouts.map(q=>q.key),r.meshes]));
  }
  const made={tiers};
  if(baseline) {
    const before=JSON.parse(readFileSync(baseline,"utf8")) as typeof made;
    for(const [j,t] of tiers.entries()) {
      const prior=before.tiers[j];
      if(!prior)throw Error("Missing reference tier");
      expect(t.contact).toBe(prior.contact);
      expect(t.bytes).toBeLessThanOrEqual(prior.bytes*1.01);
      for(const [k,a] of t.roofs.entries()) {
        const b=prior.roofs[k];
        if(!b)throw Error("Missing reference lease");
        const clean=(v:typeof a)=>[v.id,v.at,v.yaw,v.params,v.fit.rest,v.fit.roof,v.fit.paint,v.meshes];
        expect(JSON.parse(JSON.stringify(clean(a)))).toEqual(clean(b));
        if(a.chimneys===b.chimneys)expect(a.fit.shape).toBe(b.fit.shape);
        else expect(a.fit.shape).not.toBe(b.fit.shape);
      }
    }
  }
  if(output)writeFileSync(output,JSON.stringify(made));
},24000);

it("does not re-roll groups in winter, in another seed or when the caller supplies the setting",async()=>{
  const reference=await tile(town(176),owner,1);
  const repeat=await tile(town(176),owner,1);
  const snow=await tile(town(176,1),owner,1);
  for(const h of pair) {
    const a=check(reference,h), b=check(repeat,h), c=check(snow,h);
    expect(a).toEqual(b);
    expect(c.at).toEqual(a.at);
    expect(c.yaw).toBe(a.yaw);
    expect(c.fit.layouts).toEqual(a.fit.layouts);
    expect(c.fit.shape).toBe(a.fit.shape);
    expect(c.fit.roof).toBe(a.fit.roof);
    expect(c.fit.paint).not.toBe(a.fit.paint);
    expect(c.fit.support).toEqual(a.fit.support);
    console.log("StackSurvey", "Mid/winter/repeat",a.id,a.fit.support,c.fit.support);
  }
  const other=await tile(town(101),{x:0,z:0},1);
  for(const h of stock101)check(other,h);

  const resolve=createResolver([],{domain:"exterior"});
  const demand={id:"manual-stock",seed:44,providerId:"russia.stalinka",classId:"apartment",lod:1 as const};
  const ru=await resolve({...demand,context:{region:"russia",density:.82},params:{floors:4}});
  expect(ru.asset?.params.chimneys).toBe(3);
  const pinned=await resolve({...demand,context:{region:"russia",density:.82},frontage:"private",
    maxWidth:35,maxDepth:26,params:{floors:4,chimneys:1}});
  expect(pinned.asset?.params.chimneys).toBe(1);
  const us=await resolve({...demand,context:{region:"american",density:.82},frontage:"private",
    maxWidth:35,maxDepth:26,params:{floors:4}});
  expect(us.asset?.params.chimneys).toBe(3);
  const closed=await resolve({...demand,context:{region:"russia",era:"medieval"}});
  expect(closed.issue).toBeDefined();
},28000);
