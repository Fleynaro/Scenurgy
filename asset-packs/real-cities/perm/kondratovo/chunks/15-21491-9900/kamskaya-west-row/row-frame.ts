import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import {wallFrame,type SourceShell} from "../kamskaya-south-frontages/facade-frame";
import rows from "./rows.generated.json";

export const kamskayaWestRowEvidence=rows;
type RowSource=typeof rows.groups[keyof typeof rows.groups];
export type RowWall=ReturnType<typeof wallFrame>;

export function paintWestRow(
 d:Survey,g:SourceShell,c:RowSource,o:XZ,roof:Ink,masonry:Ink,front:(k:string,w:RowWall,i:number)=>void,
):boolean{
 if(g.walls.length!==4||!g.tops.length||g.walls.some(([lo,hi])=>lo!==0||hi!==9)||g.plans.length)return false;
 const k="kondratovo.kamskaya.b"+c.source[0]![2]!;
 for(const [i,seg] of g.walls.entries()){
  const w=wallFrame(d,k+".wall"+i,seg,o),{face,len}=w;
  face("plinth","observedKamskayaDarkFoundation","baseGray",0,len,0,.49);
  face("masonry","observedKamskayaResidentialBrick",masonry,0,len,.49,c.eave-.13);
  face("gutter","observedKamskayaMetalGutter","weatheredAnthraciteRoof",0,len,c.eave-.13,c.eave);
  // Positions are mapped points projected to the wall. The rear styling is not visible from the street.
  for(const entry of c.entrances)if(entry.wall===i){
   const x=len*entry.fraction;
   face("entry-"+entry.sourceId+".reveal","mappedKamskayaResidentialEntrance","black",x-.57,x+.57,.02,2.035,.013);
   face("entry-"+entry.sourceId+".door","mappedKamskayaResidentialEntrancePanel","door",x-.49,x+.49,.055,1.98,.023);
  }
  front(k,w,i);
 }
 for(const [a,b,v] of c.roofTriangles){
  if(!a||!b||!v)throw Error("Invalid Kamskaya roof profile");
  const w=(p:readonly number[]):XYZ=>[p[0]!-o[0],p[2]!,p[1]!-o[1]];
  d.tri(k+".roof","observedKamskayaHippedZincRoof",roof,w(a),w(b),w(v),[0,1,0]);
 }
 return true;
}