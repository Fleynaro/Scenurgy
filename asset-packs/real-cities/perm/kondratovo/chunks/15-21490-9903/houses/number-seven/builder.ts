import data from "./source.json";
import { geoPoint } from "../../../../coords";
import { Survey, observedCard, type Ink, type LOD, type XYZ, type XZ } from "../../../../../../construction/observed-model";
import { selectedHeightMode, type HeightMode } from "../vertical-survey";

import {gableProfile,type GableRoof} from "../../../../construction/gable-roof";
import {drawSevenStreetFace,sevenStreetMaterial} from "./public-faces";

const partId="105887807";
const key="kondratovo.numberSeven";

/** Opposite 2023/2025 public side peaks register the east-west ridge.
 * Eave and ridge readings are relative visual estimates, not an altitude
 * edit. The west and east apex rays differ by about 1.4 m, so use a rounded
 * corroborated roof range rather than claiming survey-level precision. */
export const sevenRoofEvidence={
 archiveTopM:12, visualEaveM:16.4, visualRidgeM:21.6, eaveWorkingRangeM:[15.8,17.8],
 approximateRidgeM:[20.0,22.9] as const,
 captures:[
   {station:"1408420385_649009479_23_1691910880",apparentPeakM:22.50},
   {station:"1408411395_649009804_23_1759224159",apparentPeakM:21.08},
   {station:"1408413626_649018697_23_1759224290",apparentEaveM:16.36},
 ],
} as const;

// Along the west/east ends, positive toward the north side. The gable
// builder clips each original footprint triangle on the perpendicular ridge.
const widthAxis:XZ=[Math.sin(.0723),Math.cos(.0723)];
const publicRoof:GableRoof={
 sourceHeightM:sevenRoofEvidence.archiveTopM,eaveM:sevenRoofEvidence.visualEaveM,
 ridgeM:sevenRoofEvidence.visualRidgeM,approximateRangeM:sevenRoofEvidence.approximateRidgeM,
 across:widthAxis,material:"zinc",atticLights:false,stationIds:sevenRoofEvidence.captures.map(p=>p.station),
};

const dirOf=(e:XZ):"north"|"south"|"west"|"east"=>
 Math.abs(e[0])>Math.abs(e[1])?(e[0]<0?"west":"east"):(e[1]<0?"south":"north");
const glass:readonly Ink[]=["glass3","smokeGlass","skyGlass","curtain"];

/** Paint and decorate the surveyed shell using photo-supported aspects only.
 * @param model Batched construction sink and selected geometry LOD.
 * @param mode Heights from catalogue or independent visual shell; neither edits source geometry.
 * @param centered If true, translate a standalone preview to the local asset origin.
 * @returns Geometry counts and source/visual distinctions for the gallery facts UI. */
export function placeSeven(model:Survey,mode:HeightMode="panorama",centered=false){
  if(data.partId!==partId||data.archiveHeightM!==sevenRoofEvidence.archiveTopM||data.ring.length!==8)
    throw Error("Revalidate source shell for №7.");
  const ref=centered?geoPoint(data.anchor[0]!,data.anchor[1]!):[0,0];
  const points=data.ring.map(p=>{const [x,z]=geoPoint(p[0]!,p[1]!);return [x-ref[0]!,z-ref[1]!] as XZ;});
  const cross=points.reduce((v,a,i)=>{const b=points[(i+1)%points.length]!;
    return v+a[0]*b[1]-a[1]*b[0];},0);
  const sign=Math.sign(cross);
  if(!sign)throw Error("Degenerate №7 exterior polygon.");
  const xs=points.map(p=>p[0]), zs=points.map(p=>p[1]);
  const x0=(Math.min(...xs)+Math.max(...xs))*.5;
  const z0=(Math.min(...zs)+Math.max(...zs))*.5;
  const high=mode==="panorama"?sevenRoofEvidence.visualRidgeM:sevenRoofEvidence.archiveTopM;
  const eave=mode==="panorama"?sevenRoofEvidence.visualEaveM:high-1.75;
  const rise=high-eave, ridgeSpan=(Math.max(...zs)-Math.min(...zs))*.20;
  const rodN:XYZ=[x0,high,z0+ridgeSpan],rodS:XYZ=[x0,high,z0-ridgeSpan];
  const [ex,ez]=geoPoint(data.entrance.point[0]!,data.entrance.point[1]!);
  const doorPt:XZ=[ex-ref[0]!,ez-ref[1]!];
  const newRoof=mode==="panorama"?gableProfile(publicRoof,points,key+".surveyed",model):undefined;
  const across=(p:XZ)=>p[0]*widthAxis[0]+p[1]*widthAxis[1];
  const offsets=points.map(across),lo=Math.min(...offsets),hi=Math.max(...offsets),mid=(lo+hi)/2;
  const fittedY=(p:XZ)=>eave+rise*(1-Math.abs(across(p)-mid)/((hi-lo)/2));
  let windows=0,balconies=0,doorCount=0,roofFacets=0;
  for(let i=0;i<data.foundation.length;i+=3){
    const tri=data.foundation.slice(i,i+3).map(index=>points[index]!);
    const flat=(p:XZ):XYZ=>[p[0],0,p[1]];
    model.tri(key+".base","foundation","stone",flat(tri[0]!),flat(tri[1]!),flat(tri[2]!),[0,-1,0]);
    if(newRoof){
      newRoof.slope(tri);
      // A triangle cut by the ridge yields one quadrilateral and one
      // triangle. In the ordinary source, no original vertex hits the ridge.
      const vals=tri.map(across);
      roofFacets+=Math.min(...vals)<mid&&Math.max(...vals)>mid?3:1;
    }
  }
  for(const [i,a] of points.entries()){
    const b=points[(i+1)%points.length]!, w=Math.hypot(b[0]-a[0],b[1]-a[1]);
    if(w<.002)continue;
    const u:XZ=[(b[0]-a[0])/w,(b[1]-a[1])/w], n:XZ=[u[1]*sign,-u[0]*sign], normal:XYZ=[n[0],0,n[1]];
    const face=dirOf(n), red=face==="south"||face==="north", tag=key+"."+face+"."+i;
    const at=(t:number,y:number,d=0):XYZ=>[a[0]+u[0]*t+n[0]*d,y,a[1]+u[1]*t+n[1]*d];
    const rect=(id:string,k:string,c:Ink,x:number,y:number,width:number,height:number,offset=.021)=>{
      if(Math.min(width,height)<=0)return;
      model.quad(tag+"."+id,k,c,at(x-width/2,y-height/2,offset),at(x+width/2,y-height/2,offset),
        at(x+width/2,y+height/2,offset),at(x-width/2,y+height/2,offset),normal);};
    const box=(id:string,k:string,c:Ink,x:number,y:number,width:number,height:number,offset:number,depth:number)=>
      model.box(tag+"."+id,k,c,at(x,y,offset),u,n,width,height,depth);
    // Red end walls are visible in three matched views. Only the western wing
    // has contrasting pale plaster confirmed behind the glazed corner strips.
    const fallback:Ink=red?"rust":"chalk";
    const wall=newRoof?sevenStreetMaterial(i,fallback):fallback;
    rect("base","plinth","russet",w/2,.43,w,.86,0);
    rect("wall","brickWall",wall,w/2,(.86+eave)/2,w,eave-.86,0);
    rect("gutter","roofEdge","sill",w/2,eave-.08,w,.16,.025);
    const e0=at(0,eave),e1=at(w,eave);
    const sideA=a[1]>b[1]?rodN:rodS,sideB=a[1]>b[1]?rodS:rodN;
    if(newRoof){
      newRoof.wall(tag+".gableClosure",a,b,wall,normal);
      if(i===4||i===6){
        // Public east and west silhouettes show a dark metal edge that
        // covers the eaves. Extend the roof stock only, not the wall or
        // the source polygon. Follow the exact peak and both roof slopes.
        const va=across(a)-mid,vb=across(b)-mid;
        const cuts=va*vb<0?[0,w*va/(va-vb),w]:[0,w],reach=.36;
        const on=(t:number,depth:number,delta:number):XYZ=>{
          const p:XZ=[a[0]+u[0]*t+n[0]*depth,a[1]+u[1]*t+n[1]*depth];
          return [p[0],fittedY(p)+delta,p[1]];
        };
        for(let j=1;j<cuts.length;j++){
          const x=cuts[j-1]!,z=cuts[j]!;
          model.quad(tag+".zincVerge","gableMetalEdge","zinc",on(x,-.027,.023),on(z,-.027,.023),on(z,reach,.023),on(x,reach,.023),[0,1,0]);
          model.quad(tag+".vergeReturn","gableRoofFascia","shopCharcoal",on(x,reach,-.114),on(z,reach,-.114),on(z,reach,.023),on(x,reach,.023),normal);
          model.quad(tag+".vergeSoffit","gableRoofSoffit","baseGray",on(x,0,-.114),on(z,0,-.114),on(z,reach,-.114),on(x,reach,-.114),[0,-1,0]);
        }
      }
    }else if(face==="north"||face==="south"){
      const ridge=face==="north"?rodN:rodS;
      model.tri(tag+".hip","pitchedMetalRoof","zinc",e0,e1,ridge,[0,1,0]); roofFacets++;
    }else{
      // Bridge the unchanged exterior edge to the inferred interior ridge.
      // A one-facet roof at Far still uses exactly the same ridge and hip ends.
      model.quad(tag+".slope","pitchedMetalRoof","zinc",e0,e1,sideB,sideA,[0,1,0]);roofFacets+=2;
      if(model.lod==="near"&&w>4){
        // Low metal seams climb the actual plane, with their capped ends inside
        // the slope and no artificial panels floating above the eave.
        for(let x=.55;x<w-.35;x+=.80){
          const rim=(value:number):XYZ=>[sideA[0]+(sideB[0]-sideA[0])*value/w,high+.024,
            sideA[2]+(sideB[2]-sideA[2])*value/w];
          const left=x-.016,right=x+.016;
          model.quad(tag+".roofSeam."+Math.round(x*100),"metalSeam","baseGray",at(left,eave+.024),at(right,eave+.024),rim(right),rim(left),[0,1,0]);
        }
      }
    }
    const dx=doorPt[0]-a[0],dz=doorPt[1]-a[1],doorU=dx*u[0]+dz*u[1];
    const entry=face==="north"&&doorU>.52&&doorU<w-.52&&Math.abs(dx*n[0]+dz*n[1])<.12;
    if(entry){
      rect("entry.back","entryRecess","deepBrick",doorU,1.12,1.46,2.24,.031);
      rect("entry.leaf","entryDoor","door",doorU,1.06,1.06,2.12,.052);
      if(model.lod!=="far"){
        box("entry.pad","entryLanding","stone",doorU,.071,1.62,.142,.52,1.10);
        box("entry.cap","entryCanopy","sill",doorU,2.43,1.84,.12,.455,1.02);
      }
      doorCount++;
    }
    if(newRoof){
      const surveyed=drawSevenStreetFace({edge:i,length:w,lod:model.lod,rect,box});
      if(surveyed){windows+=surveyed.windows;balconies+=surveyed.balconies;continue;}
    }
    if(w<2.75)continue;
    const sideFlat=face==="west"||face==="east";
    const cols=sideFlat?[[.23,1.42],[.54,1.52],[.79,1.24]] as const:
      face==="north"?[[.26,1.14],[.73,1.08]] as const:[[.54,1.24]] as const;
    const floorStep=(eave-2.52)/4.85;
    const stackU=face==="west"&&w>12?(u[1]>0?w*.16:w*.84):undefined;
    for(let fl=0;fl<5;fl++){
      const y=1.63+fl*floorStep;
      for(const [c,[fraction,baseWidth]] of cols.entries()){
        const x=fraction*w,width=Math.min(baseWidth,1.9*Math.min(x,w-x));
        // A west balcony fronts a single doorway, not an independently placed
        // ordinary pane. Suppress that pane only where its reveal would overlap.
        if(width<.6||entry&&fl===0&&Math.abs(x-doorU)<1.15||
          stackU!==undefined&&fl>0&&Math.abs(x-stackU)<.96+width*.5)continue;
        const name="light."+fl+"."+c, h=1.24;
        if(model.lod==="far")rect(name,"windowPane",glass[(i+fl+c)%4]!,x,y,width,h);
        else{
          rect(name+".frame","windowFrame","frame",x,y,width,h);
          for(const q of [-1,1])rect(name+".pane."+String(q+1),"windowPane",glass[(i+fl+c)%4]!,
            x+q*width*.25,y,width*.5-.058,h-.096,.034);
          if(model.lod==="near")box(name+".sill","windowSill","sill",x,y-h/2-.02,width+.065,.052,.079,.145);
        }
        windows++;
      }
      // The southwest oblique shows a narrow enclosed side stack against
      // the otherwise red south end. The east return is occluded: leave it flat.
      if(stackU!==undefined&&fl>0){
        const x=stackU, s=y-.58,B=1.82,D=.82;
        rect("balc."+fl+".access","balconyDoor","smokeGlass",x,y+.17,.88,1.85,.023);
        box("balc."+fl+".slab","balconySlab","sill",x,s,B+.06,.11,D*.5,D);
        box("balc."+fl+".lower","balconyCladding","baseGray",x,s+.39,B,.72,D*.5,D);
        box("balc."+fl+".outer","balconyFrame","frame",x,s+1.28,B,1.02,D*.5,D);
        const p=model.lod==="far"?1:3;
        for(let i=0;i<p;i++)rect("balc."+fl+".glass."+i,"balconyPane","glass3",x-B*.5+(i+.5)*B/p,s+1.28,B/p-.061,.94,D+.024);
        balconies++;
      }
    }
  }
  if(doorCount!==1)throw Error("Ordinary residential entrance disconnected from №7 original shell.");
  // Three visible masonry outlets on the northern roof slope. Anchor
  // their bases to that actual slope and keep the old model unchanged when
  // showing the independent archive height option.
  const pos:readonly XZ[]=newRoof?[[-4.12,3.2],[.60,3.19],[4.86,3.22]]:[[.70,-2.32],[-.52,1.13],[.88,3.08]];
  for(const [i,[x,z]] of pos.entries()){
    if(newRoof){
      const plan:XZ=[x0+x,z0+z];
      const base=fittedY(plan)-.36,height=.98+i*.08;
      model.box(key+".vent."+i,"roofVent","sill",[plan[0],base+height*.50,plan[1]],[1,0],[0,1],.62,height,.75);
      if(model.lod==="near")model.box(key+".ventCap."+i,"roofVentCap","roof",
        [plan[0],base+height,plan[1]],[1,0],[0,1],.75,.10,.86);
    }else{
      model.box(key+".vent."+i,"roofVent","sill",[x0+x,high+.29-rise*.10,z0+z],[1,0],[0,1],.56,1.08,.64);
      if(model.lod==="near")model.box(key+".ventCap."+i,"roofVentCap","roof",[x0+x,high+.86-rise*.10,z0+z],[1,0],[0,1],.72,.10,.78);
    }
  }
  return {sourceGroup:partId,address:"7",heightMode:mode,sourceRoofMaxM:data.archiveHeightM,
    renderedRoofMaxM:high,renderedEaveM:eave,sourceOutlineVertices:data.ring.length,windows,balconies,doorCount,roofFacets,
    roofEvidence:newRoof?"opposing photo gable peaks and south eave; east-west zinc ridge":"separate photo eave readings; approximate metal ridge"};
}

/** Gallery card stays separate from archive proxies and other real buildings. */
const name="Кондратово, дом 7";
const desc="Жилой дом 105887807. Красные торцы, скатная металлическая кровля, светлые боковые фасады.";
const render=(lod:LOD,m:HeightMode)=>{const s=new Survey(lod);return s.model(placeSeven(s,m,true));};
const card=observedCard("perm-kondratovo-residence-7",name,"Пермь / Кондратово / Дома",desc,lod=>render(lod,"panorama"));
export const houseSeven={...card,fields:[...card.fields,{key:"heightMode",label:"Высота крыши",group:"Общее",kind:"select" as const,
 options:[{value:"panorama",label:"По панорамам"},{value:"archive",label:"Из архива"}]}],
 presets:[{name:"По панорамам",description:desc,values:{lod:"near",heightMode:"panorama"}},
   {name:"Исходная высота",description:"Архивная отметка конька без фотооценки.",values:{lod:"near",heightMode:"archive"}}],
 build:(v:Parameters<typeof card.build>[0])=>render(v.lod==="far"?"far":v.lod==="mid"?"mid":"near",selectedHeightMode(v.heightMode))};
