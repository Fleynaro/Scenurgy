import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { humanMotion } from "@scenurgy/animations-pack";
import { composeOutfit } from "@scenurgy/asset-runtime";
import type { GalleryMesh, MotionRequest } from "@scenurgy/asset-sdk";
import { buildEquipmentBody } from "@scenurgy/characters-pack/equipment";
import wardrobe from "@scenurgy/wardrobe-pack/wearables";
import { crossings, deform, faces, nearestIndex, posed, type Point } from "../../../tools/ara-wardrobe/geometry-check";

const matrix: {
  base: Record<string, number | string>;
  figures: { id:string; height:number; fat:number; muscle:number; femininity:number }[];
  sheets: {id:string; source:string; quads:number; ids:string[]}[];
} = JSON.parse(readFileSync("tools/ara-wardrobe/review-matrix.json","utf8"));
const providerId = (name:string) => "wardrobe.ara-"+name;
const jeans = providerId("male-casual01-jeans");
const equip = (provider:string) => ({provider,values:{texture:"256"}});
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


import { prepareSeatedHandContact, seatedContactScene, seatedTriangleDepth } from "../../../apps/client/gallery/motion/seat-support";

it("does not opt unrelated motion actions into a surface solve",async()=>{
  const rig=(await buildEquipmentBody("human",{...matrix.base,lod:"near"})).model.rig;
  for(const preset of humanMotion.presets.filter(x=>x.id!=="seat")){
    expect(prepareSeatedHandContact(preset.request,rig,[])).toBeUndefined();
    expect(seatedContactScene(preset.request)).toBe(preset.request);
  }
});
for(const {id,...figure} of matrix.figures.filter(p=>["full","athlete"].includes(p.id))) it("rests the real wrist over either actual lower garment: "+id,async()=>{
  const body=await buildEquipmentBody("human",{...matrix.base,...figure,lod:"near"});
  const rig=body.model.rig,r=body.target.stature/1.74;
  const seat=humanMotion.presets.find(x=>x.id==="seat")!;
  const seatProgram=humanMotion.compile(rig,seat.request);
  const scaffold=seatedContactScene(seat.request);
  expect(scaffold.props?.some(p=>p.id==="seat-left-thigh-surface")).toBe(false);
  const torso=providerId("male-casual01-shirt"),low=providerId("shoes02");
  { const lower=jeans;
    const model=composeOutfit(body,wardrobe,[torso,lower,low].map(equip));
    if(id==="athlete"){
      // Reproduce the older signed intrusion before assessing this new
      // authored rest pose: never let a higher fallback erase the exact
      // original witness from the broad phase.
      const altered:MotionRequest={...seat.request,props:seat.request.props!.map(p=>
        p.id==="seat-left-thigh-surface"?{...p,target:{...p.target,at:[.18,.694,-.068]}}:p)};
      const seen=new Set<number>();
      const use=prepareSeatedHandContact(altered,rig,model.meshes,x=>seen.add(x.face));
      expect(use).toBeDefined();
      use?.(humanMotion.compile(rig,altered),2.73);
      const witnesses=[15467,15484,15485];
      console.log("SEAT-SIGNED",JSON.stringify({id,lower,total:seen.size,witnesses:witnesses.map(f=>[f,seen.has(f)])}));
      for(const f of witnesses)expect.soft(seen.has(f),"original indexed signed body witness "+String(f)).toBe(true);
    }
    const resolve=prepareSeatedHandContact(seat.request,rig,model.meshes);
    if(!resolve)throw Error("Actual clothed thigh/wrist adapter was not installed");
    const expose=model.meshes.filter(p=>p.skin&&!p.part.startsWith("wardrobe."));
    const legs=model.meshes.filter(p=>p.part.startsWith(lower+"/"));
    const wrist=rig.joints.findIndex(j=>j.id==="leftHand");
    let previous=0;
    for(const t of [2.34,2.38,2.42,2.46,2.5,2.54,2.58,2.62,2.66,2.70,2.74,2.78,2.82]){
      const raw=seatProgram.sample(t),posed=resolve(seatProgram,t);
      const y=(posed.positions[wrist]?.[1]??NaN)-(raw.positions[wrist]?.[1]??NaN);
      console.log("SEAT-ONSET",JSON.stringify({id,lower,t,y,jump:Math.abs(y-previous)}));
      expect.soft(Math.abs(y-previous),JSON.stringify({id,lower,t,y,previous})).toBeLessThanOrEqual(.025*r);
      previous=y;
    }
    for(const t of [2.62,2.73,3.05,4.2]){
      const before=seatProgram.sample(t),after=resolve(seatProgram,t);
      const original=posed(rig,before),adapted=posed(rig,after);
      for(const name of ["hips","leftThigh","rightThigh","leftShin","rightShin","rightHand"]){
        const k=rig.joints.findIndex(j=>j.id===name);
        expect(adapted[k],name).toEqual(original[k]);
      }
      const b=original[wrist]!.position,a=adapted[wrist]!.position;
      expect(Math.hypot(b[0]-a[0],b[2]-a[2])).toBeLessThan(.012*r);
      expect(Math.abs(b[1]-a[1])).toBeLessThan(.10*r);
      const pose=(m:readonly GalleryMesh[],f:typeof adapted)=>faces(m.map(p=>deform(p,rig,f)));
      const base=contact(pose(legs,original),pose(expose,original),r);
      const next=contact(pose(legs,adapted),pose(expose,adapted),r);
      console.log("SEAT-CONTACT",JSON.stringify({id,lower,t,from:b,to:a,before:base.mm,after:next.mm,
        overlap:next.crossings,status:after.targets.find(p=>p.id==="rest")?.error}));
      expect.soft(next.mm,JSON.stringify({id,t,lower,next})).toBeLessThanOrEqual(5*r);
    }
  }
},30000);

it("finds height through the interior of a triangle and on a vertical indexed seam",()=>{
  const thigh:readonly [Point,Point,Point]=[[0,0,0],[0,0,1],[1,0,0]];
  // No hand corner projects inside the thigh; the support lies under its interior.
  const hand:readonly [Point,Point,Point]=[[-1,-.020,-1],[2,-.020,-1],[.2,-.020,2]];
  expect(seatedTriangleDepth(hand,thigh,.12)).toBeCloseTo(.020);
  // The hand projection has zero area, but the actual hand triangle does not.
  const vertical:readonly [Point,Point,Point]=[[.4,-.02,-1],[.4,.04,-1],[.4,-.02,2]];
  expect(seatedTriangleDepth(vertical,thigh,.12)).toBeCloseTo(.020);
  const unsupported:readonly [Point,Point,Point]=[[2,-.020,-1],[3,-.020,-1],[3,-.020,2]];
  expect(seatedTriangleDepth(unsupported,thigh,.12)).toBeUndefined();
});
