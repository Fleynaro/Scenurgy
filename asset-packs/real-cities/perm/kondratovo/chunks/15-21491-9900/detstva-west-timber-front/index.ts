import type {Survey,XZ,XYZ} from "../../../../../construction/observed-model";

/** Three public panorama angles agree on this gable. The lower frontage is
 * hidden by a solid fence; its position, openings and landscaping are not inferred. */
export const westDetstvaTimberFront={
 id:"3115354017",sourceRow:508,sourceTile:"15/21491/9900",
 stations:[1759223096,1759223102,1759223135], // panorama IDs, no photos in the pack
 northGableEdge:0,ridgeM:6,eaveM:3.37,
} as const;

type Envelope={readonly walls:readonly (readonly number[])[];readonly tops:readonly (readonly number[])[];readonly plans:readonly (readonly number[])[]};

/** Face a single immutable cadastral owner. Use the original four wall edges
 * for the eave and ridge endpoints; estimated eaves do not change the stored
 * footprint, cadastral height, owner cell, or projected overview. */
export function drawWestDetstvaTimberFront(d:Survey,id:string,envelope:Envelope,origin:XZ):boolean{
 const p=westDetstvaTimberFront;
 if(id!==p.id||envelope.walls.length!==4||envelope.tops.length!==2||envelope.plans.length||
    envelope.walls.some(([lo,hi])=>lo!==0||hi!==p.ridgeM)||envelope.tops.some(([y])=>y!==p.ridgeM))return false;
 const ring=envelope.walls.map(w=>[w[2]!,w[3]!] as XZ);
 const at=(i:number)=>ring[i%ring.length]!;
 const mid=(a:XZ,b:XZ):XZ=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
 const local=([x,z]:XZ,y:number):XYZ=>[x-origin[0],y,z-origin[1]];
 const eave=(a:XZ)=>local(a,p.eaveM);
 const e=p.northGableEdge,m=mid(at(e),at(e+1)),peak=local(m,p.ridgeM),back=local(mid(at(e+2),at(e+3)),p.ridgeM);
 const k="kondratovo.detstva.west-front.b"+id;
 for(let i=0;i<4;i++){
  const a=at(i),b=at(i+1),n:XYZ=[b[1]-a[1],0,a[0]-b[0]];
  d.quad(k+".wall"+i,"occludedTimberBody","shopWalnut",local(a,0),local(b,0),eave(b),eave(a),n);
  if(i===e||i===(e+2)%4)d.tri(k+".gable"+i,"observedTimberGable","shopWalnut",eave(a),eave(b),i===e?peak:back,n);
 }
 const up:XYZ=[0,1,0];
 d.quad(k+".roof","observedColdGreyRoof","weatheredAnthraciteRoof",eave(at(e+1)),eave(at(e+2)),back,peak,up);
 d.quad(k+".roof","observedColdGreyRoof","weatheredAnthraciteRoof",eave(at(e+3)),eave(at(e)),peak,back,up);
 if(d.lod!=="far"){
  const a=at(e),b=at(e+1),dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz),u:XZ=[dx/l,dz/l],n:XZ=[dz/l,-dx/l];
  // The crop shows a narrow pale vertical patch, not enough to classify it as a window or door.
  const [x,y,z]=local(m,p.eaveM+1.01);
  d.box(k+".pale-infill","observedPaleGableInfill","creamSlat",[x+n[0]*.017,y,z+n[1]*.017],u,n,.59,1.31,.026);
 }
 return true;
}
