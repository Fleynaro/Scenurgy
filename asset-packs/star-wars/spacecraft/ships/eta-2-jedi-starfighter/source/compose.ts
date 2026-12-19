import type { GalleryAnalyticPaint, GalleryMesh, GalleryModel } from "@scenurgy/asset-sdk";
import { validateMechanismManifest, type MechanismOutput, type MechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import { withAstromech } from "../../../shared/astromech-bay";
import { fittings } from "./fittings";
import { type Coat, loadKit } from "./kit";
import { at, normal, unit, type Point } from "./math";
import { fitDome, tuple } from "./resident";
import type { ExactSettings } from "./settings";

type Finish = Pick<GalleryMesh,"material"|"color"|"metallic"|"roughness"|"stock"|"weathering"|
 "weatheringScale"|"stockStrength"|"emission"|"opacity"|"clearFinish"|"analyticPaint">;
interface Batch {
 readonly part:string;
 readonly finish:Finish;
 readonly a:number[];
 readonly n:number[];
 readonly t:number[];
}
/** @param color - Packed sRGB24; preview handles the ordinary material conversion. */
const rgb = (color:number):Point=>[(color>>>16&255)/255,(color>>>8&255)/255,(color&255)/255];
/** @param color - Packed sRGB24 for the frozen v9 analytic enamel plugin. */
function linear(color:number):Point {
 const [r,g,b]=rgb(color);return [r**2.2,g**2.2,b**2.2];
}
/** @param p - Checked paint controls. @param kind - One explicitly authored paint domain. */
function enamel(p:ExactSettings,kind:"eta2-skin"|"eta2-foil"):GalleryAnalyticPaint {
 return kind==="eta2-skin"
  ? {kind, base:[...linear(p.bodyColor),p.length/5.47], enamel:[...linear(p.paintColor),p.stripe/100],
    controls:[+p.insignia,p.bands,+p.seams,p.wear/100]}
  : {kind, base:[...linear(p.frameColor),p.length/5.47], enamel:[...linear(p.foilColor),1],
    controls:[2,p.struts,p.sweep,p.wear/100]};
}
/** @param p - Complete admitted v9 settings. @returns Finish per semantic surface coat. */
function paintwork(p:ExactSettings):Readonly<Record<Coat,Finish>> {
 const swatch=(material:Coat,color:number,metallic:number,roughness:number,stock?:GalleryMesh["stock"],
               params:Partial<Finish>={}):Finish=>({
   material:"eta."+material,color:rgb(color),metallic,roughness,
   ...(stock?{stock,weathering:p.wear/350,weatheringScale:12}:{}),...params,
 });
 const gloss=.68-.0041*p.polish;
 return {
   hull:swatch("hull",p.bodyColor,.26,gloss,"enamel",{stockStrength:.72,analyticPaint:enamel(p,"eta2-skin")}),
   shell:swatch("shell",p.bodyColor,.28,gloss,"metal",{stockStrength:.25}),
   liner:swatch("liner",0x242629,.26,.62,"metal",{stockStrength:.25}),
   foil:swatch("foil",p.foilColor,.29,gloss,"enamel",{analyticPaint:enamel(p,"eta2-foil")}),
   bearing:swatch("bearing",0x393b3d,.49,.49,"metal"),
   glass:swatch("glass",p.lensColor,.22,.155,undefined,{opacity:p.opacity*.01,clearFinish:.85}),
   frame:swatch("frame",p.frameColor,.36,.44,"metal",{stockStrength:.23}),
   cushion:swatch("cushion",p.seatColor,.04,.78,"foam"),
   collar:swatch("collar",p.insertColor,.48,.43,"metal"),
   lamp:swatch("lamp",0xa7d1ec,.05,.32,undefined,{emission:1.53}),
   amber:swatch("amber",0xfa4123,.12,.34,undefined,{emission:1.41}),
   glow:swatch("glow",p.exhaust?p.glowColor:0x273540,.19,.435,undefined,{emission:p.exhaust*.034}),
 };
}
/** @param part - Scene-local rigid owner. @param pivot - Scaled metres.
 * @param axis - Canonical unit rotation axis. @param degrees - Full travel. */
const hinge=(part:string,pivot:Point,axis:Point,degrees:number):MechanismOutput=>
 ({part,pivot,axis,kind:"hinge",radians:degrees*Math.PI/180});
/** @param p - Admitted start pose. @param scale - metres per source metre. */
function manifest(p:ExactSettings,scale:number):MechanismManifest {
 const at=([x,y,z]:Point):Point=>[x*scale,y*scale,z*scale];
 return {schemaVersion:1,controls:[
  {id:"canopy",label:"Canopy",initial:p.canopy/68,durationTicks:52,
    outputs:[hinge("lid",at([0,.617*p.cabinHeight/100,-1.405]),[1,0,0],-68)]},
  ...[1,-1].map((s)=>{
   const leaf=s>0?"upper":"lower";
   return {id:leaf+"-radiators",label:s>0?"Upper radiators":"Lower radiators",
    initial:(s>0?p.upperFoils:p.lowerFoils)/100, durationTicks:75,
    endpointLabels:["Folded","Deployed"] as const,
    outputs:[-1,1].map(a=>hinge((a>0?"starboard.":"port.")+leaf,
      at([a*2.022*p.span/100,-.466,-.23+p.sweep]),[0,0,1],-a*s*100))};
  }),
 ]};
}
/**
 * @param p - Independent shapes in the stable inspector schema.
 * @param S - metres per source metre. @param owner - Semantic island.
 * @param coat - Finish domain. @returns A local shape map, exact at default.
 */
function transform(p:ExactSettings,S:number,owner:string,coat:Coat) {
 const leaf=owner.endsWith(".upper")||owner.endsWith(".lower");
 const blade=owner.includes("wing")||owner.includes("fork");
 const aft=owner==="capsule"||owner.startsWith("capsule.")||owner==="lid"||owner.startsWith("canopy.");
 return ([x,y,z]:Point):Point=>{
  const a=Math.abs(x),sign=Math.sign(x);
  if(aft&&y>0)y*=p.cabinHeight/100;
  if(owner==="lid"&&coat==="frame"&&Math.abs(x)>.321)x*=1+(p.frame-100)*.00035;
  if(owner==="cockpit.seat")z+=p.seatSlide*.001;
  if(owner.endsWith(".grip"))x+=sign*(p.gripSpacing-482)*.0005;
  if(owner==="viewport"&&p.ribs===8&&coat==="frame")z=.216+(z-.216)*p.frame/100;
  if(blade||leaf){
    const outer=Math.min(1,Math.max(0,(a-1.05)/.89)),nose=Math.min(1,Math.max(0,(z-.9)/1.59));
    x+=sign*2.022*(p.span/100-1)*outer;
    z+=p.sweep*outer;
    if(leaf) {
       const chord=Math.max(0,2.022-a);
       x+=sign*chord*(1-p.foilWidth/100);
       z+=chord*(p.taper-65)*.0024*Math.max(0,-z);
    } else if(nose) {
       x+=sign*nose*(p.forkGap-100)*.00226;
       y+=nose*p.lift;
       y+=nose*(y+.18)*.01*(p.depth-100);
       if(owner.endsWith(".lip"))x+=sign*nose*.000075*(p.edgeBevel-100);
    }
  }
  return [x*S,y*S,z*S];
 };
}
/** @param v - Owned point or direction. @param angle - radians.
 * @param axis - X moves the visor, Z moves the outer laminates.
 * @param pivot - Optional displacement origin, zero for a direction. */
function rotated(v:Point,angle:number,axis:readonly[number,number,number],pivot:readonly[number,number,number]=[0,0,0]):Point {
 const c=Math.cos(angle),s=Math.sin(angle);
 const u=axis[0]===1?1:0,j=u===1?2:1;
 const x=v[u]-pivot[u],y=v[j]-pivot[j];
 v[u]=x*c-y*s+pivot[u]; v[j]=x*s+y*c+pivot[j];
 return v;
}
/** @param meshes - Fresh local draw buffers. @param mechanics - Same angles the Gallery applies relative to this pose. */
function pose(meshes:readonly GalleryMesh[],mechanics:MechanismManifest):void {
 for(const c of mechanics.controls) if(c.initial!==0) for(const output of c.outputs) {
   if(output.kind!=="hinge")throw Error("Unexpected Eta-2 translation");
   const {part,pivot,axis,radians}=output;
   for(const draw of meshes) if(draw.part===part) {
     const n=draw.normals;
     if(!n)throw Error("Eta-2 normals are required");
     for(let i=0;i<draw.positions.length/3;i++){
        draw.positions.set(rotated(tuple(draw.positions,i),c.initial*radians,axis,pivot),i*3);
        n.set(rotated(tuple(n,i),c.initial*radians,axis),i*3);
     }
   }
 }
}
/**
 * @param p - Fully admitted exact v9 model settings from the stable Models editor.
 * @returns Actual body, optional independent resident and three live control domains.
 * Geometry stock remains immutable; returned draws are worker-transferable.
 */
export async function buildSourceEta(p:ExactSettings):Promise<GalleryModel> {
 const level=p.lod==="near"?0:p.lod==="mid"?1:2;
 const {kits,outline}=await loadKit(level);
 const S=p.length/5.47;
 const paints=paintwork(p),mechanisms=manifest(p,S);
 const batches=new Map<string,Batch>();
 const berth={x:p.portSocket?-.740:.740,z:.530,scale:.42,floor:-.407,
   outline:outline.map(([x,y,z]):Point=>[p.portSocket?-x:x,y,z])};
 const bucket=(part:string,coat:Coat):Batch=>{
   const key=part+"/"+coat;
   const existing=batches.get(key);
   if(existing)return existing;
   const out:Batch={part,finish:paints[coat],a:[],n:[],t:[]};
   batches.set(key,out);
   return out;
 };
 const triangle=(owner:string,coat:Coat,points:[Point,Point,Point])=>{
   const d=bucket(owner,coat),n=unit(normal(...points));
   for(const v of points){d.t.push(d.a.length/3);d.a.push(...v.map(x=>x*S));d.n.push(...n);}
 };
 for(const kit of kits) {
   const {i,g,F,points,n,coat}=kit;
   let part=kit.owner;
   // The original rib set is visible only in the default Near seat.
   // Custom backrest counts retain the procedural bolsters rather than
   // stacking two independent layers in the same space.
   if(level===0&&i===1&&part==="cockpit.seat"&&p.seatRibs!==8&&
     ((g>=84&&g<=96)||g===161||g===163))continue;
   if(!p.upholstery&&["cockpit.seat","port.grip","starboard.grip","port.console",
     "starboard.console","cockpit.trim"].includes(part))continue;
   if(p.ribs!==8&&part==="viewport")continue;
   const flip=p.portSocket&&i===0&&[67,299,110].includes(g);
   if(flip&&part.endsWith(".wing"))part=part.startsWith("port.")?"starboard.wing":"port.wing";
   const orient=flip?([x,y,z]:Point):Point=>[-x,y,z]:(v:Point)=>v;
   const map=transform(p,S,part,coat),dest=bucket(part,coat),remap=new Map<number,number>();
   for(const [a,b,c] of F) for(const v of flip?[a,c,b]:[a,b,c]) {
     let k=remap.get(v);
     if(k===undefined) {
       k=dest.a.length/3;remap.set(v,k);
       dest.a.push(...map(orient(at(points,v))));dest.n.push(...orient(tuple(n,v)));
     }
     dest.t.push(k);
   }
 }
 fittings(triangle,p,level,berth);
 const meshes:GalleryMesh[]=[...batches.values()].map(({part,finish,a,n,t})=>{
   if(a.length>=3*65536||!t.length)throw Error("Invalid Eta-2 render batch");
   return {part,...finish,positions:Float32Array.from(a),normals:Float32Array.from(n),indices:Uint16Array.from(t)};
 });
 validateMechanismManifest(mechanisms,new Set(meshes.map(m=>m.part)));
 pose(meshes,mechanisms);
 const point:Point=[berth.x*S,(berth.floor+.765*berth.scale)*S,berth.z*S];
 const child=withAstromech({meshes:[]},p,point,berth.scale*S,level,"standalone");
 fitDome(child.meshes,point,berth.floor,S);
 const residents=child.meshes;
 let radius=0,floor=Infinity;
 for(const m of residents)for(let i=0;i<m.positions.length;i+=3) {
   radius=Math.max(radius,Math.hypot(at(m.positions,i)-point[0],at(m.positions,i+2)-point[2])/S);
   floor=Math.min(floor,at(m.positions,i+1)/S);
 }
 if(radius>.177||(p.astromech&&Math.abs(floor-berth.floor)>.00001))
   throw Error("Eta-2 resident outside the admitted berth");
 return {
  meshes:[...meshes,...residents],presentation:"space",mechanisms,stage:{profile:"orbit"},
  // Cosmetic emission only. Bind to the actual native glass owner and
  // derive tint from its admitted stock, retaining the exact cold v9 colour.
  emissionControls:[{
   kind:"emission",id:"power",path:["engines"],label:"Engine power",
   initial:p.exhaust/100,durationTicks:32,
   parts:["port.exhaust","starboard.exhaust"],
   ratings:[{material:"eta.glow",emission:3.4}],
  }],
  facts:{LOD:p.lod,Airframe:meshes.reduce((t,m)=>t+m.indices.length/3,0),
         Installed:child.facts?.Resident??"Empty",Pose:"authored",Source:"Verified source mesh · v9"},
 };
}

