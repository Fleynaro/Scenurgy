import type {GalleryValues} from "@scenurgy/asset-sdk";
import {observedCard,Survey,type Ink,type LOD,type XYZ,type XZ} from "../../../../../construction/observed-model";
import source from "./yablokova-four.source.json";

type Mode="archive"|"panorama";
const key="kondratovo."+source.id;
const h=source.heightM;
const quad=(raw:{ring:number[][]}):readonly[XZ,XZ,XZ,XZ]=>{
 const at=(i:number):XZ=>{const p=raw.ring[i];if(!p||p.length!==2)throw Error("Yablokova 4 needs the original convex four-point source fragments");return [p[0]!,p[1]!];};
 return [at(0),at(1),at(2),at(3)];
};
const west=quad(source.fragments[0]!),east=quad(source.fragments[1]!);
const outline=[west[1],west[2],east[0],east[1],east[2],east[3],west[3],west[0]];
// Preserve all signed vertices of both rectangles. The only supplemental
// footprint is this narrow visual skin between their independently clipped caps.
const bridge=[west[2],east[0],east[3],west[3]] as const;
const c:XZ=[(west[1][0]+east[2][0])/2,(west[0][1]+east[1][1])/2];
const NORTH=[west[1],east[1]] as const,EAST=[east[1],east[2]] as const;
const span=(a:XZ,b:XZ)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const area=(q:readonly XZ[])=>Math.abs(q.reduce((s,p,i)=>{const a=q[(i+1)%q.length]!;return s+p[0]*a[1]-a[0]*p[1];},0))*.5;
const extrema=outline.reduce<[number,number,number,number]>((r,[x,z])=>[
 Math.min(r[0],x),Math.min(r[1],z),Math.max(r[2],x),Math.max(r[3],z)],
 [Infinity,Infinity,-Infinity,-Infinity]);
export const yablokovaFourSource=source;
export const yablokovaFourCells=["x9-z7"] as const;
/** Standing facade and coping protrusions, including the thin plinth and
 * float32 upload at the southern edge. */
export const yablokovaFourCellBounds={"x9-z7":[extrema[0]-.25,extrema[1]-.020,extrema[2]+.16,extrema[3]+.36] as const};
export const yablokovaFourMetrics={
 originalGroups:1,signedMoreThanOnePage:source.fragments.length,baseHeightM:h,parapetRiseM:.86,signedPlanAreaM2:area(west)+area(east),
 seamAreaM2:area(bridge),seamWidthM:[span(west[2],east[0]),span(west[3],east[3])],
};

const amberPanels=[.195,.503,.772] as const;
const recessedBanks=[.091,.284,.395,.602,.693,.918] as const;
const panelWidth=[.115,.113,.126] as const;
const paneSlots=[.029,.323,.454,.650,.981] as const;
const rings=[
 [.35,.14,1.15],[.67,.17,1.31],[.31,.23,1.31],[.53,.28,1.55],[.76,.33,.79],
 [.44,.40,1.31],[.20,.45,1.42],[.67,.49,1.36],[.48,.57,1.29],[.72,.62,.77],
 [.27,.72,.93],[.60,.77,1.03],[.37,.86,.81],[.67,.92,.72],
] as const;
const endArt=[
 [.25,.12,1.36,1],[.40,.17,1.91,1],[.58,.22,1.27,0],[.54,.28,1.47,1],
 [.71,.34,1.88,1],[.42,.37,1.45,0],[.60,.43,1.66,1],[.74,.51,1.53,0],
 [.51,.56,1.45,1],[.78,.60,1.13,1],[.59,.66,1.30,1],[.72,.72,1.04,0],
 [.65,.78,1.18,1],[.52,.88,.84,0],[.70,.92,.85,0],
 [.44,.09,1.51,1],[.60,.14,1.72,1],[.79,.16,1.19,0],[.22,.21,1.32,0],
 [.36,.24,1.56,1],[.31,.32,1.42,1],[.44,.45,1.13,0],[.28,.49,1.38,1],
 [.39,.53,.88,0],[.67,.57,.99,1],[.57,.68,1.22,0],[.74,.81,.82,1],
] as const;

/** Metric oriented wall canvas. Archive body is emitted separately at its
 * exact page vertices; the visible projected trim is deliberately shallow.
 * @param d destination Survey; @param a,b clockwise wall endpoints in ENU.
 * @param offset absolute origin subtraction for a standalone catalog card. */
function face(d:Survey,a:XZ,b:XZ,offset:XZ,faceKey:string){
 const l=span(a,b),t:XZ=[(b[0]-a[0])/l,(b[1]-a[1])/l],n:XZ=[-t[1],t[0]],f:XYZ=[n[0],0,n[1]];
 const pos=(u:number,y:number,distance:number):XYZ=>[a[0]+u*t[0]+distance*n[0]-offset[0],y,a[1]+u*t[1]+distance*n[1]-offset[1]];
 const r=(name:string,kind:string,ink:Ink,u0:number,u1:number,y0:number,y1:number,z=.033)=>{
  if(Math.min(u1-u0,y1-y0)<=0)return;
  d.quad(key+"."+faceKey+"."+name,kind,ink,pos(u0,y0,z),pos(u1,y0,z),pos(u1,y1,z),pos(u0,y1,z),f);
 };
 return {d,l,t,n,f,pos,r,faceKey};
}
type Face=ReturnType<typeof face>;

/** Hand-fit irregular mural sizes approximate photographed paint, not
 * vectorized photo pixels. Strokes lie on the panel, not in midair.
 * @param w wall frame; @param outline false gives a filled ochre cell.
 * @param z surface-normal offset beyond the physical coating. */
function honey(w:Face,tag:string,u:number,y:number,rad:number,outline:boolean,ink:Ink,z:number){
 const p=(j:number,t:number):XYZ=>{const a=(j+.5)*Math.PI/3;return w.pos(u+rad*Math.cos(a)*t,y+rad*Math.sin(a)*t,z);};
 const k=key+"."+w.faceKey+"."+tag,th=1-Math.min(.164/rad,.19);
 if(!outline){for(let i=1;i<5;i++)w.d.tri(k,"paintedFacadeMotif",ink,p(0,1),p(i,1),p(i+1,1),w.f);return;}
 for(let i=0;i<6;i++)w.d.quad(k,"paintedFacadeMotif",ink,p(i,1),p(i+1,1),p(i+1,th),p(i,th),w.f);
}

/** Photo-visible northwest elevation: sixteen plausible floor bands, six
 * glazing banks and three honeycomb piers. The LOD2 optical bands retain the
 * visible rhythm without allocating pane frames the camera cannot resolve. */
function northwest(w:Face){
 const {d,l,pos,n,t,r}=w,detail=d.lod!=="far";
 let panes=0;
 for(const [i,f] of amberPanels.entries()){
  const u=l*f,wide=l*panelWidth[i]!;
  // Small opaque raised caps visible over the olive pier align with their
  // own wall bays; they do not represent additional occupied storeys.
  r("olive."+i,"paintedPanel","yablokovaMuralOlive",u-wide/2,u+wide/2,1.55,h-.08,.066);
  d.box(key+".nw.crown."+i,"parapet","yablokovaMuralOlive",pos(u,h+.405,-.35),t,n,wide+.09,.91,.85);
  for(const [j,[frac,y,rad]] of rings.entries())if(detail||j%3===0){
   const variant=i===0?frac:i===1?1-frac*.86:frac*.89+.04;
   honey(w,"olive."+i+".mural."+j,u+(variant-.5)*wide,y*h+((j%3)-1)*i*.25,rad*(1+((i%3)-1)*.12),
        true,"yablokovaMuralOutline",.079);
  }
  if(detail)for(let f=1;f<16;f++)r("olive."+i+".skinJoint."+f,"masonryJoint","yablokovaMuralOlive",
    u-wide/2+.03,u+wide/2-.03,1.7+f*2.85,1.735+f*2.85,.069);
 }
 for(const [i,u0] of recessedBanks.entries()){
  const u=u0*l,width=l*(i===0||i===5?.065:.071);
  r("bankShadow."+i,"glazingReveal","glass2",u-width/2-.24,u+width/2+.24,1.68,h-.33,.099);
  for(let f=0;f<16;f++){
   const y=2.06+f*2.82,upper=y+2.01,tag="bank."+i+"."+f;
   const shade:Ink=(i*11+f*7)%7===0?"glass":"glass3";
   r(tag,"loggiaGlazing",shade,u-width/2+.12,u+width/2-.12,y,upper,.132);panes++;
   // At LOD2 the dark continuous bank backing already separates each pair
   // of panes. Half the shallow spandrel lips suffice at that distance.
   if(detail||f%2===0)r(tag+".spandrel","balconySlab","darkBlue",u-width/2-.07,u+width/2+.07,upper,upper+.50,.145);
   if(d.lod==="near"){
    for(const j of [.22,.49,.73])r(tag+".mullion."+j,"windowMullion","zinc",u+(j-.5)*width-.045,u+(j-.5)*width+.045,y,upper,.157);
    r(tag+".sill","windowSill","glass2",u-width/2,u+width/2,y-.085,y+.05,.160);
   }
  }
 }
 if(detail)for(const [i,k] of paneSlots.entries())for(let f=0;f<16;f++){
  const y=2.21+f*2.82,x=l*k;
  r("smallWindow."+i+"."+f,"window","smokeGlass",x-.34,x+.34,y,y+1.23,.043);
  if(d.lod==="near")r("smallWindow."+i+"."+f+".mullion","windowMullion","chalk",x-.05,x+.05,y,y+1.23,.051);
 }
 return panes;
}

/** The painted east end is largely a blank, cool grey panel seen above the
 * adjacent foreground. It is not a copy of the bays on the long wall. */
function northeastEnd(w:Face){
 const {l,r}=w;
 r("field","paintedPanel","baseGray",.045,l-.045,.92,h-.12,.04);
 for(const [i,[u,y,rad,filled]] of endArt.entries()){
  if(w.d.lod==="far"&&!filled)continue;
  honey(w,"mural."+i,u*l,y*h,rad,false,filled?"yablokovaMuralGold":"yablokovaMuralOlive",.056);
 }
 if(w.d.lod!=="far")for(let storey=1;storey<16;storey++){
  const y=1.65+2.86*storey;r("panelJoint."+storey,"masonryJoint","baseGray",.08,l-.09,y,y+.036,.049);
 }
}

/** One source-owned residential builder, not a row of clones.
 * @param d - Current mesh drawing/scope and LOD.
 * @param mode - Immutable-height archive or public-view facade.
 * @param centreCard - Set only for standalone Models card framing.
 */
function draw(d:Survey,mode:Mode,centreCard=false){
 const origin:XZ=centreCard?c:[0,0],v=(p:XZ,y:number):XYZ=>[p[0]-origin[0],y,p[1]-origin[1]];
 for(const [tag,p] of [["westernArchiveRoof",west],["easternArchiveRoof",east],["visualArchiveSeam",bridge]] as const)
  d.quad(key+"."+tag,tag==="visualArchiveSeam"?"surveySeam":"roof","roof",v(p[0],h),v(p[1],h),v(p[2],h),v(p[3],h),[0,1,0]);
 for(const [i,point] of outline.entries()){
  const tail=outline[(i+1)%outline.length]!,w=face(d,point,tail,origin,"archiveWall."+i);
  const known=i<4,wall:Ink=mode==="archive"?"stone":known?"chalk":"baseGray";
  if(mode==="archive"){w.r("envelope","wall",wall,0,w.l,0,h,0);continue;}
  w.r("envelope","wall",wall,0,w.l,0,h,0);
  w.r("lowConcrete","plinth","seamConcrete",0,w.l,.025,1.42,.009);
  if(known&&w.l>1)w.r("coping","parapet","sill",0,w.l,h-.17,h,.009);
 }
 const panes=mode==="archive"?0:northwest(face(d,...NORTH,origin,"northwest"));
 if(mode==="panorama")northeastEnd(face(d,...EAST,origin,"northeast"));
 return {sourceGroup:source.id,realFootprintFragments:source.fragments.length,archiveHeightM:h,
  renderedRoofMaxM:h+(mode==="panorama"?yablokovaFourMetrics.parapetRiseM:0),registeredEntrances:source.registeredEntrances,
  visibleFloorBands:mode==="panorama"?16:0,loggiaPanes:panes,frontReview:source.stationDate,
  facadeCoverage:"northwest and northeast public elevations only; unseen returns neutral"};
}

function model(v:GalleryValues){
 const lod:LOD=v.lod==="far"?"far":v.lod==="mid"?"mid":"near",d=new Survey(lod);
 return d.model(draw(d,v.heightMode==="archive"?"archive":"panorama",true));
}
const base=observedCard("perm-kondratovo-yablokova-4","Кондратово, Яблокова, дом №4","Пермь / Кондратово / Яблокова",
 "Жилой корпус с оливковыми панелями, орнаментом и остеклёнными лоджиями. Два исходных фрагмента одного дома; фасады по двум публичным панорамам сентября 2026 г.",
 lod=>model({lod}));
export const yablokovaFour={
 card:{...base,fields:[...base.fields,{key:"heightMode",kind:"select" as const,label:"Источники",group:"Модель",options:[
   {value:"panorama",label:"Панорама: видимые фасады"},{value:"archive",label:"Архив: исходная оболочка"},
 ]}],build:model},
};

/** Optional composition hook for the selected expansion; no existing city
 * owners or archive tile graph are modified. @param d game or preview sink.
 * @param gameCell optional physical 96m owner. @param mode evidence policy. */
export function drawKondratovoYablokovaFour(d:Survey,gameCell?:string,mode:Mode="panorama"){
 if(gameCell&&gameCell!==yablokovaFourCells[0])return;
 return draw(d,mode);
}
