import { createHash } from "node:crypto";
import { expect,it } from "vitest";
import { humanMotion } from "@scenurgy/animations-pack";
import { composeOutfit } from "@scenurgy/asset-runtime";
import { outwardTriangle,type EquipmentBody,type GalleryMesh } from "@scenurgy/asset-sdk";
import { buildEquipmentBody } from "@scenurgy/characters-pack/equipment";
import wardrobe from "@scenurgy/wardrobe-pack/wearables";
import { opticalRegistry } from "@scenurgy/wardrobe-pack/fit-checks";
import { crossings,faces,nearestIndex,parts,deform,posed,type Point } from "../../../tools/ara-wardrobe/geometry-check";

const profiles=opticalRegistry();
type Pair=typeof profiles[number];
type Surface=ReturnType<typeof faces>;
const examples=[
  {height:1.60,fat:.06,muscle:.08,femininity:0,eyeSpacing:.43,earSize:.54,noseWidth:.53},
  {height:1.74,fat:.46,muscle:.50,femininity:0,eyeSpacing:.50,earSize:.50,noseWidth:.50},
  {height:1.92,fat:.38,muscle:.99,femininity:0,eyeSpacing:.57,earSize:.56,noseWidth:.59},
  {height:1.48,fat:.06,muscle:.10,femininity:1,eyeSpacing:.46,earSize:.46,noseWidth:.45},
  {height:1.68,fat:.32,muscle:.83,femininity:1,eyeSpacing:.55,earSize:.52,noseWidth:.56},
  {height:1.82,fat:.94,muscle:.15,femininity:1,eyeSpacing:.52,earSize:.53,noseWidth:.51},
] as const;
function local(m:GalleryMesh,i:number):Point{
  const p=m.positions;return [p[3*i]??NaN,p[3*i+1]??NaN,p[3*i+2]??NaN];
}
const distance=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
function geometry(meshes:readonly GalleryMesh[]){
  const hash=createHash("sha256");
  for(const g of meshes)for(const x of [g.positions,g.normals,g.indices,g.skin?.indices,g.skin?.weights,g.surfaceMap?.uv]){
    if(x)hash.update(new Uint8Array(x.buffer,x.byteOffset,x.byteLength));
  }
  return hash.digest("hex");
}
function nearest(target:Surface) {
  const find=nearestIndex(target);
  return (input:Surface)=>{
    let gap=.05;
    for(const f of input)for(const p of [f.a,f.b,f.c,f.center]){
      for(const n of [[1,0,0],[0,1,0],[0,0,1],[-1,0,0],[0,-1,0],[0,0,-1]] as const){
        const hit=find(p,n,gap);
        if(hit)gap=hit.distance;
      }
    }
    return gap;
  };
}
function equip(body:EquipmentBody,pair:Pair,tint=false){
  const provider=pair.id,values=tint?{frameTint:0x17120a,lensTint:0x4a212c,lensOpacity:59}:undefined;
  const model=composeOutfit(body,wardrobe,[values?{provider,values}:{provider}]);
  const worn=(m:GalleryMesh)=>m.part.startsWith(provider+"/");
  const [frame,lens]=model.meshes.filter(worn);
  if(!frame||!lens)throw Error("Missing "+provider);
  expect(model.facts?.Equipped).toBe(1);
  expect(geometry(model.meshes.filter(m=>!worn(m)))).toBe(geometry(body.model.meshes));
  const head=body.model.rig.joints.findIndex(j=>j.id==="head");
  expect(head).toBeGreaterThanOrEqual(0);
  for(const [m,list] of [[frame,pair.frame],[lens,pair.lens]] as const){
    expect(m.indices.length).toBe(list.reduce((sum,p)=>sum+3*(p.authoredTriangles-p.degenerateIgnored),0));
    expect(m.skin?.weights.every((v,i)=>v===(i%4?0:1))).toBe(true);
    expect(m.skin?.indices.every((v,i)=>v===(i%4?0:head))).toBe(true);
    expect(m.surfaceMap?.uv.length).toBe(m.positions.length/3*2);
    if(!m.normals)throw Error("No original normal stream");
    let folded=0;
    for(let i=0;i<m.indices.length;i+=3)if(!outwardTriangle(m.positions,m.normals,m.indices,i))folded++;
    expect(folded).toBe(0);
  }
  return [frame,lens] as const;
}

function physical(body:EquipmentBody,pair:Pair){
  const [frame,lens]=equip(body,pair);
  const source=(id:string)=>{
    const part=(id.startsWith("lens.")?pair.lens:pair.frame).find(p=>p.id===id);
    if(!part)throw Error("Missing registered island: "+id);
    return part;
  };
  const island=(id:string)=>{
    const m=id.startsWith("lens.")?lens:frame;
    const part=source(id);
    return faces([{...m,indices:m.indices.subarray(part.start,part.start+part.count)}]);
  };
  const face=faces(parts(body.model.meshes,new Set(["nose","face"])));
  const bridge=island("bridge"),against=nearest(face);
  expect(face.length).toBeGreaterThan(0);
  expect(crossings(faces([lens]),face)).toHaveLength(0);
  const padded=pair.frame.some(p=>p.id.startsWith("nose.pad."));
  const bar=padded?island("top.bar"):[];
  const h=body.target.stature/1.74;
  for(const side of ["left","right"] as const){
    const pinna=faces(parts(body.model.meshes,new Set(["ear."+side])));
    const rim=island("rim."+side),arm=island("temple."+side),disc=island("lens."+side);
    const pad=padded?island("nose.pad."+side):[];
    const chart=pair.recipe.placement[side==="left"?"temple.left":"temple.right"];
    const marker=body.anchors[side+"Eye"]?.at;
    if(!marker)throw Error("Missing eye");
    const center=[0,1,2].map(axis=>disc.reduce((v,t)=>v+(t.center[axis]??NaN)/disc.length,0)) as unknown as Point;
    expect(Math.abs(center[0]-marker[0]),side+" optical x").toBeLessThan(.023*h);
    expect(Math.abs(center[1]-marker[1]),side+" optical y").toBeLessThan(.021*h);
    expect(center[2]-marker[2],side+" optical z").toBeGreaterThan(.015*h);
    expect(pinna.length).toBeGreaterThan(0);
    const hook=source("temple."+side);
    const row=Array.from({length:hook.vertices},(_,i)=>hook.vertex+i);
    const v=(i:number)=>frame.surfaceMap?.uv[i*2+1]??NaN;
    const station=[...new Set(row.map(v))].sort((a,b)=>b-a)[chart.end];
    const terminal=row.filter(i=>v(i)===station).map(i=>local(frame,i));
    expect(terminal.length).toBe(chart.sides+1);
    const rear=Math.min(...terminal.map(v=>v[2]));
    const near=nearestIndex([...face,...pinna]),outward:Point=side==="left"?[1,0,0]:[-1,0,0];
    const tip=Math.min(...terminal.filter(p=>p[2]<=rear+.0021).map(p=>near(p,outward,.01)?.distance??Infinity));
    const support=against(padded?pad:bridge);
    const ear=Math.min(nearest(pinna)(arm),nearest(arm)(pinna));
    const overlap=(s:Surface)=>crossings(s,face).length;
    const diagnostic={support,ear,tip,lobe:crossings(arm,pinna).length,
      rim:overlap(rim),arm:overlap(arm),pad:overlap(pad),bar:overlap(bar),bridge:overlap(bridge)};
    const label=pair.id+" "+body.target.stature+" "+side+" "+JSON.stringify(diagnostic);
    expect.soft(support,label).toBeLessThan(.0008);
    expect.soft(ear,label).toBeLessThan(.002);
    expect.soft(tip,label).toBeLessThan(.0035);
    expect.soft(diagnostic.lobe+diagnostic.rim+diagnostic.arm+diagnostic.pad+diagnostic.bar+diagnostic.bridge,label).toBe(0);
    const seam=nearest(rim);
    for(const [part,name] of [[arm,"hinge"],[bridge,"bridge"],[bar,"bar"],[pad,"pad"]] as const){
      if(part.length)expect.soft(crossings(part,rim).length>0||seam(part)<.00015,label+" disconnected: "+name).toBe(true);
    }
  }
}
it("identifies three original source registrations, including a different arm stock and two integral saddles",()=>{
  expect(new Set(profiles.map(p=>p.recipe.source)).size).toBe(3);
  expect(new Set(profiles.map(p=>p.recipe.placement["temple.left"].radiusUm)).size).toBe(3);
  expect(profiles.filter(p=>p.frame.every(a=>!a.id.startsWith("nose.pad.")))).toHaveLength(2);
});
for(const shape of examples)it("measures real bridge, rim and ear contacts at "+shape.height+"m",async()=>{
  const wearer=await buildEquipmentBody("human",{...shape,lod:"near",hair:"crop",maturity:0,african:.25,asian:.25,caucasian:.25});
  for(const pair of profiles) {
    try{physical(wearer,pair);}
    catch(e){expect.soft(String(e),pair.id+" "+shape.height).toBe("valid optical wearer");}
  }
},24000);
for(const lod of ["near","mid","far"])it("retains rigid head fit and reuses source geometry across finish variants at "+lod,async()=>{
  const wearer=await buildEquipmentBody("species",{...examples[1],woodElf:.22,highElf:.18,lod});
  const rig=wearer.model.rig;
  const motion=humanMotion.compile(rig,{version:1,seed:89,duration:1,tracks:[
    {kind:"pose",id:"catalog-turn-head",rotations:{head:[.20,.29,-.11],neck:[-.05,.09,.07]}},
  ]});
  const pose=posed(rig,motion.sample(.61));
  for(const pair of profiles){
    const base=equip(wearer,pair),variant=equip(wearer,pair,true);
    expect(geometry(base)).toBe(geometry(variant));
    expect(base[1].opacity).not.toBe(variant[1].opacity);
    const [frame]=base,fitted=deform(frame,rig,pose);
    const posterior=pair.frame.find(p=>p.id==="temple.right")?.vertex;
    if(!posterior)throw Error("Missing arm");
    expect(distance(local(fitted,0),local(frame,0))).toBeGreaterThan(.008);
    expect(distance(local(fitted,0),local(fitted,posterior))).toBeCloseTo(distance(local(frame,0),local(frame,posterior)),5);
  }
},23000);
