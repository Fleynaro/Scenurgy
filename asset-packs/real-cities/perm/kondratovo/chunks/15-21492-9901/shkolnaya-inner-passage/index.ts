import type {Ink,Survey,XYZ,XZ} from "../../../../../construction/observed-model";
import built from "./passage.generated.json";
import source from "./passage.source.json";

export const shkolnayaInnerPassageBounds=built.bounds;
export const shkolnayaInnerPassageEvidence=source;
type Patch={kind:string;tris:number[][][]};
const cells:Readonly<Record<string,Readonly<Record<string,Patch>>>>=built.cells;
const tag="kondratovo.shkolnaya.inner.1562720968.";
const palette:Readonly<Record<string,[Ink,string,number]>>={
 walk:["footwayLinkPaving","signedInnerFootway",.12],
 landing:["stone","visibleEntryLanding",.25],
 step:["panelConcrete","visibleEntryStep",.18],
};
/** Short porch visible at the actual MapToGame entrance. This is separate
 * above-ground hardware; the building keeps its original footprint and
 * the adjacent apartment and city road meshes are not displaced. */
function porch(s:Survey){
 const q=built.porch,[x,z]=q.origin as [number,number],u=q.u as [number,number],n=q.n as [number,number];
 const p=(a:number,y:number,b:number):XYZ=>[x+a*u[0]+b*n[0],y,z+a*u[1]+b*n[1]];
 const k=tag+"door3092193",normal:XYZ=[n[0],0,n[1]];
 const cb=(a:number,y:number,b:number,w:number,h:number,l:number,ink:Ink,kind:string)=>
  s.box(k+"."+kind,kind,ink,p(a,y,b),u as XZ,n as XZ,w,h,l);
 // Only a supported canopy, not an enclosed fabricated vestibule.
 cb(0,2.77,.817,2.82,.14,1.614,"weatheredAnthraciteRoof","canopyRoof");
 cb(0,2.675,1.55,2.82,.12,.105,"mustardPanel","yellowEntryLintel");
 for(const a of [-1.22,1.22]){
  cb(a,1.465,1.46,.08,2.43,.08,"mustardPanel","yellowEntryPost");
  if(s.lod==="near"){
   for(const z of [.48,1.40])cb(a,.656,z,.036,.80,.037,"mustardPanel","entryRailPost");
   cb(a,.988,.94,.036,.035,.94,"mustardPanel","entryHandrail");
   cb(a,.604,.94,.034,.030,.94,"mustardPanel","entryHandrail");
  }
 }
 for(const [d,top,base] of [[1.55,.25,.18],[1.81,.18,.12]] as const)
  s.quad(k+".riser","visibleEntryRiser","panelConcrete",p(-1.36,base,d),p(1.36,base,d),p(1.36,top,d),p(-1.36,top,d),normal);
 // Close side views of the landing without adding hidden volumetric filler.
 for(const d of [-1,1]){
  const a=d*1.36;
  s.quad(k+".landingSide","visibleEntryRiser","stone",p(a,.12,.01),p(a,.12,1.55),p(a,.25,1.55),p(a,.25,.01),[u[0]*d,0,u[1]*d]);
 }
}
export function drawShkolnayaInnerPassage(s:Survey,cell?:string){
 let triangles=0,porches=0;
 const point=(p:number[],y:number):XYZ=>[p[0]!/1000,y,p[1]!/1000];
 for(const [k,plans] of Object.entries(cells)){
  if(cell!==undefined&&cell!==k)continue;
  for(const [id,q] of Object.entries(plans)){
   const [ink,kind,y]=palette[q.kind]!;
   for(const [a,b,c] of q.tris){
    s.tri(tag+id+"."+k,kind,ink,point(a!,y),point(b!,y),point(c!,y),[0,1,0]);
    triangles++;
   }
  }
 }
 if(s.lod!=="far"&&(cell===undefined||cell===built.porch.cell)){porch(s);porches=1;}
 return {triangles,porches};
}
