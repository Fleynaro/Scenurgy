import type {Ink,Survey,XYZ} from "../../../../../../construction/observed-model";
import source from "./evidence.json";

export const kufonina18PublicElevationEvidence=source;
type FacadeBay="window"|"loggia";
type StationFace={edge:number;bays:string[];stationIds:string[];finish:string};
const faces=new Map<number,StationFace>(source.faces.map(face=>[face.edge,face]));
const shades=["rust","chalk","rust","chalk"] as const;
const breaks=[0,4,5,6,10] as const;
const nearRows=[0,1,2,3,4,5,6,7,8,9];
const midRows=[.38,1.66,3.0,4,5,6.32,7.59,8.85];
/**
 * The measured fold is the outer building outline. Siding stays on its exact planes.
 * Small procedural opaque window finishes are a decorative, non-structural coating;
 * 4–7 mm offsets avoid z-fighting without adding or moving any house mass.
 */
export function drawKufonina18PublicElevation(
 s:Survey,wall:string,edge:number,length:number,height:number,point:(u:number,y:number)=>XYZ,normal:XYZ,
):boolean{
 const spec=faces.get(edge);
 if(!spec)return false;
 const mode=s.baseFacadeLod,base=.67,cap=height-.42;
 const space=(cap-base)/10;
 let q=0;
 const use=(type:string,ink:Ink,x:number,X:number,y:number,Y:number,d=0)=>{
  if(X-x<.001||Y-y<.001)return;
  const p=(u:number,v:number):XYZ=>{const a=point(u,v);return [a[0]+d*normal[0],a[1],a[2]+d*normal[2]];};
  s.quad(wall+".publicElevation."+type+"."+q++,type,ink,p(x,y),p(X,y),p(X,Y),p(x,Y),normal);
 };
 use("observedStreetPanelPlinth","darkBrick",0,length,0,base);
 use("observedStreetPanelCornice","rust",0,length,cap,height);
 for(let i=0;i<shades.length;i++)
  use("observedStreetPaintBand",shades[i]!,0,length,base+breaks[i]!*space,base+breaks[i+1]!*space);
 if(!spec.bays.length||mode==="far")return true;
 const bays=spec.bays as FacadeBay[], W=length/bays.length;
 for(const row of mode==="near"?nearRows:midRows){
  const y=base+row*space,near=mode==="near",seq=Math.floor(row)*3+edge;
  for(const [j,kind] of bays.entries()){
   const lo=j*W,hi=lo+W,isLoggia=kind==="loggia";
   const margin=W*(isLoggia?.123:(j%2===0?.243:.215)),start=lo+margin,end=hi-margin;
   const lower=y+space*(isLoggia?.30:.26),upper=Math.min(cap-.08,y+space*(isLoggia?.86:.72));
   const sequence=seq+j*5;
   const glass:Ink=isLoggia?(sequence%3===0?"glass3":"glass2"):(sequence%7===0?"skyGlass":"glass");
   const hasFrame=near&&isLoggia;
   const rim=hasFrame?.066:0;
   if(hasFrame)use("observedStreetLoggiaFrame","frame",start-rim,end+rim,lower-rim,upper+rim,.004);
   use(isLoggia?"schematicStreetLoggia":"schematicStreetWindow",glass,start,end,lower,upper,hasFrame?.007:.004);
   if(hasFrame&&j%2===0&&Math.floor(row)%4===0){
    const mid=start+(end-start)*.48;
    use("observedStreetWindowMullion","frame",mid-.024,mid+.024,lower,upper,.010);
   }
  }
 }
 return true;
}
