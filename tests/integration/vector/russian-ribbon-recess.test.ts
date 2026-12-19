import { createHash } from "node:crypto";
import { createResolver, LIMITS, openVectorGeneration, owner, type Instance, type VectorMap, type XZ } from "@scenurgy/generation-pack";
import { relative, routeProviders } from "@scenurgy/generation-pack/urban";
import { expect, it } from "vitest";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";

const lod = 1;
const page = { x: -2, z: -1 };
const street = JSON.stringify(["streets","Station-street",1]);
const course = JSON.stringify(["streets",street,"-200838744:-43933317","-209688575:-16065763"]);
const address = JSON.stringify(["streets","River-town","ribbon-pocket",course,-1,0]);
const site = russiaWorldExamples.find(({map})=>map.seed===23041 && map.context?.winter===1)?.map;
if (!site) throw Error("Missing ordinary winter city preset");
const winter = site;

const isPocket = (i: Instance) => i.id.includes('"ribbon-pocket"');
const stable = new Set(["road","junction","bridge","apartment","house","commercial","church","street-light","bench",
  "entry-path-light","waiting-stop","climbing-frame","swing","fence","public-paving"]);
function legacySignature(items: readonly Instance[]) {
  const kept=items.filter(i=>!isPocket(i) && stable.has(i.classId));
  const hash=createHash("sha256");
  for (const i of kept) {
    hash.update(JSON.stringify([i.id,i.providerId,i.at,i.yaw,i.context,i.params]));
    for (const m of i.meshes) {
      hash.update(JSON.stringify([m.part,m.stock,m.material,m.color,m.emission,m.surfaces]));
      for (const data of [m.positions,m.indices,m.normals,m.colors,m.surfaceMap?.uv,m.surfaceMap?.rgba])
        if (data) hash.update(Buffer.from(data.buffer,data.byteOffset,data.byteLength));
    }
  }
  return { kept:kept.length, digest:hash.digest("hex") };
}

function at(ref: Instance, x: number, z: number) {
  const c=Math.cos(ref.yaw),s=Math.sin(ref.yaw);
  return {x:ref.at.x+c*x+s*z,z:ref.at.z-s*x+c*z};
}

/** Native top ray. Test the actual indexed support, not a planned rectangle
 * or visible road width alone; side faces never pass as walkable. */
function support(p: XZ, lots: readonly Instance[]) {
  let best = -Infinity;
  for (const lot of lots) {
    const {x,z}=relative(lot.at,lot.yaw,p);
    for (const mesh of lot.meshes) for (let n=0; n<mesh.indices.length; n+=3) {
      const [a,b,c]=[Number(mesh.indices[n])*3,Number(mesh.indices[n+1])*3,Number(mesh.indices[n+2])*3];
      const ax=Number(mesh.positions[a]),az=Number(mesh.positions[a+2]);
      const dx=x-ax,dz=z-az,ux=Number(mesh.positions[b])-ax,uz=Number(mesh.positions[b+2])-az,
        vx=Number(mesh.positions[c])-ax,vz=Number(mesh.positions[c+2])-az;
      const den=ux*vz-uz*vx;
      if (Math.abs(den)<1e-9) continue;
      const v=(dx*vz-dz*vx)/den,w=(ux*dz-uz*dx)/den,u=1-v-w;
      if (Math.min(u,v,w)<-1e-6) continue;
      const y=lot.at.y+u*Number(mesh.positions[a+1])+v*Number(mesh.positions[b+1])+w*Number(mesh.positions[c+1]);
      best=Math.max(best,y);
    }
  }
  return best;
}

function footprint(i: Instance, frame: Instance) {
  let x0=Infinity, x1=-Infinity, z0=Infinity, z1=-Infinity;
  for(const m of i.meshes) for(let k=0;k<m.positions.length;k+=3){
    const p=relative(frame.at,frame.yaw,at(i,Number(m.positions[k]),Number(m.positions[k+2])));
    x0=Math.min(x0,p.x); x1=Math.max(x1,p.x); z0=Math.min(z0,p.z); z1=Math.max(z1,p.z);
  }
  return {x0,x1,z0,z1};
}

it("gives the actual skipped Russian frontage one flush recessed stop without moving its street",async ()=>{
  const stamp={page,lod,revision:1,epoch:1} as const;
  const result=await openVectorGeneration(winter).page({page,lod});
  expect(result.issues).toEqual([]);
  const bytes=packetBytes(readPacket({result,stamp,elapsedMs:0},stamp));
  expect(bytes).toBeLessThanOrEqual(LIMITS.pageBytes);
  const legacy=legacySignature(result.instances);
  // Independent exact 1fbe770 SHA from the original native winter run:
  // roads, houses, paving, seats, park stock and their PBR/index arrays.
  expect(legacy).toEqual({kept:35,digest:"4433fca5a2b9d2b83986bbafd61f39fae97446ff9f0b49efd74f0bb1a4de7b94"});
  console.log("RibbonRecessDigest",JSON.stringify({bytes,occurrences:result.instances.length,
    legacy,bays:result.instances.filter(isPocket).map(i=>[i.id,i.classId,i.at])}));
  if (process.env.SCENURGY_RIBBON_BASELINE==="1") {
    expect(bytes).toBe(3974898);
    expect(result.instances.some(isPocket)).toBe(false);
    return;
  }
  const items=result.instances.filter(i=>i.id.startsWith(address+":"));
  const part=(name:string)=>{
    const found=items.find(i=>i.id===address+":"+name);
    if (!found) throw Error("Missing real recess member: "+name);
    return found;
  };
  const pad=part("recess"),seat=part("seat"), needle=part("needle-bank"),twig=part("twig-bank");
  const road=result.instances.find(i=>i.id===course && i.classId==="road");
  if (!road) throw Error("Missing actual Station-street kerb");
  expect(items).toHaveLength(4);
  expect(items.every(i=>i.classId==="public-paving" || i.classId==="bench" ||
    i.classId==="tree" || i.classId==="shrub")).toBe(true);
  expect(new Set(items.map(i=>i.id)).size).toBe(items.length);
  for (const i of items) expect(owner(i.at)).toEqual(page);
  expect(pad.providerId).toBe("base.public-paving");
  expect(pad.meshes.map(m=>m.part)).toEqual(["walk","shoulder"]);
  expect(seat.at.y).toBeCloseTo(5.23,3);
  expect(needle.params?.needle).toBe(1);
  expect(needle.meshes.some(m=>m.surfaces?.some(r=>r.part.endsWith("-fan")))).toBe(true);
  expect(twig.params?.density).toBe(0.09);
  const edge=Number(pad.params?.depth)/2;
  const x=Number(pad.params?.side);
  expect(Math.abs(x)).toBe(1);
  const [pave]=pad.meshes;
  if(!pave) throw Error("Missing walk surface");
  const structural:Instance={...pad,meshes:[pave]};
  const walk=[road,structural];
  // Six across the full 2.15m, seven setback probes each. Bed elevations
  // are native road/pad mesh triangles, not a discovered planned slab mask.
  for (const w of [-1.075,-0.645,-0.215,0.215,0.645,1.075]) {
    for (const z of [edge+0.25,edge+0.08,edge+0.014,edge-0.014,edge-0.08,edge-0.4,0.15]) {
      const y=support(at(pad,w,z),walk);
      expect(y).toBeGreaterThan(5.199);
      expect(y).toBeLessThan(5.261);
    }
  }
  // Seat is on its own stable shelf; a full 1.50m manoeuvring rectangle
  // stays beside it, outside actual bench/crowns and on native hard top.
  const bb=footprint(seat,pad);
  expect(bb.z1).toBeLessThan(0.13);
  for (const a of [0.9,1.65,2.4]) for (const b of [0.16,0.91,1.66])
    expect(support(at(pad,-x*a,b),[structural])).toBeCloseTo(5.23,3);
  for (const i of [needle,twig]) {
    const b=footprint(i,pad);
    expect(x>0 ? b.x0 : -b.x1).toBeGreaterThan(Number(pad.params?.width)/2);
  }
  const nonstructural=pad.meshes.find(m=>m.part==="shoulder");
  if(!nonstructural) throw Error("Missing native dirt shoulder");
  const heights=nonstructural.positions.filter((_,index)=>index%3===1);
  expect(Math.min(...heights)).toBe(0);
  expect(Math.max(...heights)).toBeCloseTo(0.23,6);
  for (const p of [{x:-181.72,z:-8.48},{x:-187.51,z:-4.54},{x:-186.6,z:-13.2}])
    expect(support(p,items)).toBe(-Infinity);
}, 26_000);

it("suppresses the niche on the same actual native road when detail is explicitly zero",async ()=>{
  if (process.env.SCENURGY_RIBBON_BASELINE==="1") return;
  const zero: VectorMap={...winter,context:{...winter.context,urbanDetail:0}};
  const result=await openVectorGeneration(zero).page({page,lod});
  expect(result.issues).toEqual([]);
  expect(result.instances.some(i=>i.id===course && i.classId==="road")).toBe(true);
  expect(result.instances.some(isPocket)).toBe(false);
}, 18_000);

it("fingerprints unchanged native paving defaults under dry, winter and disabled city context", async ()=>{
  const resolve=createResolver(routeProviders,{domain:"exterior"});
  const recipes = [
    {width:11,depth:7,rise:0.23},
    {width:21,depth:25,rise:0.23,layout:"walk",apron:3.2},
    {width:25,depth:29,rise:0.23,layout:"slab-court",apron:4.1,garden:4.2,axes:0},
    {width:2.45,depth:6,rise:0.23,side:-1,skew:0.68},
  ] as const;
  const digests=[];
  for(const context of [{era:"modern",region:"russia"},{era:"modern",region:"russia",snow:0.78,winter:1},
    {era:"modern",region:"american",density:0,urbanDetail:0}] as const)
    for(const params of recipes) for(const lod of [0,1,2] as const) {
      const id="default-native-paving", classId="public-paving";
      const result=await resolve({id,classId,providerId:"base.public-paving",seed:23041,lod,params,context});
      if(result.issue) throw Error(result.issue.message);
      const {providerId,meshes}=result.asset;
      digests.push(legacySignature([{id,classId,providerId,meshes,params,context,at:{x:0,y:0,z:0},yaw:0}]).digest);
    }
  expect(digests).toHaveLength(36);
  console.log("DefaultPavingFingerprint",createHash("sha256").update(digests.join(":")).digest("hex"));
});
