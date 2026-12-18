import type {Ink,Survey,XZ,XYZ} from "../../../construction/observed-model";
import {piecewiseObservedRoof,type Plane} from "./analytic-observed-roof";
import type {GableRoof} from "./gable-roof";

const dot=(a:XZ,b:XZ)=>a[0]*b[0]+a[1]*b[1];
const cm=([x,z]:XZ):XZ=>[x*100,z*100];

/** A pair of clipped, differently elevated gables or stepped metal
 * sections. The shared riser closes the boundary between the two caps;
 * a loft is not approximated by a duplicate extrusion to the ground.
 * @param profile Direction, cap/eave heights and independent evidence.
 * @param outline One already registered, consistently wound exterior ring.
 * @param sourceFaces The original triangulation indices of that exterior.
 * @param id Stable semantic part identity scoped to the building.
 * @param d Survey sink and selected LOD.
 * @returns The standard slope/wall emitter; only the cap is emitted once. */
export function steppedGableRoof(profile:GableRoof,outline:readonly XZ[],sourceFaces:readonly number[],id:string,d:Survey){
 const step=profile.steppedGable,[a,b]=step?.divide.map(i=>outline[i])??[];
 if(!step||!a||!b||outline.length<4||new Set(profile.stationIds).size<2||
    !(profile.eaveM<step.lowerRidgeM&&step.lowerRidgeM<profile.ridgeM&&step.upperEaveM>=profile.eaveM&&step.upperEaveM<profile.ridgeM))
  throw Error("Invalid registered gable discontinuity "+id);
 const length=Math.hypot(b[0]-a[0],b[1]-a[1]),across=profile.across;
 if(length<.35||Math.abs(Math.hypot(...across)-1)>.001)throw Error("Invalid stepped roof frame "+id);
 const outward:XZ=[(b[1]-a[1])/length,(a[0]-b[0])/length];
 const sign=Math.sign(dot(outward,across))*(step.tallSide==="south"?-1:1);
 const axis:XZ=[sign*outward[0],sign*outward[1]],offsetM=dot(a,axis);
 function cap(side:number,eave:number,ridge:number):readonly Plane[]{
   const samples=outline.flatMap((p,i)=>{
    const q=outline[(i+1)%outline.length]!,x=(dot(p,axis)-offsetM)*side,y=(dot(q,axis)-offsetM)*side;
    const here=x>=-1e-8?[dot(p,across)]:[];
    if(x*y< -1e-16)here.push(dot(p,across)+(dot(q,across)-dot(p,across))*x/(x-y));
    return here;
   });
   const lo=Math.min(...samples),hi=Math.max(...samples),half=(hi-lo)*.5;
   if(!Number.isFinite(half)||half<.35)throw Error("Missing stepped roof half span "+id);
   const p=(ridge-eave)/half;
   return [[across[0]*p,across[1]*p,eave-lo*p],[-across[0]*p,-across[1]*p,eave+hi*p]];
 }
 // Floating-point centimetres are only an adapter to the analytic roof
 // shape. There is deliberately no rounding or rewrite of the source ring.
 const hull={id,h:profile.sourceHeightM,polys:[{rings:[outline.map(cm)],roof:sourceFaces}]};
 const roof=piecewiseObservedRoof(hull,profile.eaveM,{
   axis,offsetM,upper:cap(1,step.upperEaveM,profile.ridgeM),lower:cap(-1,profile.eaveM,step.lowerRidgeM),
 });
 const riserFinish=step.riserFinish;
 const edgeStart=new Map<XZ,number>(outline.map((p,i)=>[p,i]));
 let completed=false;
 function slope(){
   if(completed)return;
   completed=true;
   for(const [a,b,c] of roof.triangles){if(a&&b&&c)d.tri(id+".roof","steppedGableMetalRoof",profile.material,a,b,c,[0,1,0]);}
   for(const r of roof.risers??[])d.quad(id+".gableRiser","masonryGableStep",riserFinish,...r.points,r.outward);
 }
 function wall(face:string,start:XZ,_end:XZ,ink:Ink,normal:XYZ){
   const i=edgeStart.get(start),segments=i===undefined?undefined:roof.borders[i];
   // Each adjoining pair built by the analytic recipe is a separate interval
   // of the border. Never draw a spurious fourth wall through a room at a step.
   for(let j=1;segments&&j<segments.length;j+=2){
    const p=segments[j-1]!,q=segments[j]!,e=profile.eaveM;
    d.quad(face,"steppedGableClosure",ink,[p[0],e,p[2]],[q[0],e,q[2]],q,p,normal);
   }
 }
 return {slope,wall};
}
