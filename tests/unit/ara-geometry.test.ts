import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {describe,it,expect} from "vitest";
import {faceChannels, defaults, parameters, resolveSpecies, characterEyes} from "@scenurgy/characters-pack";
import {buildEquipmentBody} from "@scenurgy/characters-pack/equipment";
import {humanMotion} from "@scenurgy/animations-pack";
import {performer} from "../../apps/client/games/performer";
import {basis,bytes,read,Anatomy,araDraft,partition,skin} from "@scenurgy/characters-pack/native";
import type {V} from "@scenurgy/asset-sdk/skinned-mesh";

/** @param values - Independent appearance controls. */
const make=(values:object)=>new Anatomy(resolveSpecies(parameters(values)));

describe("Ara CC0 source identity",()=>{
 it("retains only signed body and native target fields",()=>{
   const manifest=JSON.parse(readFileSync("asset-packs/characters/human/generated/provenance.json","utf8")) as {
     streamsSha256:Record<string,string>; channels:Record<string,string[]>; releaseSha256:string;
   };
   expect(manifest.releaseSha256).toBe("148b8dc2f63977d4f9264d190b672499e2fa9a75ba4dd8ffa1cc68de5fdcfe5d");
   for(const [name,digest] of Object.entries(manifest.streamsSha256)){
     expect(createHash("sha256").update(bytes(name)).digest("hex"),name).toBe(digest);
   }
   expect(Object.values(manifest.channels).flat().some(k=>/child|baby|proxy|outfit|\.png/iu.test(k))).toBe(false);
   expect(basis().length).toBe(19158*3);
 });
 it("retains source indices and stable semantic areas at every reduction",()=>{
   for(const level of [0,1,2] as const){
     const areas=partition(level);
     const all=[...areas.values()].flatMap(row=>row.indices);
     const used=new Set(all);
     expect(used.has(19157)).toBe(false);
     if(level===0)expect(used.size).toBe(13380);
     expect(all.length/3).toBe([26756,12400,4800][level]);
     for(const id of ["abdomen","chest","leftForearm","rightThigh","pelvis","ear.left","ear.right","nose","neck"]){
       expect(areas.get(id)?.indices.length,id).toBeGreaterThan(0);
     }
     for(const id of used){
       const row=skin(id);
       if(typeof row==="string"||id>13379||row.length>4||Math.abs(row.reduce((n,[,v])=>n+v,0)-1)>1e-7)
         throw Error("Bad bind row "+String(id));
     }
   }
 });
 it("blends the same deformed source IDs continuously without affecting the opposite ancestry or wardrobe controls",()=>{
   const common=make(defaults);
   const zero=make({african:0,asian:0,caucasian:0});
   expect(Buffer.from(zero.points.buffer).equals(Buffer.from(common.points.buffer))).toBe(true);
   for(const legacy of [{top:"suit"},{bottom:"slacks"},{shoes:"oxfords"},{headwear:"cap"},{gloves:"full"},{topColor:0x123456}]){
      expect(()=>make(legacy)).toThrow();
   }
   for(const edits of [{fat:1},{muscle:1},{femininity:1},{african:1,asian:0,caucasian:0},{asian:1,caucasian:0,african:0},{chinWidth:0},{lynx:0.7,highElf:0.3}]){
     const other=make(edits);
     let delta=0;
     for(let i=0;i<13380*3;i++)delta=Math.max(delta,Math.abs(read(common.points,i)-read(other.points,i)));
     expect(delta).toBeGreaterThan(0.0005);
     expect(other.left[0]).toBeGreaterThan(other.right[0]);
   }
   const a=make({fat:0.5-1e-7}), b=make({fat:0.5+1e-7});
   expect(a.points.every((v,i)=>Math.abs(v-read(b.points,i))<0.00001)).toBe(true);
 });
});

describe("Scenurgy animation ABI on Ara geometry",()=>{
 for(const controls of [
  {femininity:0.04,fat:0.11,african:0.9,asian:0.1,caucasian:0},
  {femininity:1,fat:0.73,african:0,asian:0.88,caucasian:0.12},
 ]) it("drives the signed face, bind and motion palette "+String(controls.femininity),()=>{
   const shape=resolveSpecies(parameters(controls));
   const d=araDraft(shape);
   expect(d.joints.length).toBe(61);
   expect(d.joints[0]).toMatchObject({id:"hips",parent:-1});
   expect(d.joints.filter(j=>j.id.endsWith("Roll"))).toHaveLength(8);
   expect(d.joints.filter(j=>/\d$/u.test(j.id))).toHaveLength(30);
   for(const level of [0,1,2] as const){
     const current=araDraft(shape),geometry=current.render(level,new AbortController().signal);
     expect(current.joints).toEqual(d.joints);
     const energy=new Map<string,number>();
     const moments=new Map<string,number>();
     let corrected=0;
     for(const draw of geometry){
       const direct=draw.skin?.morphs.find(row=>row.channel==="jawOpen"&&!row.modulator);
       const delta=new Map<number,number>();
       if(direct)for(const [k,id] of direct.vertices.entries())delta.set(id,read(direct.deltas,k*3+1));
       for(const action of draw.skin?.morphs??[]){
         for(const [k,id] of action.vertices.entries()){
           const amount=Math.hypot(...action.deltas.subarray(3*k,3*k+3));
           if(action.modulator){
             if(action.channel==="jawOpen"&&action.modulator==="mouthClose"){
               const open=delta.get(id)??0;
               if(open<-0.004&&Math.abs(open+read(action.deltas,3*k+1))<0.001)corrected++;
             }
             continue;
           }
           const key=action.channel;
           energy.set(key,(energy.get(key)??0)+amount);
           moments.set(key,(moments.get(key)??0)+read(draw.positions,3*id)*amount);
         }
       }
     }
     for(const key of faceChannels)expect(energy.get(key),key).toBeGreaterThan(0);
     for(const action of ["eyeBlink","eyeLookIn","mouthSmile"]){
       expect(moments.get(action+"Left"),action).toBeGreaterThan(0);
       expect(moments.get(action+"Right"),action).toBeLessThan(0);
     }
     expect(corrected).toBeGreaterThan(0);
   }
 });
 it("binds passengers and the live driver in first person without losing the body",async()=>{
   for(const level of [0,1,2]){
     const driver=await performer(true,level);
     expect(driver.rig.joints.length).toBe(61);
     expect(driver.firstPerson?.bodyIndices).toBeGreaterThan(0);
     expect(driver.firstPerson?.bodyIndices).toBeLessThan(driver.mesh.indices.length);
     expect(driver.firstPerson?.eye[1]).toBeGreaterThan(1.55);
     expect((await performer(false,level)).firstPerson).toBeUndefined();
   }
 });
 it("uses the measured socket for equipment and compatible walking / seated movement",async()=>{
   const body=await buildEquipmentBody("human",{lod:"mid"});
   const rig=body.model.rig;
   expect(body.anchors.leftEye?.at[1]).toBeCloseTo(characterEyes(defaults).left[1],7);
   expect(rig.channelSet).toBe("ARKit");
   expect(rig.channels).toEqual(faceChannels);
   expect(rig.expressions).toHaveLength(8);
   const index=(id:string)=>rig.joints.findIndex(j=>j.id===id);
   const length=(a:V,b:V)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
   for(const request of [
     {version:1,duration:1,seed:82,tracks:[{kind:"gait",id:"walk",speed:0.62,cadence:1.67}]} as const,
     humanMotion.presets.find(row=>row.id==="pedal")?.request,
   ]){
     if(!request)throw Error("Missing seated evaluation");
     const motion=humanMotion.compile(rig,request);
     for(const phase of [0,0.25,0.5,0.75,1]){
       const sample=motion.sample(request.duration*phase);
       for(const [p,q] of [["leftUpperArm","leftForearm"],["rightShin","rightFoot"],["leftForearm","leftHand"]] as const){
         const a=index(p),b=index(q);
         expect(length(read(sample.positions,a),read(sample.positions,b))).toBeCloseTo(length(read(rig.joints,a).at,read(rig.joints,b).at),6);
       }
     }
   }
 });
});
