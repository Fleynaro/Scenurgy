import { describe, expect, it } from "vitest";
import { composeOutfit } from "@scenurgy/asset-runtime";
import { humanMotion } from "@scenurgy/animations-pack";
import { applyPose, composePoses, type AssetRig, type GalleryMesh, type LocalPose } from "@scenurgy/asset-sdk";
import { buildEquipmentBody } from "@scenurgy/characters-pack/equipment";
import wardrobe from "@scenurgy/wardrobe-pack/wearables";
import { shaftSections } from "@scenurgy/wardrobe-pack/fit-checks";

type P = readonly [number,number,number];
const boots="wardrobe.ara-shoes01";
const jeans="wardrobe.ara-male-casual01-jeans";
const shirt="wardrobe.ara-male-casual01-shirt";

function part(model:{meshes:readonly GalleryMesh[]}, key:string) {
  const found=model.meshes.find(m=>m.part===key);
  if(!found)throw Error("Missing authored footwear part "+key);
  return found;
}

function point(m:GalleryMesh,i:number):P {
  return [m.positions[3*i]??NaN,m.positions[3*i+1]??NaN,m.positions[3*i+2]??NaN];
}
function corners(m:GalleryMesh) {
  return Array.from(m.indices,j=>point(m,j));
}
function distance(a:P,b:P) {return Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);}

function sample(rig:AssetRig,seat:boolean) {
  const frame=humanMotion.compile(rig,{version:1,duration:1,seed:82,tracks:[
    {kind:"pose",id:"legs",rotations:seat?
      {leftThigh:[0.81,0.02,0],rightThigh:[0.75,0,0],leftShin:[-0.76,0,0],rightShin:[-0.69,0,0],leftFoot:[0.14,0,0]}:
      {leftThigh:[0.33,0.02,0],rightThigh:[-0.25,0,0],leftShin:[-0.38,0,0],rightShin:[-0.2,0,0],leftFoot:[-0.19,0,0]},
    },
  ]}).sample(0.62);
  const poses:LocalPose[]=[];
  for(const [i,j] of rig.joints.entries()){
    const pos=frame.positions[i],rot=frame.rotations[i],parent=poses[j.parent];
    if(!pos||!rot)throw Error("Missing posed rig part");
    poses.push({position:pos,rotation:parent?composePoses(parent,{position:[0,0,0],rotation:rot}).rotation:rot});
  }
  return poses;
}

function moved(m:GalleryMesh,rig:AssetRig,poses:readonly LocalPose[]) {
  const p=m.positions.slice(),skin=m.skin;
  if(!skin)throw Error("Missing shoe deformation");
  for(const j of new Set(m.indices)){
    const old=point(m,j),combined=[0,0,0] as [number,number,number];
    for(let lane=4*j;lane<4*j+4;lane++){
      const w=skin.weights[lane]??0,i=skin.indices[lane]??-1;
      if(!w)continue;
      const rest=rig.joints[i]?.at,trf=poses[i];
      if(!rest||!trf)throw Error("Missing skin lane");
      const q=applyPose([old[0]-rest[0],old[1]-rest[1],old[2]-rest[2]],trf);
      for(const d of [0,1,2] as const)combined[d]+=q[d]*w;
    }
    p.set(combined,3*j);
  }
  return {...m,positions:p};
}

describe("authored Ara boot layering below the actual jeans cuff",()=>{
  for(const [height,fat,muscle,femininity] of [[1.6,.06,.08,0],[1.74,.46,.50,0],[1.82,.94,.15,1]] as const){
    it("keeps leather exact and adapts only independently worn sock geometry: "+String(height),async()=>{
      const body=await buildEquipmentBody("human",{lod:"near",height,fat,muscle,femininity});
      const pair=composeOutfit(body,wardrobe,[{provider:boots,values:{texture:"256"}}]);
      const worn=composeOutfit(body,wardrobe,[boots,shirt,jeans].map(provider=>({provider,values:{texture:"256"}})));
      const boot=part(worn,boots+"/garment.surface"),original=part(pair,boots+"/garment.surface");
      const sock=part(worn,boots+"/sock.surface"),under=part(pair,boots+"/sock.surface");
      const trousers=part(worn,jeans+"/garment.surface");
      expect(boot.indices.length/3+sock.indices.length/3).toBe(3320);
      expect(corners(boot)).toEqual(corners(original));
      expect(boot.surfaceMap?.rgba).not.toEqual(sock.surfaceMap?.rgba);
      const adjusted=corners(sock),plain=corners(under);
      const indices=adjusted.flatMap((p,i)=>{
        const source=plain[i];
        return p[0]>0&&source&&distance(p,source)>0.0003?[i]:[];
      });
      expect(indices.length).toBeGreaterThan(2);
      const rig=body.model.rig,ankle=rig.joints.findIndex(j=>j.id==="leftFoot"),
        knee=rig.joints.findIndex(j=>j.id==="leftShin");
      for(const frame of [undefined,sample(rig,false),sample(rig,true)]){
        const a=frame?frame[ankle]?.position:rig.joints[ankle]?.at;
        const q=frame?frame[knee]?.position:rig.joints[knee]?.at;
        if(!a||!q)throw Error("Missing lower-leg pose");
        const after=frame?moved(sock,rig,frame):sock, before=frame?moved(under,rig,frame):under;
        const legs=frame?moved(trousers,rig,frame):trousers;
        const depth=(m:GalleryMesh)=>shaftSections([legs],a,q,indices.map(i=>point(m,m.indices[i]??-1)))
          .flatMap(w=>w?[w.depth]:[]);
        const prior=depth(before),current=depth(after);
        expect(current.length).toBeGreaterThan(2);
        expect(Math.min(...current)).toBeGreaterThan(frame?-0.009:-0.003);
        expect(Math.min(...current)).toBeGreaterThan(Math.min(...prior)-0.001);
      }
      const bareBoot=composeOutfit(body,wardrobe,[{provider:boots,values:{texture:"256"}}]);
      expect(corners(part(bareBoot,boots+"/sock.surface"))).toEqual(plain);
    },12000);
  }
});
