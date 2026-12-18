import type {Ink,Survey,XYZ,XZ} from "../../../../../construction/observed-model";
import park from "./eastern-park.generated.json";
export const easternPocketBounds=park.bounds;
export const easternPocketMetrics=park.metrics;
export const easternPocketBenchFootpoints=park.benches;
export const easternPocketShrubFootpoints=park.shrubs;
const t0:XYZ=[0,1,0];
const lawns:Readonly<Record<string,readonly number[][][]>>=park.cells;

/** Only photograph-supported seating/plant clusters. Existing asphalt, paved
 * promenades, terrain datum, and closed gate remain unchanged. */
export function drawEasternPocketPark(s:Survey,cell?:string):void{
 const fine=s.lod==="near"&&s.baseFacadeLod==="near";
 const far=s.lod==="far"||s.baseFacadeLod==="far";
 for(const b of park.benches){
  if(cell!==undefined&&cell!==b.cell)continue;
  const e=b.at[0]!,z=b.at[1]!,t:XZ=[b.heading[0]!,b.heading[1]!],n:XZ=[-t[1],t[0]];
  const key="kondratovo.nifantova.parkBench."+b.id;
  const at=(u:number,h:number,v:number):XYZ=>[e+t[0]*u+n[0]*v,h,z+t[1]*u+n[1]*v];
  const piece=(label:string,ink:Ink,u:number,h:number,v:number,w:number,y:number,nw:number)=>
   s.box(key+"."+label,"observedParkBench",ink,at(u,h,v),t,n,w,y,nw);
  piece("seat",b.style==="steel"?"seamConcrete":"shopWalnut",0,.43,0,1.58,.075,.39);
  piece("back",b.style==="steel"?"seamConcrete":"shopWalnut",0,.72,.166,1.56,.25,.07);
  for(const [j,k] of [-.61,.61].entries()){
   piece("leg."+j,"shopCharcoal",k,.21,-.019,.063,.42,.29);
   if(!far)piece("upright."+j,"shopCharcoal",k,.62,.17,.061,.55,.073);
   if(fine){
    piece("arm."+j,"shopCharcoal",k,.645,-.04,.062,.047,.35);
    piece("foot."+j,"seamConcrete",k,.048,-.02,.105,.094,.36);
   }
  }
  if(fine){
   for(const [j,v] of [-.119,-.048,.025,.10].entries())piece("seat-slats."+j,"creamSlat",0,.472,v,1.49,.018,.046);
   for(const [j,v] of [.645,.742,.822].entries())piece("back-slats."+j,"creamSlat",0,v,.119,1.49,.059,.028);
  }
 }
 const sides=far?4:fine?7:5;
 for(const [i,p] of park.shrubs.entries()){
  if(cell!==undefined&&cell!==p.cell)continue;
  const e=p.at[0]!,n=p.at[1]!,key="kondratovo.nifantova.parkShrub."+i;
  const angles=fine?[0,1.75,3.8]:[0,2.1],h=p.height;
  for(const [k,o] of angles.entries()){
   const x=e+Math.cos(o)*(.09+k*.105),z=n+Math.sin(o)*(.09+k*.105),r=.22+k*.046;
   const rings:readonly (readonly [number,number])[]=far?[[.18,.72],[.48,1],[.73,.63]]:
    [[.11,.6],[.34,1],[.65,.91],[.83,.55]];
   const cap:XYZ=[x,h*(.9+k*.05),z];
   const pt=(j:number,t:number):XYZ=>{
    const [rise,gain]=rings[j]!,perturb=1+.09*Math.sin(t*3+i*1.7+k*2.7+j*.8);
    return [x+Math.cos(t)*r*gain*perturb,h*rise,z+Math.sin(t)*r*gain*perturb];
   };
   for(let j=0;j<sides;j++){
    const a=2*Math.PI*j/sides,b=2*Math.PI*(j+1)/sides,m=(a+b)/2;
    const dx=Math.cos(m),dz=Math.sin(m);
    for(let row=1;row<rings.length;row++){
     const ink:Ink=(j+k+row)%5===0?"canopyOlive":"leaf2";
     s.quad(key,"observedLowPlantClump",ink,pt(row-1,a),pt(row-1,b),pt(row,b),pt(row,a),[dx,.2,dz]);
    }
    const last=rings.length-1,ink:Ink=j%4===0?"canopyLeafTip":"canopyOlive";
    s.tri(key,"observedLowPlantClump",ink,pt(last,a),pt(last,b),cap,[dx*.35,1,dz*.35]);
   }
  }
 }
 // The current archive already owns both ground polygons. The bake only emits
 // coherent uncovered pieces; no overlapping replacement lawn is submitted.
 for(const [id,tris] of Object.entries(lawns)){
  if(cell!==undefined&&cell!==id)continue;
  const at=(p:number[]):XYZ=>[p[0]!/1000,.018,p[1]!/1000];
  for(const [a,b,c] of tris)s.tri("kondratovo.nifantova.parkTurf."+id,"sourceLocalGreen","roadsideTurf",at(a!),at(b!),at(c!),t0);
 }
}
