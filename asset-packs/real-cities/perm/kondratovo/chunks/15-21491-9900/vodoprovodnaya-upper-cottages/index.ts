import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";

type RoofEvidence={
 readonly id:string;
 readonly row:number;
 readonly refs:readonly number[];
 /** Index of an end wall in the signed ring; the opposite wall is the other end. */
 readonly gableEdge:0|1|2|3;
 readonly eave:number;
 readonly roof:Ink;
 readonly gable:Ink;
 readonly body:Ink;
};
/** Public street crops: the dark polygon #398 matches from three stations. On
 * #400 only the pitched silhouette is actionable; the finish is muted/neutral.
 * Both yards hide lower walls, so windows, gates and entrances are not guessed. */
export const upperVodoprovodnayaCottages=[
 {id:"3115283587",row:398,refs:[1759223050,1759223045,1759223057],gableEdge:3,eave:3.58,roof:"weatheredAnthraciteRoof",gable:"black",body:"darkBrick"},
 {id:"4123503042",row:400,refs:[1759223045,1759223050,1759223041],gableEdge:2,eave:3.92,roof:"weatheredGreenRoof",gable:"baseGray",body:"stone"},
] as const satisfies readonly RoofEvidence[];
const byId:ReadonlyMap<string,RoofEvidence>=new Map(upperVodoprovodnayaCottages.map(e=>[e.id,e]));
const mid=(a:XZ,b:XZ):XZ=>[(a[0]+b[0])/2,(a[1]+b[1])/2];

/** Replace the cap with two slope planes and close their ends. Use the existing
 * rectangular signed walls, not redigitized axes; retain the archived 6 m apex.
 * The eave heights are visual estimates, not height metadata changes. */
export function drawUpperVodoprovodnayaCottage(d:Survey,id:string,envelope:{
 readonly walls:readonly (readonly number[])[];
 readonly tops:readonly (readonly number[])[];
},o:XZ):boolean {
 const ref=byId.get(id);
 if(!ref||envelope.walls.length!==4||envelope.tops.length!==2||
    envelope.tops.some(t=>t[0]!==6)||envelope.walls.some(([lo,hi])=>lo!==0||hi!==6))return false;
 const k="kondratovo.vodoprovodnaya.upper.b"+ref.id;
 const ring=envelope.walls.map(w=>[w[2]!,w[3]!] as XZ);
 const at=(edge:number)=>ring[edge%4]!;
 const end=ref.gableEdge,ridgeA=mid(at(end),at(end+1)),ridgeB=mid(at(end+2),at(end+3));
 const local=(p:XZ,y:number):XYZ=>[p[0]-o[0],y,p[1]-o[1]];
 const e=(p:XZ)=>local(p,ref.eave);
 const peakA=local(ridgeA,6),peakB=local(ridgeB,6);
 for(let i=0;i<4;i++){
  const a=at(i),b=at(i+1),n:XYZ=[b[1]-a[1],0,a[0]-b[0]];
  d.quad(k+".wall"+i,"partiallyVisibleCottageBody",ref.body,local(a,0),local(b,0),e(b),e(a),n);
  if(i===end||i===(end+2)%4){
   d.tri(k+".gable"+i,"observedCottageGable",ref.gable,e(a),e(b),i===end?peakA:peakB,n);
  }
 }
 const up:XYZ=[0,1,0];
 d.quad(k+".slopeA","observedCottageRoof",ref.roof,e(at(end+1)),e(at(end+2)),peakB,peakA,up);
 d.quad(k+".slopeB","observedCottageRoof",ref.roof,e(at(end+3)),e(at(end)),peakA,peakB,up);
 return true;
}
