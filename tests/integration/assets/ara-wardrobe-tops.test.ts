import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { humanMotion } from "@scenurgy/animations-pack";
import { composeOutfit } from "@scenurgy/asset-runtime";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { buildEquipmentBody } from "@scenurgy/characters-pack/equipment";
import wardrobe, { outfits } from "@scenurgy/wardrobe-pack/wearables";
import { crossings, deform, faces, nearestIndex, posed, type Point } from "../../../tools/ara-wardrobe/geometry-check";

const cuts = [
  ["sport-crop", 862, 620],
  ["crew-tee", 764, 1272],
  ["long-sleeve", 1204, 1990],
] as const;
const matrix: {
  base: Record<string, number | string>;
  figures: { id:string; height:number; fat:number; muscle:number; femininity:number }[];
  sheets: {id:string; source:string; quads:number; ids:string[]}[];
} = JSON.parse(readFileSync("tools/ara-wardrobe/review-matrix.json","utf8"));
const providerId = (name:string) => "wardrobe.ara-"+name;
const jeans = providerId("male-casual01-jeans"), boots = providerId("shoes01");
const equip = (provider:string) => ({provider,values:{texture:"256"}});
const hash = (data:NodeJS.ArrayBufferView) => createHash("sha256").update(data).digest("hex");
function geometry(m: GalleryMesh) {
  if (!m.skin || !m.surfaceMap || !m.normals) throw Error("Source drawable lost skin or UVs");
  return [m.positions, m.normals, m.skin.indices, m.skin.weights, m.indices, m.surfaceMap.uv].map(hash).join(":");
}

it("selects distinct original upper islands, not recolours or copied bottoms", () => {
  const path = "asset-packs/wardrobe/imported/tops/generated/";
  const receipt: {entries:{id:string; sha256:string; moduleSha256:string; source:string;
    quads:number; mask:number; omittedBottom:number; textureCopied:boolean}[]} =
    JSON.parse(readFileSync(path+"provenance.json","utf8"));
  expect(new Set(receipt.entries.map(r => r.sha256)).size).toBe(cuts.length);
  for (const [id, quads, mask] of cuts) {
    const source = receipt.entries.find(r => r.id===id);
    if (!source) throw Error("Missing top receipt for "+id);
    expect(source).toMatchObject({quads, mask, omittedBottom:856, textureCopied:false});
    expect(hash(readFileSync(path+id+".ts"))).toBe(source.moduleSha256);
    const name=providerId(id);
    const provider = wardrobe.find(w => w.id===name);
    expect(provider?.tags).toContain("ara-original");
    expect(provider?.exclusiveGroups).toContain("ara-inner-top");
    expect(provider?.exclusiveSlots??[]).not.toContain("body:torso");
    expect(provider?.layer).toBe("mid");
    expect(provider?.slots).toEqual(["body:torso","body:arms"]);
    expect(provider?.coverage.includes("leftForearm")).toBe(id==="long-sleeve");
    const ids=[name,jeans,boots];
    expect(outfits.some(o => o.providers.join() === ids.join())).toBe(true);
    expect(matrix.sheets.find(s=>s.id==="ara-"+id)).toMatchObject({quads, ids, source:source.source.slice(8)});
  }
});

type Face = ReturnType<typeof faces>[number];
/** Only a finite crossing plus a local, similarly oriented closest surface
 * can establish penetration. A far-side ray out of an open hem cannot.
 * Both directions are tested with the same distance caps and sign convention. */
function contact(upper: Face[], other: Face[], scale:number) {
  const points=crossings(upper, other);
  if (!points.length) return {crossings:0,mm:0};
  const r=.015*scale;
  const bins = new Map<number, Point[]>();
  for (const point of points) {
    const key=Math.floor(point[0]/r);
    let bucket=bins.get(key);
    if (!bucket) {bucket=[]; bins.set(key,bucket);}
    bucket.push(point);
  }
  const nearby = (p:Point) => {
    const key=Math.floor(p[0]/r);
    for (let i=key-1;i<=key+1;i++) {
      for (const q of bins.get(i) ?? []) {
        if ((q[0]-p[0])**2+(q[1]-p[1])**2+(q[2]-p[2])**2 < r*r) return true;
      }
    }
    return false;
  };
  let mm=0, worst: Point | undefined, expected:Point|undefined,direction=0;
  function signed(input:Face[], target: Face[], sign:number) {
    const closest=nearestIndex(target);
    for (const f of input) for (const p of [f.a,f.b,f.c,f.center]) {
      if (!nearby(p)) continue;
      const q=closest(p,f.n,.023*scale);
      if (!q || !nearby(q.point)) continue;
      if (sign*q.signed*1000>mm) { mm=sign*q.signed*1000; worst=p;direction=sign;expected=q.point; }
    }
  }
  signed(upper,other,-1);
  signed(other,upper,1);
  return { crossings:points.length,mm,worst,direction,expected };
}

for (const {id,...figure} of matrix.figures) it("retains fitted upper geometry across all LODs: "+id,async()=>{
  const signatures=new Map<string,string>();
  for (const lod of ["near","mid","far"]) {
    const body=await buildEquipmentBody("human",{...matrix.base,...figure,lod});
    const rig=body.model.rig;
    for (const [cut,quads,mask] of cuts) {
      const name=providerId(cut), spec=wardrobe.find(p=>p.id===name);
      if (!spec) throw Error(name+" not registered");
      expect(spec.occlusion?.(body,spec.defaults).length).toBe(mask);
      const outfit=composeOutfit(body,wardrobe,[name,jeans,boots].map(equip));
      const garment=outfit.meshes.filter(m=>m.part.startsWith(name+"/"));
      expect(garment).toHaveLength(1);
      const first=garment[0];
      if (!first) throw Error("Missing "+name);
      expect(outfit.facts?.Equipped).toBe(3);
      expect(first.indices.length).toBe(6*quads);
      expect(first.positions.every(Number.isFinite)).toBe(true);
      expect(first.surfaceMap?.uv.length).toBe(2*first.positions.length/3);
      const stamp=geometry(first);
      if (lod==="near") signatures.set(cut,stamp);
      else expect(stamp).toBe(signatures.get(cut));
      if (lod!=="near") continue;
      const clip=humanMotion.compile(rig,{version:1,seed:202,duration:1,tracks:[
        {kind:"pose",id:"upper-elbows",rotations:{
          leftUpperArm:[-.27,.14,-.07],leftForearm:[-.43,0,.16],
          rightUpperArm:[.18,-.11,.08],rightForearm:[-.41,0,-.13],chest:[.04,.14,-.01],
        }},
      ]});
      const motion=posed(rig,clip.sample(.42));
      for (const frame of ["bind","elbows"]) {
        const draw = (m:GalleryMesh)=>frame==="bind"?m:deform(m,rig,motion);
        const upper=faces(garment.map(draw));
        const people=outfit.meshes.filter(m=>!m.part.startsWith("wardrobe.")&&m.skin);
        const bottoms=outfit.meshes.filter(m=>m.part.startsWith(jeans+"/"));
        expect(upper.length).toBeGreaterThan(0);
        for (const [support,draws] of [["skin",people],["jeans",bottoms]] as const) {
          const under=faces(draws.map(draw));
          expect(under.length).toBeGreaterThan(0);
          const ratio=body.target.stature/1.74, limit=(frame==="bind"?3:5)*ratio;
          const result=contact(upper,under,ratio);
          const evidence={id,cut,frame,support,limit,...result};
          console.log("TOPS",JSON.stringify(evidence));
          expect.soft(result.mm,JSON.stringify(evidence)).toBeLessThanOrEqual(limit);
        }
      }
    }
  }
},40_000);

it("independently removes or recolours each original on a mixed actor",async()=>{
  const body=await buildEquipmentBody("species",{height:1.76,fat:.51,muscle:.62,femininity:.63,
    woodElf:.50,highElf:.31,lod:"mid",hair:"crop"});
  const base=composeOutfit(body,wardrobe,[jeans,boots].map(equip));
  for (const [id] of cuts) {
    const name=providerId(id);
    const outfit=composeOutfit(body,wardrobe,[name,jeans,boots].map(equip));
    const tinted=composeOutfit(body,wardrobe,[{provider:name,values:{texture:"256",dye:0xefa5d3}},equip(jeans),equip(boots)]);
    const draw=(m:{meshes:readonly GalleryMesh[]},item:string)=>{
      const found=m.meshes.find(g=>g.part.startsWith(item+"/"));
      if(!found)throw Error("Missing "+item);
      return found;
    };
    expect(geometry(draw(outfit,name))).toEqual(geometry(draw(tinted,name)));
    expect(draw(outfit,name).surfaceMap?.rgba[0]).not.toBe(draw(tinted,name).surfaceMap?.rgba[0]);
    expect(geometry(draw(outfit,jeans))).toEqual(geometry(draw(base,jeans)));
    expect(()=>composeOutfit(body,wardrobe,[providerId("male-casual01-shirt"),name].map(equip))).toThrow();
  }
},20_000);

it("keeps starter and dress controls and their original one-inner-top conflict",async()=>{
  const shirt=providerId("male-casual01-shirt"),dress=providerId("toigo-halter-midi");
  const old=wardrobe.filter(p=>!cuts.some(([cut])=>p.id===providerId(cut))).map(p=>
    p.id===shirt||p.id===dress?{...p,exclusiveGroups:[]}:p);
  const body=await buildEquipmentBody("human",{...matrix.base,height:1.74,muscle:.52,fat:.49,lod:"near"});
  const defaults=[shirt,jeans,boots];
  expect(outfits[0]?.providers).toEqual(defaults);
  expect(outfits.find(o=>o.providers.includes(dress))?.providers).toEqual([dress,boots]);
  for(const catalog of [old,wardrobe]){
    expect(()=>composeOutfit(body,catalog,[shirt,dress].map(equip))).toThrow();
    expect(()=>composeOutfit(body,catalog,[dress,jeans].map(equip))).toThrow();
  }
  for(const look of [defaults,[dress,boots]]) {
    const current=composeOutfit(body,wardrobe,look.map(equip));
    const prior=composeOutfit(body,old,look.map(equip));
    const inspect=(meshes:readonly GalleryMesh[])=>meshes.filter(m=>m.part.startsWith("wardrobe."))
      .map(m=>[m.part,geometry(m),m.material,m.roughness,m.surfaceMap&&hash(m.surfaceMap.rgba)]);
    expect(current.facts?.Equipped).toBe(look.length);
    expect(inspect(current.meshes)).toEqual(inspect(prior.meshes));
  }
},20_000);

// A true outer layer with a detachable original shirt front. The slim
// armhole is not a safe match for a separate full-width shirt sleeve;
// use the existing explicit conflict path, never erase the other garment.
const jacket=providerId("smart-jacket");
const shirt=providerId("male-casual01-shirt");

it("authenticates the original jacket and its independent outer slot",()=>{
  const path="asset-packs/wardrobe/imported/outer/generated/";
  const source=JSON.parse(readFileSync(path+"provenance.json","utf8")).entries[0];
  expect(source).toMatchObject({id:"smart-jacket",quads:2142,mask:1990,omittedBottom:856,textureCopied:false});
  expect(hash(readFileSync(path+"smart-jacket.ts"))).toBe(source.moduleSha256);
  const p=wardrobe.find(w=>w.id===jacket);
  expect(p?.tags).toContain("outerwear");
  expect(p?.layer).toBe("outer");
  expect(p?.exclusiveGroups).not.toContain("ara-inner-top");
  expect(p?.slots).toEqual(["body:torso","body:arms"]);
  expect(p?.exclusiveSlots).toEqual(["body:torso"]);
  expect(p?.defaults.inset).toBe(true);
  expect(p?.fields.find(f=>f.key==="inset")?.kind).toBe("toggle");
  expect(outfits.find(o=>o.providers.includes(jacket))?.providers).toEqual([jacket,jeans,boots]);
  expect(matrix.sheets.find(s=>s.id==="ara-smart-jacket")).toMatchObject({quads:2142,ids:[jacket,jeans,boots]});
});
for(const {id,...figure} of matrix.figures)it("keeps the source jacket removable and inspects both support layers: "+id,async()=>{
  const signatures=new Map<string,string>();
  for(const lod of ["near","mid","far"]){
    const body=await buildEquipmentBody("human",{...matrix.base,...figure,lod});
    const rig=body.model.rig;
    const clip=humanMotion.compile(rig,{version:1,seed:202,duration:1,tracks:[
      {kind:"pose",id:"outer-elbows",rotations:{
         leftUpperArm:[-.27,.14,-.07],leftForearm:[-.43,0,.16],
         rightUpperArm:[.18,-.11,.08],rightForearm:[-.41,0,-.13],chest:[.04,.14,-.01],
      }},
    ]});
    const motion=posed(rig,clip.sample(.42));
    const pieces=[jeans,boots].map(equip);
    if(lod==="near")for(const id of [shirt,...cuts.map(([id])=>providerId(id)),providerId("toigo-halter-midi")]){
      expect(()=>composeOutfit(body,wardrobe,[jacket,id].map(equip))).toThrow();
      expect(()=>composeOutfit(body,wardrobe,[id,jacket].map(equip))).toThrow();
    }
    const snapshots=new Map<string,string>();
    for(const enabled of [true,false]){
      const look=[{provider:jacket,values:{texture:"256",inset:enabled}},...pieces];
      const outfit=composeOutfit(body,wardrobe,look);
      expect(outfit.facts?.Equipped).toBe(3);
      const garment=outfit.meshes.filter(m=>m.part.startsWith(jacket+"/"));
      expect(garment).toHaveLength(enabled?2:1);
      const outer=garment.find(m=>m.part===jacket+"/garment.surface");
      const inset=garment.find(m=>m.part===jacket+"/inset.surface");
      if(!outer)throw Error("Missing source shell");
      expect(outer.indices.length).toBe(6*1600);
      if(enabled)expect(inset?.indices.length).toBe(6*542);
      else expect(inset).toBeUndefined();
      const stamp=garment.map(geometry).join(":");
      const key=enabled?"jacket-inset":"jacket-open";
      if(lod==="near")signatures.set(key,stamp);
      else expect(stamp).toBe(signatures.get(key));
      if(lod!=="near")continue;
      const skin=outfit.meshes.filter(m=>!m.part.startsWith("wardrobe.")&&m.skin);
      const lower=outfit.meshes.filter(m=>m.part.startsWith(jeans+"/"));
      const other=outfit.meshes.filter(m=>m.part.startsWith("wardrobe.")&&!m.part.startsWith(jacket+"/"));
      const mask=skin.map(m=>hash(m.indices)).join(":");
      const under=other.map(geometry).join(":");
      if(enabled){snapshots.set("mask",mask);snapshots.set("below",under);}
      else{
        expect(mask).toBe(snapshots.get("mask"));
        expect(under).toBe(snapshots.get("below"));
      }
      for(const frame of ["bind","elbows"]){
        const draw=(m:GalleryMesh)=>frame==="bind"?m:deform(m,rig,motion);
        const shell=faces([draw(outer)]),front=inset?faces([draw(inset)]):[];
        const bodyFaces=faces(skin.map(draw)),pants=faces(lower.map(draw));
        const audit=(upper:Face[],target:Face[],support:string)=>{
          expect(upper.length).toBeGreaterThan(0);
          expect(target.length).toBeGreaterThan(0);
          const ratio=body.target.stature/1.74,limit=(frame==="bind"?3:5)*ratio;
          const result=contact(upper,target,ratio);
          const evidence={id,cut:key,frame,support,limit,...result};
          console.log("TOPS",JSON.stringify(evidence));
          expect.soft(result.mm,JSON.stringify(evidence)).toBeLessThanOrEqual(limit);
        };
        audit(shell,bodyFaces,"skin");audit(shell,pants,"jeans");
        if(inset){
          audit(shell,front,"inside");
          audit(front,bodyFaces,"inset-skin");audit(front,pants,"inset-jeans");
        }
      }
    }
    if(lod==="near"){
      const clear=composeOutfit(body,wardrobe,pieces);
      expect(clear.meshes.filter(m=>m.part.startsWith("wardrobe.")).map(geometry).join(":")).toBe(snapshots.get("below"));
      const restored=composeOutfit(body,wardrobe,[equip(jacket),...pieces]);
      expect(restored.meshes.filter(m=>m.part.startsWith(jacket+"/")).map(geometry).join(":")).toBe(signatures.get("jacket-inset"));
    }
  }
},40_000);

// One shared Ara garment; the legs, short upper insert and its tiny
// original tag are not borrowed from the published shirt/jeans outfit.
import { shaftSections } from "@scenurgy/wardrobe-pack/fit-checks";
const workId=providerId("work-bib");
const lug=providerId("shoes03");
it("authenticates the original workwear garment",()=>{
  const path="asset-packs/wardrobe/imported/workwear/generated/";
  const receipt=JSON.parse(readFileSync(path+"provenance.json","utf8"));
  expect(receipt.entries).toHaveLength(2);
  for(const [index,key] of ["work-bib","work-insert"].entries()){
    const row=receipt.entries[index];
    expect(row).toMatchObject({id:key,quads:index?1048:2445,mask:index?0:2746,
      sha256:"939423d31dc743aa9f82552dbed978f7c337653d6dfd458a84569d338bf210af",
      textureCopied:false,authoredUV:true});
    expect(hash(readFileSync(path+key+".ts"))).toEqual(row.moduleSha256);
  }
  const ids=[workId,lug];
  expect(outfits.find(x=>x.providers.includes(workId))?.providers).toEqual(ids);
  expect(matrix.sheets.find(x=>x.id==="ara-work-bib")).toMatchObject({quads:3493,ids});
});
for(const {id,...figure} of matrix.figures)it("keeps original workwear supported by each wearer: "+id,async()=>{
  const body=await buildEquipmentBody("human",{...matrix.base,...figure,lod:"near"});
  const rig=body.model.rig,ratio=body.target.stature/1.74;
  const motion=posed(rig,humanMotion.compile(rig,{version:1,seed:202,duration:1,tracks:[
    {kind:"gait",id:"step",speed:.72,cadence:1.82,width:.182},
  ]}).sample(.25));
  for(const incompatible of [jeans,shirt,jacket,providerId("crew-tee")])
    expect(()=>composeOutfit(body,wardrobe,[workId,incompatible].map(equip))).toThrow();
  // Shoe choice is allowed to alter the local cuff only. Keep topology,
  // all upper vertices, bare state and body bind data independently exact.
  const geometryOf=(look:ReturnType<typeof composeOutfit>)=>look.meshes.filter(m=>m.part===workId+"/bib.surface")[0];
  const off=composeOutfit(body,wardrobe,[equip(workId)]);
  const unshod=geometryOf(off);
  if(!unshod)throw Error("Missing detached source overalls");
  const stub=wardrobe.map(w=>{
    if(w.id!==lug)return w;
    const {rigidSupport:_,...without}=w;
    return without;
  });
  const unknown=geometryOf(composeOutfit(body,stub,[workId,lug].map(equip)));
  if(!unknown)throw Error("No unsupported footwear fallback");
  expect(geometry(unknown)).toBe(geometry(unshod));
  const toggles=composeOutfit(body,wardrobe,[{provider:workId,values:{
    texture:"256",patch:false,sleeveDye:0xda6a46,dye:0x4a7845,hardware:0xbabdbe,
  }}]);
  expect(toggles.meshes.some(m=>m.part===workId+"/patch.surface")).toBe(false);
  const changed=geometryOf(toggles);
  if(!changed||!unshod.surfaceMap||!changed.surfaceMap)throw Error("Lost workwear cloth");
  expect(geometry(changed)).toBe(geometry(unshod));
  expect(hash(changed.surfaceMap.rgba)).not.toEqual(hash(unshod.surfaceMap.rgba));
  const bare=composeOutfit(body,wardrobe,[]);
  const data=(mesh:GalleryMesh)=>hash(mesh.indices)+":"+hash(mesh.positions);
  expect(bare.meshes.map(data)).toEqual(body.model.meshes.map(data));
  const sig=(meshes:readonly GalleryMesh[])=>meshes
    .filter(m=>m.part.startsWith(workId+"/"))
    .map(m=>data(m)+":"+(m.skin?hash(m.skin.weights):"")).join(":");
  const canonical=sig(off.meshes);
  for(const lod of ["mid","far"]){
    const lower=await buildEquipmentBody("human",{...matrix.base,...figure,lod});
    const alternate=composeOutfit(lower,wardrobe,[equip(workId)]);
    expect(sig(alternate.meshes)).toEqual(canonical);
  }
  let baseline="";
  for(const footwear of [boots,lug]){
    const suit=composeOutfit(body,wardrobe,[workId,footwear].map(equip));
    const parts=suit.meshes.filter(m=>m.part.startsWith(workId+"/"));
    const find=(name:string)=>{
      const m=parts.find(m=>m.part===workId+"/"+name+".surface");
      if(!m)throw Error("Missing Ara "+name);
      return m;
    };
    expect(parts.map(m=>m.indices.length/6)).toEqual([2192,120,1048,132,1]);
    const main=find("bib"),tapes=find("straps"),shirtPanel=find("insert"),studs=find("hardware"),mark=find("patch");
    for(const part of [tapes,studs,mark])expect(part.positions).toBe(main.positions);
    // A hard shoe may move the soft cuff without ever changing the shirt
    // or a shoulder strap. Use the actual foot 3D reference, not a fixed
    // Y cutoff, seam index or known body preset.
    const ankles=["left","right"].map(side=>{
      const at=body.anchors[side+"Foot"]?.at;
      if(!at)throw Error("Missing foot support");
      return at;
    });
    const cuffTop=Math.max(...ankles.map(p=>p[1]))+.17*ratio;
    expect(main.indices).toHaveLength(unshod.indices.length);
    let count=0,max=0;
    for(const [at,key] of main.indices.entries()){
      const i=3*(unshod.indices[at]??NaN);
      const delta=Math.hypot(...[0,1,2].map(k=>(main.positions[key*3+k]??NaN)-(unshod.positions[i+k]??NaN)));
      if(!Number.isFinite(delta))throw Error("Invalid cloth movement");
      if(delta<=1e-6)continue;
      count++;
      max=Math.max(max,delta);
      expect(unshod.positions[i+1]).toBeLessThan(cuffTop);
    }
    expect(max).toBeLessThanOrEqual(.031*ratio);
    console.log("CUFF",JSON.stringify({id,footwear,count,max}));
    // Compare by submitted triangle corners, not UV seam-dependent
    // raster IDs. No weights outside the ankle-band may be borrowed.
    const row=(m:GalleryMesh,vertex:number)=>{
      const w=m.skin;
      if(!w)throw Error("Missing skinned garment");
      const ids=new Map<number,number>();
      for(let k=4*vertex;k<4*vertex+4;k++)if(w.weights[k])ids.set(w.indices[k]??-1,w.weights[k]??0);
      return ids;
    };
    const seen=new Set<number>();
    for(const [at,v] of main.indices.entries()){
      if(seen.has(v))continue;
      seen.add(v);
      const a=row(unshod,unshod.indices[at]??-1),b=row(main,v);
      for(const joint of new Set([...a.keys(),...b.keys()])){
        const diff=Math.abs((a.get(joint)??0)-(b.get(joint)??0));
        if(diff<1e-6)continue;
        expect(diff).toBeLessThanOrEqual(.50001);
        expect(rig.joints[joint]?.id).toMatch(/^(left|right)(Foot|Shin|ShinRoll)$/);
        expect(main.positions[v*3+1]).toBeLessThan(cuffTop);
      }
    }
    const signature=[shirtPanel].map(geometry).join(":");
    if(footwear===boots)baseline=signature;
    else expect(signature).toBe(baseline);
    const exposed=suit.meshes.filter(m=>m.skin&&!m.part.startsWith("wardrobe."));
    const shoes=suit.meshes.filter(m=>m.part.startsWith(footwear+"/"));
    expect(shoes).toHaveLength(2);
    const shoeProvider=wardrobe.find(w=>w.id===footwear);
    const hard=shoeProvider?.rigidSupport?.(body,shoeProvider.defaults);
    const drawn=shoes.find(m=>m.part.endsWith("/garment.surface"));
    if(!hard||!drawn)throw Error("Missing stiff upper proof");
    const expand=(input:Pick<GalleryMesh,"positions"|"indices">)=>{
      const coords=new Float32Array(input.indices.length*3);
      for(const [index,vertex] of input.indices.entries()){
        coords.set(input.positions.subarray(3*vertex,3*vertex+3),3*index);
      }
      return hash(coords);
    };
    expect(expand(drawn)).toEqual(expand(hard));
    const unadorned=composeOutfit(body,wardrobe,[equip(footwear)]);
    const original=unadorned.meshes.find(m=>m.part===drawn.part);
    if(!original)throw Error("Missing shoe without overalls");
    expect(expand(original)).toEqual(expand(hard));
    for(const frame of ["bind","step"]){
      const draw=(m:GalleryMesh)=>frame==="bind"?m:deform(m,rig,motion);
      const bib=faces([draw(main)]),strap=faces([draw(tapes)]);
      const audit=(top:Face[],under:Face[],support:string)=>{
        expect(top.length).toBeGreaterThan(0);
        expect(under.length).toBeGreaterThan(0);
        const limit=(frame==="bind"?3:5)*ratio;
        const proof={id,cut:"overalls",frame,support,limit,...contact(top,under,ratio)};
        console.log("TOPS",JSON.stringify(proof));
        expect.soft(proof.mm,JSON.stringify(proof)).toBeLessThanOrEqual(limit);
      };
      for(const shoe of shoes)audit(bib,faces([draw(shoe)]),shoe.part);
      // A passing overlap test must witness both sock shafts below the
      // fitted trouser cuff; no contact data is not evidence of coverage.
      const socks=shoes.find(m=>m.part.endsWith("/sock.surface"));
      if(!socks)throw Error("Expected the authored sock faces");
      const moved=draw(socks),cuff=draw(main);
      for(const side of ["left","right"]){
        const point=(key:string)=>{
          const n=rig.joints.findIndex(j=>j.id===side+key);
          const p=frame==="bind"?rig.joints[n]?.at:motion[n]?.position;
          if(!p)throw Error("Missing ankle frame");
          return p;
        };
        const sockPoints=[...new Set(socks.indices)].filter(i=>
          ((socks.positions[3*i]??0)>0)===(side==="left")).map(i=>
          [moved.positions[3*i]??NaN,moved.positions[3*i+1]??NaN,moved.positions[3*i+2]??NaN] as const);
        const hits=shaftSections([cuff],point("Foot"),point("Shin"),sockPoints);
        const mm=hits.flatMap(h=>h?[1000*h.depth/ratio]:[]).sort((a,b)=>a-b);
        console.log("ANKLE",JSON.stringify({id,frame,side,footwear,samples:sockPoints.length,
          covered:mm.length,min:mm[0],p50:mm[Math.floor(mm.length/2)]}));
        expect.soft(mm.length).toBeGreaterThanOrEqual(10);
        expect.soft(mm[0]).toBeGreaterThanOrEqual(frame==="bind"?2:-3);
      }
      if(footwear!==boots)continue;
      const skin=faces(exposed.map(draw)),panel=faces([draw(shirtPanel)]);
      audit(panel,skin,"panel-skin");
      audit([...bib,...strap],skin,"bib-skin");
      audit(bib,panel,"bib-panel");
      audit(strap,panel,"strap-panel");
      // Every strap must ride the original insert on that side. A floating
      // or buried band can pass an intersection-only test, so measure gaps.
      const resting=faces([tapes]);
      expect(resting.length).toBe(strap.length);
      const nearest=nearestIndex(panel);
      for(const side of [-1,1]){
        const band=strap.filter((_,i)=>side*(resting[i]?.center[0]??0)>0);
        const distances=band.map(f=>nearest(f.center,f.n,.060*ratio)?.signed)
          .filter((s):s is number=>s!==undefined).map(s=>s*1000/ratio).sort((a,b)=>a-b);
        const summary={id,frame,side,total:band.length,measured:distances.length,
          min:distances[0],p50:distances[Math.floor(.50*distances.length)],
          p90:distances[Math.floor(.90*distances.length)],max:distances.at(-1)};
        console.log("WORK",JSON.stringify(summary));
        expect.soft(band.length).toBe(120);
        expect.soft(distances.length).toBeGreaterThanOrEqual(90);
        expect.soft(summary.p50).toBeGreaterThanOrEqual(-1);
        expect.soft(summary.p90).toBeLessThanOrEqual(24);
      }
    }
  }
},40_000);
