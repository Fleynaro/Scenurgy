import { createHash } from "node:crypto";
import { serialize } from "node:v8";
import { createResolver, LIMITS, openVectorGeneration,
  type Context,type Instance,type Lod,type ProjectedMesh,type VectorMap } from "@scenurgy/generation-pack";
import { routeProviders } from "@scenurgy/generation-pack/urban";
import { expect, it } from "vitest";
import { packetBytes, readPacket } from "../../../apps/client/generation/packet";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";

const dry = { region:"russia", era:"modern" } as const satisfies Context;
const cold = { ...dry, snow:0.78, winter:1 } as const;
const baseline = process.env.SCENURGY_PLAY_SNOW_BASELINE === "1";
const planted=(m:ProjectedMesh)=>m.material==="garden-soil";
const prior=[0.21,0.34,0.112] as const;

function digest(meshes:readonly ProjectedMesh[], ignorePlanted=false) {
  const h=createHash("sha256");
  for(const m of meshes){
    const {positions,indices,normals,colors,surfaceMap,...style}=m;
    const meta=ignorePlanted&&planted(m) ? {...style,color:prior} : style;
    if(surfaceMap){
      const {rgba,uv,...map}=surfaceMap;
      h.update(JSON.stringify(map));
      for(const d of [rgba,uv])h.update(Buffer.from(d.buffer,d.byteOffset,d.byteLength));
    }
    h.update(JSON.stringify(meta));
    for(const d of [positions,indices,normals,colors])
      if(d)h.update(Buffer.from(d.buffer,d.byteOffset,d.byteLength));
  }
  return h.digest("hex");
}

const resolve=createResolver(routeProviders,{domain:"exterior"});
async function stock(context:Context,lod:Lod,layout="play") {
  const j=await resolve({id:"native-court",seed:23041,lod,classId:"public-paving",
    providerId:"base.public-paving",context,params:{width:29,depth:31,rise:0.23,layout,apron:4.1}});
  if(j.issue)throw Error(j.issue.message);
  return j.asset.meshes;
}

it("changes only planted play-yard and square pigments under Russian covered snow, across all three native LODs",async()=>{
  const controls=[];
  for(const lod of [0,1,2] as const) {
    const m=await stock(dry,lod), coldBare=await stock({...dry,snow:0,winter:1},lod),
      flurry=await stock({...dry,snow:0.34},lod), frosted=await stock(cold,lod),
      deep=await stock({...cold,snow:1},lod);
    expect(digest(coldBare)).toBe(digest(m));
    expect(digest(frosted,true)).toBe(digest(m,true));
    // A square is not a play area, but its evergreen summer rectangle
    // used to remain visible through the very same continuous snow cover.
    const square = await stock(dry,lod,"square");
    const white = await stock(cold,lod,"square");
    expect(digest(white,true)).toBe(digest(square,true));
    expect(square.filter(planted).length).toBeGreaterThan(3);
    for (const soil of [...square,...m].filter(planted))
      expect(soil.color).toEqual(baseline ? prior : [0.396,0.482,0.295]);
    for (const soil of white.filter(planted)) {
      if (baseline) expect(soil.color).toEqual(prior);
      else expect(soil.color[0]).toBeGreaterThan(0.68);
    }
    for (const soil of (await stock({...cold,region:"american"},lod,"square")).filter(planted))
      expect(soil.color).toEqual(prior);
    expect(digest(frosted.filter(m=>!planted(m)))).toBe(digest(m.filter(m=>!planted(m))));
    const leaves=frosted.filter(planted);
    expect(leaves.length).toBeGreaterThan(3);
    for(const [i,coated] of leaves.entries()){
      const barely=flurry.filter(planted)[i], fully=deep.filter(planted)[i];
      if(!barely||!fully) throw Error("Changed native planted mesh count");
      if(baseline)expect(coated.color).toEqual(prior);
      else {
        expect(coated.color[0]).toBeGreaterThan(0.68);
        expect(coated.color[1]).toBeLessThan(0.86);
        expect(coated.color[0]).toBeGreaterThan(barely.color[0]);
        expect(fully.color[0]).toBeGreaterThanOrEqual(coated.color[0]);
      }
    }
    for(const layout of ["play","walk","square","pocket"])
      for(const context of [{region:"american",era:"modern",snow:0.78,winter:1},cold,dry] as const) {
        const control = await stock(context,lod,layout);
        if(context.region==="russia") {
          if(!baseline) for(const tile of control.filter(planted))
            if(context===cold) expect(tile.color[0]).toBeGreaterThan(0.68);
            else expect(tile.color).toEqual([0.396,0.482,0.295]);
          continue;
        }
        for(const tile of control.filter(planted)) expect(tile.color).toEqual(prior);
        // Also guard reference topology: a shared colour tuple and two
        // equal tuples render identically but transfer different graphs.
        controls.push(createHash("sha256").update(serialize(control)).digest("hex"));
      }
  }
  console.log("PlaySnowControlFingerprint",createHash("sha256").update(controls.join(":")).digest("hex"));
});

function membership(i:Instance) {
  return i.classId==="public-paving" && i.params?.layout==="play";
}

const dependencies=[{x:-2,z:-1},{x:0,z:0},{x:1,z:0},{x:0,z:-1},{x:-1,z:0}];
function patch(i:Instance) {
  return {id:i.id,at:i.at,yaw:i.yaw,params:i.params,
    colors:i.meshes.filter(planted).map(m=>m.color)};
}

it("reuses physically admitted Russian courts in River-town and an independent snowy long-avenue map",async()=>{
  const sample=russiaWorldExamples.find(i=>i.map.seed===23041&&i.map.context?.winter===1)?.map;
  const example=russiaWorldExamples.find(i=>i.map.seed===138)?.map;
  if(!sample||!example)throw Error("Missing ordinary domestic evidence maps");
  const maps:readonly VectorMap[]=[sample,{...example,context:{...example.context,winter:1,snow:0.78}}];
  for(const map of maps) {
    const live=openVectorGeneration(map);
    const result=[];
    const scope=map.seed===23041 ? dependencies.slice(0,1) : dependencies.slice(1);
    for(const page of scope){
      const lod=1,stamp={page,lod,revision:1,epoch:1} as const;
      const resultPage=await live.page({page,lod});
      expect(resultPage.issues).toEqual([]);
      const bytes=packetBytes(readPacket({result:resultPage,stamp,elapsedMs:0},stamp));
      expect(bytes).toBeLessThanOrEqual(LIMITS.pageBytes);
      const plots=resultPage.instances.filter(membership);
      if(!plots.length)continue;
      expect(plots.every(p=>p.meshes.some(planted))).toBe(true);
      expect(plots.every(p=>p.meshes.filter(planted).every(m=>baseline ? m.color[0]===prior[0] : m.color[0]>0.68))).toBe(true);
      result.push({page,bytes,fixtures:resultPage.instances.length,actual:plots.map(patch),
        shape:digest(resultPage.instances.flatMap(i=>i.meshes),true)});
    }
    expect(result.length).toBeGreaterThan(0);
    console.log("PlaySnowNative",JSON.stringify({seed:map.seed,actual:result}));
  }
},30_000);
