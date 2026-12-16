import {createHash} from "node:crypto";
import {expect,it} from "vitest";
import {humanMotion} from "@scenurgy/animations-pack";
import {composeOutfit} from "@scenurgy/asset-runtime";
import type {GalleryMesh} from "@scenurgy/asset-sdk";
import {buildEquipmentBody} from "@scenurgy/characters-pack/equipment";
import wardrobe from "@scenurgy/wardrobe-pack/wearables";
import {crossings,deform,faces,nearestIndex,nearCrossing,parts,posed,take} from "../../../tools/ara-wardrobe/geometry-check";
import {measure} from "../../../apps/client/gallery/catalog";
const base={hair:"crop",maturity:0,african:.25,asian:.25,caucasian:.25};
const figures=[
  ["slim",1.6,.06,.08,0],["reference",1.74,.46,.5,0],["athlete",1.92,.38,.99,0],
  ["petite",1.48,.06,.1,1],["sports",1.68,.32,.83,1],["full",1.82,.94,.15,1]
] as const;
const cases=[
  ["bangles",[1920],["rightForearm","rightHand"]],
  ["gloves",[6792],["leftHand","leftForearm","rightHand","rightForearm"]],
] as const;
function shape(meshes:readonly GalleryMesh[],paint=false){
  const h=createHash("sha256");
  for(const m of meshes){
    if(!m.skin||!m.normals||!m.surfaceMap)throw Error("Incomplete original skinned draw");
    h.update(m.positions).update(m.normals).update(m.indices).update(m.skin.indices).update(m.skin.weights).update(m.surfaceMap.uv);
    if(paint)h.update(m.surfaceMap.rgba);
  }
  return h.digest("hex");
}
for(const [cut,counts,area] of cases)it("batch "+cut+" source, skin, gait, visible skin and supports", async()=>{
  const failures:string[]=[];
  for(const [name,height,fat,muscle,femininity] of figures){
    const id="wardrobe.ara-"+cut;
    const items=["wardrobe.ara-casual02-shorts","wardrobe.ara-crew-tee",id]
      .map(provider=>({provider,values:{texture:name==="reference"?"512":"256"}}));
    for(const lod of (name==="reference"?["near","mid","far"]:["near"])){
      try{
        const body=await buildEquipmentBody("human",{...base,height,fat,muscle,femininity,lod});
        const model=composeOutfit(body,wardrobe,items);
        measure(model);
        const draw=model.meshes.filter(m=>m.part.startsWith(id+"/"));
        expect(draw.every(m=>m.surfaceMap?.repeatV===true)).toBe(true);
        expect(draw.map(m=>m.indices.length/3)).toEqual(counts);
        expect(model.facts?.Equipped).toBe(items.length);
        if(name==="reference"&&lod==="near"){
          const recolored=composeOutfit(body,wardrobe,items.map(i=>i.provider===id?{...i,values:{...i.values,dye:0x53427b}}:i));
          const tinted=recolored.meshes.filter(m=>m.part.startsWith(id+"/"));
          expect(shape(tinted)).toBe(shape(draw));expect(shape(tinted,true)).not.toBe(shape(draw,true));
          expect(shape(composeOutfit(body,wardrobe,items).meshes.filter(m=>m.part.startsWith(id+"/")),true)).toBe(shape(draw,true));
        }
        const rig=body.model.rig;
        const regions=new Set(area.flatMap(k=>body.regions[k]??[]));
        const skin=parts(model.meshes.filter(m=>!m.part.startsWith("wardrobe.")),regions);
        const bare=parts(body.model.meshes,regions);
        const neighbours=model.meshes.filter(m=>m.part.startsWith("wardrobe.")&&!m.part.startsWith(id+"/"));
        const walk=humanMotion.compile(rig,{version:1,duration:1,seed:718,tracks:[{kind:"gait",id:"walk",speed:.58,cadence:1.65}]});
        for(const phase of lod==="near"?[-1,.25,.75]:[-1]){
          const pose=phase<0?undefined:posed(rig,walk.sample(phase));
          const cast=(m:GalleryMesh)=>pose?deform(m,rig,pose):m;
          const bodyFaces=faces(skin.map(cast)), source=faces(draw.map(cast));
          const layer=faces(neighbours.map(cast)), guide=faces(bare.map(cast));
          expect(bodyFaces.length).toBeGreaterThan(10);
          expect(source.length).toBe(counts.reduce<number>((a,b)=>a+b,0));
          const hits=crossings(source,bodyFaces);
          const contacts=crossings(source,layer);
          const nearest=nearestIndex(bodyFaces),unmasked=nearestIndex(guide);
          let depth=0,valid=0,clearance=Infinity,deep=0;
          for(const f of take(source,350)){
            const orig=unmasked(f.center,f.n,.035);
            if(orig){valid++;clearance=Math.min(clearance,orig.distance);}
            const target=nearest(f.center,f.n,.03);
            if(target&&nearCrossing(hits,target.point,.014)&&nearCrossing(hits,f.center,.014)){
              depth=Math.max(depth,-target.signed);
              if(target.signed<-.002)deep++;
            }
          }
          const row={cut,name,lod,phase,hits:hits.length,neighbor:contacts.length,deep,mm:+(depth*1000).toFixed(2),
             supportMm:+(clearance*1000).toFixed(2),samples:valid};
          console.log(JSON.stringify(row));
          if(!valid||clearance>.014||contacts.length||depth>.002||cut==="bangles"&&hits.length)failures.push(JSON.stringify(row));
        }
      }catch(e){
        console.log(JSON.stringify({cut,name,lod,hold:String(e).slice(0,180)}));
        failures.push(name+" "+lod+" "+String(e).slice(0,120));
      }
    }
  }
  expect(failures.slice(0,3),cut+" failing samples "+failures.length).toEqual([]);
},39000);
