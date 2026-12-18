
import type {GalleryValues} from "@scenurgy/asset-sdk";
import {type Ink, type XZ, type XYZ, Survey} from "../../../../../construction/observed-model";
import {baseFacadeStyle,paintBaseFacade} from "../../../construction/base-facade";
import {type HomeSource,surveyHome} from "./survey-home";

const westContact={id:"755924", point:[902.70516,653.9143] as XZ};
const photo=["1408495716_648945242_23_1788420979","1408492586_648943476_23_1788420805"] as const;
export const sadovyiTwoFrontEvidence={front:"southwest archived long plane",stationIds:photo,entry:westContact,entryForm:"schematic; threshold anchor verified",routes:"unresolved beyond grass; no route authored"} as const;

const silverRanges=[[6.34,22.90],[34.00,51.27],[62.36,80.22]] as const;
type K="standalone"|"world";

/** Reconstruct only the face seen from the two 2026 southwest panoramas.
 * The two other tall buildings occlude the hidden sides and the walk network.
 * Split the eighty-five-metre source plane; no shell extrusion or fake entrance. */
export function observedSadovyiTwo(source:HomeSource){
 const archive=surveyHome(source);
 const prior=archive as typeof archive & {place:(s:Survey,cell?:string,detail?:boolean)=>ReturnType<typeof archive.place>;placeBase?:(s:Survey,cell?:string)=>ReturnType<typeof archive.place>};
 if(source.id!=="6013127916")throw Error("This frontage is source-specific");
 const [xmin,zmin,xmax,zmax]=archive.bounds, cx=(xmin+xmax)/2,cz=(zmin+zmax)/2;
 const tag="kondratovo."+source.id;
 function emit(s:Survey,view:K){
  if(s.lod==="far"&&view==="world")return (prior.placeBase?.(s)??prior.place(s,undefined,true))!;
  const ox=view==="standalone"?cx:0,oz=view==="standalone"?cz:0;
  let doorCount=0,frontFacets=0;
  for(const [partI,part] of source.parts.entries())for(const [fragI,f] of part.fragments.entries()){
   const h=part.heightM;if(!h)continue;
   const stroke=tag+".p"+partI+".f"+fragI;
   const pos=(p:readonly number[],Y:number):XYZ=>[p[0]!-ox,Y,p[1]!-oz];
   for(const [j,g] of f.polygons.entries())for(const [a,b,c] of g.top){
    s.tri(stroke+".roof."+j,"archiveRoof","roof",pos(g.ring[a!]!,h),pos(g.ring[b!]!,h),pos(g.ring[c!]!,h),[0,1,0]);
   }
   for(const [j,r] of f.physicalWallRuns.entries())for(let k=1;k<r.length;k++){
    const a=r[k-1]!,b=r[k]!,l=Math.hypot(b[0]!-a[0]!,b[1]!-a[1]!);
    if(l<1e-5)continue;
    const u:XZ=[(b[0]!-a[0]!)/l,(b[1]!-a[1]!)/l],n:XZ=[-u[1],u[0]], no:XYZ=[n[0],0,n[1]];
    const key=stroke+".wall."+j+"."+k,base=pos(a,0), end=pos(b,h);
    if(j!==0||k!==1||s.lod==="far"){
     const style=baseFacadeStyle(source.id,h,undefined,"urban-residential",{wall:"chalk",glass:"glass3",floors:16,accentPattern:"none"});
     paintBaseFacade(s,{id:key,a:[base[0],base[2]],b:[end[0],end[2]],outward:n,top:h},style);
     continue;
    }
    const p=(x:number,y:number,d=0):XYZ=>[base[0]+u[0]*x-n[0]*d,y,base[2]+u[1]*x-n[1]*d];
    const rect=(id:string,ink:Ink,x:number,X:number,y:number,Y:number,d=0)=>{
     if(X-x<1e-6||Y-y<1e-6)return;
     s.quad(key+"."+id,id,ink,p(x,y,d),p(X,y,d),p(X,Y,d),p(x,Y,d),no);
    };
    const infill=(id:string,ink:Ink,x:number,X:number,y:number,Y:number,d=.052)=>{
     rect(id,ink,x,X,y,Y,d);
     s.quad(key+".frameReturn","frameReturn","baseGray",p(x,y),p(x,y,d),p(x,Y,d),p(x,Y),[u[0],0,u[1]]);
     s.quad(key+".frameReturn","frameReturn","baseGray",p(X,y,d),p(X,y),p(X,Y),p(X,Y,d),[-u[0],0,-u[1]]);
     s.quad(key+".glassLip","glassLip","chalk",p(x,y,d),p(X,y,d),p(X,y),p(x,y),[0,1,0]);
     s.quad(key+".glassHead","glassHead","baseGray",p(x,Y),p(X,Y),p(X,Y,d),p(x,Y,d),[0,-1,0]);
    };
    const lintel=2.90;
    const trace=(westContact.point[0]-a[0]!)*u[0]+(westContact.point[1]-a[1]!)*u[1], left=trace-.64,right=trace+.64;
    const anchorMiss=Math.abs((westContact.point[0]-a[0]!)*n[0]+(westContact.point[1]-a[1]!)*n[1]);
    if(anchorMiss>.13||left<0||right>l)throw Error("Sadovyi entrance must still lie on the surveyed wall");
    // Unique private threshold metadata, not extrapolated to a walk, access controls or interior.
    rect("sadovyiPlinth","seamConcrete",0,left,0,.68);
    rect("sadovyiPlinth","seamConcrete",right,l,0,.68);
    rect("sadovyiGround","baseGray",0,left,.68,lintel);
    rect("sadovyiGround","baseGray",right,l,.68,lintel);
    rect("sadovyiGround","baseGray",left,right,2.38,lintel);
    infill("sadovyiEntry","smokeGlass",left,right,0,2.38,.11);doorCount++;
    rect("sadovyiRoofLip","chalk",0,l,h-.21,h);

    const cadence=(h-lintel-.21)/15;
    for(let i=0;i<15;i++){
     const y=lintel+i*cadence,sy=y+cadence*.45,ty=y+cadence*.88,top=y+cadence;
     let cursor=0;
     for(const [j,[start,finish]] of silverRanges.entries()){
      // Recessed charcoal stair/utility zone between the three pale blocks.
      rect("sadovyiDarkBand",j===1?"glass2":"shopCharcoal",cursor,start,y,top);
      const margin=.25, subdivisions=s.lod==="near"?7:4, width=(finish-start-margin*2)/subdivisions;
      rect("sadovyiSilverApron","baseGray",start,finish,y,sy);
      rect("sadovyiWhiteLintel","chalk",start,finish,ty,top);
      rect("sadovyiSideStile","chalk",start,start+margin,sy,ty);
      rect("sadovyiSideStile","chalk",finish-margin,finish,sy,ty);
      for(let m=0;m<subdivisions;m++){
       const lo=start+margin+m*width,hi=lo+width,ink:Ink=(i*17+m*11+j)%6===1?"skyGlass":"glass3";
       infill("sadovyiLoggiaGlass",ink,lo,hi-.068,sy,ty);
       rect("sadovyiWindowMullion","frame",hi-.068,hi,sy,ty);
       frontFacets++;
      }
      cursor=finish;
     }
     rect("sadovyiDarkBand","glass2",cursor,l,y,top);
    }
   }
  }
  return {sourceGroup:source.id,sourceParts:source.parts.length,archiveEntranceAnchors:source.archiveEntranceCount,
   modeledEntrances:doorCount,maxM:48,owner:archive.cell,evidence:"only southwest long facade matched; no route",
   facadePanes:frontFacets,referenceStations:photo.length};
 }
 return {...archive,
  card:{...archive.card,description:"Southwestern street elevation matched to public panoramas; the single archive entrance is indicated on its actual wall. Approach not inferred.",
   build:(v:GalleryValues)=>{
    if(v.lod==="far")return archive.card.build(v);
    const s=new Survey(v.lod==="mid"?"mid":"near");return s.model(emit(s,"standalone"));
   }},
  place:(s:Survey,gameCell?:string,detail=false)=>gameCell!==undefined&&gameCell!==archive.cell?undefined:
   !detail?prior.place(s,gameCell,false):s.lod==="far"?(prior.placeBase?.(s,gameCell)??prior.place(s,gameCell,true)):emit(s,"world"),
  placeBase:(s:Survey,gameCell?:string)=>gameCell!==undefined&&gameCell!==archive.cell?undefined:
   s.lod==="far"?(prior.placeBase?.(s,gameCell)??prior.place(s,gameCell,true)):emit(s,"world")};
}
