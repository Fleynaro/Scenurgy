import type {Survey,XYZ,XZ,Ink} from "../../../../../construction/observed-model";
import layout from "./surface.generated.json";
import source from "./source.json";

export const sadovoeRetailForecourtEvidence=source, sadovoeRetailForecourtGeometry=layout;
export const sadovoeRetailForecourtCells=["x4-z-4","x4-z-5"] as const;
const key="sadovoe.retailForecourt",up:XYZ=[0,1,0];
const cells=layout.cells as Readonly<Record<string,Partial<Record<"drive"|"apron"|"patches",number[][][]>>>>;
const curbs=layout.curbs as Readonly<Record<string,number[][][]>>;
const to=(p:readonly number[]):XZ=>[p[0]!,p[1]!];
const ink={
 drive:[.027,"roadWingTarmac","actualSurveyedShortTradeAccess"],
 apron:[.027,"roadWingTarmac","observedBrokenTradeHardstanding"],
 patches:[.028,"vergeDirtTread","bareAggregateInsideWornForecourt"],
} as const satisfies Record<string,readonly [number,Ink,string]>;

function curb(s:Survey,k:number,a:XZ,b:XZ){
 const e=b[0]-a[0],z=b[1]-a[1],l=Math.hypot(e,z),u:XZ=[e/l,z/l],n:XZ=[-u[1],u[0]],tag=key+".curb"+k;
 const at=(d:number,h:number,t:number):XYZ=>[a[0]+u[0]*d+n[0]*t,h,a[1]+u[1]*d+n[1]*t];
 const h=.104+(k%7===2?.007:0);
 s.quad(tag+".face","publicConcreteKerbFace","panelConcrete",at(0,.026,.057),at(l,.026,.057),at(l,h,.057),at(0,h,.057),[n[0],0,n[1]]);
 s.quad(tag+".crown","roughConcreteKerbCrown",k%9===1?"stone":"sill",at(0,h,.057),at(l,h,.057),at(l,h+.013,-.064),at(0,h+.013,-.064),up);
 s.quad(tag+".back","publicConcreteKerbBack","seamConcrete",at(0,.014,-.064),at(l,.014,-.064),at(l,h+.013,-.064),at(0,h+.013,-.064),[-n[0],0,-n[1]]);
}
export function drawSadovoeRetailForecourt(s:Survey,activeGameCell?:string){
 let drive=0,apron=0,patches=0,sections=0;
 for(const id of activeGameCell?[activeGameCell]:sadovoeRetailForecourtCells){
  for(const kind of ["drive","apron","patches"] as const){
   const [height,pigment,part]=ink[kind],p=(v:readonly number[]):XYZ=>[v[0]!,height,v[1]!];
   for(const [a,b,c] of cells[id]?.[kind]??[])if(a&&b&&c){
    s.tri(key+"."+kind+"."+id,part,pigment,p(a),p(b),p(c),up);
    if(kind==="drive")drive++;if(kind==="apron")apron++;if(kind==="patches")patches++;
   }
  }
  for(const [k,[a,b]] of (curbs[id]??[]).entries())if(a&&b){curb(s,k,to(a),to(b));sections++;}
 }
 return {drive,apron,patches,sections};
}
