import type {Ink,Survey,XYZ} from "../../../../../construction/observed-model";
import source from "./frontage.generated.json";

/** Small site additions from matching public views and registered approaches.
 * Ground measurements here are a panorama fit, not a measured survey. The
 * opaque hardscape is cut exactly around the separately owned source sidewalk.
 * None of these surfaces modifies streets, lawn polygons or entrance points. */
export const shkolnayaFrontageEvidence = {
  homeEntrance: {
    id:"571198", group:"1562720968", at:[895.62079,1111.08416],
    photographic:["2025-09-15:1408497676_648883513_23_1758789576"],
    walk:"2197352", elements:"raised landing, one visible side ramp, rail and steps",
  },
  panelEntrance: {
    id:"1776254", group:"1562720972", at:[995.62299,1089.49004],
    photographic:["2025-09-15:1408510859_648888589_23_1758790000","2025-09-15:1408513329_648886635_23_1758789994"],
    walk:"1773914", elements:"short arm between parallel sidewalk and entry; no inferred ramp",
  },
  shop: {
    id:"4555975471", walk:"1639692",
    photographic:["2025-09-15:1408510859_648888589_23_1758790000","2025-09-15:1408513329_648886635_23_1758789994"],
    elements:"continuous hard forecourt and low street-side curb; no claimed exact door position",
  },
} as const;

type FrontagePiece = {kind:string;top:number[][][];faces?: (number|number[])[][];rail?:number[][]};
const cells:Readonly<Record<string,Readonly<Record<string,FrontagePiece>>>>=source.cells;
const material:Readonly<Record<string,Ink>>={
 landing:"stone",ramp:"panelConcrete",walk:"footwayLinkPaving",plaza:"pavement",curb:"sill",
};
const point=(p:number[]):XYZ=>[p[0]!/1000,p[1]!/1000,p[2]!/1000];
const base=(p:XYZ,y:number):XYZ=>[p[0],y/1000,p[2]];

/** Details remain tied to the existing observed-ground cells. At distance the
 * slabs and curb still close the scene; only the narrow rail is omitted. */
export function drawShkolnayaEntranceFrontages(s:Survey,cell?:string){
 let triangles=0,rails=0;
 for(const [cellId,parts] of Object.entries(cells)){
  if(cell!==undefined&&cellId!==cell)continue;
  for(const [id,p] of Object.entries(parts)){
   const key="kondratovo.shkolnaya.frontage."+id;
   const ink=material[p.kind]!;
   for(const [a,b,c] of p.top){
    s.tri(key,"observedFrontage"+p.kind,ink,point(a!),point(b!),point(c!),[0,1,0]);
    triangles++;
   }
   for(const [f,g,lo,hi] of p.faces??[]){
    const a=point(f as number[]),b=point(g as number[]),sign=id.startsWith("door571198")?-1:1;
    s.quad(key+".exposed","frontageRiser",ink,base(a,lo as number),base(b,hi as number),b,a,
     [(a[2]-b[2])*sign,0,(b[0]-a[0])*sign]);
   }
   if(s.lod==="near"&&p.rail?.length){
    const support=p.rail.map(point);
    const top=([x,y,z]:XYZ):XYZ=>[x,y+.83,z];
    for(const [i,p] of support.entries()){
     s.rod(key+".railPost","rampRailPost","zinc",p,top(p),.022,.022,6);
     if(i>0)s.rod(key+".rail","rampHandrail","zinc",top(support[i-1]!),top(p),.025,.025,6);
    }
    rails++;
   }
  }
 }
 return {triangles,rails};
}
