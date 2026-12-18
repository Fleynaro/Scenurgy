import {Survey,observedCard,type Ink,type XYZ} from "../../../../../construction/observed-model";
import source from "./source.json";
import baked from "./generated.json";
import {drawKufonina18PublicElevation,kufonina18PublicElevationEvidence} from "./kufonina18-public-east-facets";
import {drawKufoninaEastThroughWalk,kufoninaEastThroughBounds} from "../kufonina-east-through-walk";
import {drawObservedPublicCourt} from "./observed-court";
import {drawKufoninaPublicLawnPlants,drawKufoninaLawnSapling} from "./observed-park-lawn";

const up:XYZ=[0,1,0];
export type EastResidentialId=keyof typeof source.building;
export const eastResidentialSource=source;
export const eastResidentialMetrics=baked.metrics;
type CellBounds=readonly [number,number,number,number];
const extents:Record<string,readonly number[]>={...baked.bounds};
for(const [k,v] of Object.entries(kufoninaEastThroughBounds)){
 const a=extents[k];
 extents[k]=a?[Math.min(a[0]!,v[0]!),Math.min(a[1]!,v[1]!),Math.max(a[2]!,v[2]!),Math.max(a[3]!,v[3]!)]:v;
}
export const eastResidentialBounds=extents as Record<string,CellBounds>;
export const eastResidentialOwners=baked.owners;
type FacadeEvidence={
 face:readonly number[];wall:Ink;paint:Ink;rows:number;view:readonly string[];
 profile?:string;gable?:number;loggiaBays?:readonly number[];
 entry?:{edge:number;center:readonly number[];openingWidthM:number;protectedDepthM:number;landingDepthM?:number;label:string};
 portal?:{heightM:number;footprint:readonly (readonly number[])[];opening:Readonly<Record<string,{loM:number;hiM:number}>>};
};
const evidence=source.facade as Readonly<Record<string,FacadeEvidence>>;

export function makeEastResidentialOwner(id:EastResidentialId){
 const raw=source.building[id],g=baked.owners[id],ev=evidence[id];
 const key="kondratovo.mulyanka.eastResidential."+id;
 const draw=(s:Survey,cell?:string,center=false):boolean=>{
  if(cell!==undefined&&cell!==g.cell)return false;
  const [e,n,E,N]=g.bounds,cx=center?(e!+E!)*.5:0,cz=center?(n!+N!)*.5:0;
  const xyz=(p:readonly number[],h:number):XYZ=>[p[0]!-cx,h,p[1]!-cz];
  for(const [a,b,c] of g.roof)
   s.tri(key+".roof","archiveMeasuredRoof",ev?"roof":"fadedZincRoof",xyz(a!,raw.height),xyz(b!,raw.height),xyz(c!,raw.height),up);
  for(const [r,ring] of raw.rings.entries()){
   const p=ring.slice(0,-1);
   const sign=Math.sign(p.reduce((a,b,k)=>{const c=p[(k+1)%p.length]!;return a+b[0]!*c[1]!-b[1]!*c[0]!;},0))*(r===0?1:-1);
   for(const [i,a] of p.entries()){
    const b=p[(i+1)%p.length]!,e=b[0]!-a[0]!,n=b[1]!-a[1]!,len=Math.hypot(e,n);
    if(len<.001)continue;
    const seam=source.sharedFacade;
    // Do not duplicate the wall between these touching original building owners.
    if(r===0&&id===seam.a&&i===seam.aEdge)continue;
    const bottom=r===0&&id===seam.b&&i===seam.bEdge?source.building[seam.a as EastResidentialId].height:0;
    const normal:XYZ=[sign*n/len,0,-sign*e/len],wall=key+".wall."+r+"."+i;
    if(r===0&&id===kufonina18PublicElevationEvidence.owner&&raw.height===kufonina18PublicElevationEvidence.heightM&&
      drawKufonina18PublicElevation(s,wall,i,len,raw.height,(u,y)=>[a[0]!-cx+e*u/len,y,a[1]!-cz+n*u/len],normal))
     continue;
    if(r!==0||!ev?.face.includes(i)){
     s.quad(wall,"archiveMeasuredWall","baseGray",xyz(a,bottom),xyz(b,bottom),xyz(b,raw.height),xyz(a,raw.height),normal);
     continue;
    }
    const P=(u:number,y:number):XYZ=>[a[0]!-cx+e*u/len,y,a[1]!-cz+n*u/len];
    let q=0;
    const entry=i===ev.entry?.edge?ev.entry:undefined,oldBldg=ev.profile==="yellowRedLoft";
    const eCenter=entry?(entry.center[0]!-a[0]!)*e/len+(entry.center[1]!-a[1]!)*n/len:0;
    const anchor=(extra:number,y:number):XYZ=>{const c=P(eCenter,y);return [c[0]+extra*normal[0],y,c[2]+extra*normal[2]];};
    const hDoor=2.44,halfDoor=(entry?.openingWidthM??0)/2,portal=ev.portal?.opening[i];
    const opening=entry?{loM:eCenter-halfDoor,hiM:eCenter+halfDoor,height:hDoor}
      :portal?{...portal,height:ev.portal!.heightM}:undefined;
    const rect=(tag:string,ink:Ink,x:number,X:number,y:number,Y:number)=>{
     if(X-x<.001||Y-y<.001)return;
     s.quad(wall+".observed."+tag+"."+q++,tag,ink,P(x,y),P(X,y),P(X,Y),P(x,Y),normal);
    };
    const fill=(tag:string,ink:Ink,x:number,X:number,y:number,Y:number)=>{
     // Keep the doorway an actual partition of the coplanar wall. No overlapping
     // painted quad, decal or material on an independently displaced wall plane.
     if(!opening||x>=opening.hiM||X<=opening.loM||y>=opening.height){
      rect(tag,ink,x,X,y,Y);return;
     }
     rect(tag,ink,x,X,Math.max(opening.height,y),Y);
     rect(tag,ink,x,Math.min(opening.loM,X),y,Math.min(Y,opening.height));
     rect(tag,ink,Math.max(opening.hiM,x),X,y,Math.min(Y,opening.height));
    };
    if(oldBldg&&i===ev.gable){
     // A visible yellow diagonal on the blind southern end, converging only in
     // color rather than inventing balconies or new facade openings.
     const y0=2.8,Y=raw.height-3.1;
     fill("observedGableBand","rust",0,len,0,y0);
     fill("observedGableBand","rust",0,len,Y,raw.height);
     s.tri(wall+".observed.gableMustard","observedGablePaint","mustardPanel",P(0,y0),P(len,y0),P(0,Y),normal);
     s.tri(wall+".observed.gableRust","observedGablePaint","rust",P(0,Y),P(len,y0),P(len,Y),normal);
     continue;
    }
    const mode=s.baseFacadeLod,size=mode==="far"?Math.max(3,Math.round(ev.rows*.31)):mode==="mid"?Math.min(8,Math.round(ev.rows*.58)):ev.rows;
    const bays=Math.max(1,Math.min(mode==="far"?5:mode==="mid"?9:18,Math.round(len/(mode==="far"?7.6:mode==="mid"?5.2:3.1))));
    fill("observedPlinth","darkBrick",0,len,0,.68);
    // White/cream enclosed loggia stacks and russet wall fields are observed.
    // Individual aperture spacing is schematic, not positioned from a photograph.
    for(let row=0;row<size;row++){
     const y=.68+(raw.height-1)*row/size,Y=.68+(raw.height-1)*(row+1)/size,G=Y-y;
     for(let j=0;j<bays;j++){
      const l=len*j/bays,r=len*(j+1)/bays,W=r-l,loggia=oldBldg?!!ev.loggiaBays?.includes(i):i===0||i===11||(j+1+(i%3))%4===0;
      const pig=oldBldg
       ? (loggia?(Math.floor(row*10/size)%5===3||Math.floor(row*10/size)%7===4?ev.wall:ev.paint)
          :(row>0&&i!==2?"mustardPanel":ev.wall))
       : ev.profile==="kufonina18"
         ? (loggia?(Math.floor(row*10/size)%5===3?ev.wall:ev.paint)
          :(row===Math.round(size*.76)&&i!==26?ev.paint:ev.wall))
         : loggia?ev.paint:ev.wall;
      const w=loggia?.11:.26;
      const rhythm=(j*31+row*7+i)%9;
      const b0=y+G*(loggia?.30:.23),b1=y+G*(loggia?.84:.68);
      fill("observedPaint",pig,l,r,y,b0);fill("observedPaint",pig,l,r,b1,Y);
      fill("observedPaint",pig,l,l+w*W,b0,b1);fill("observedPaint",pig,r-w*W,r,b0,b1);
      const begin=l+w*W,end=r-w*W;
      if(loggia&&mode==="near"&&end-begin>1.3){
       const mid=(begin+end)*.5;
       const rail=.042;
       fill("observedLoggiaFrame","frame",begin,end,b0,b0+rail);
       fill("schematicLoggia",rhythm<2?"glass2":"glass3",begin,mid-.023,b0+rail,b1);
       fill("observedMullion","frame",mid-.023,mid+.023,b0+rail,b1);
       fill("schematicLoggia",rhythm<4?"skyGlass":"glass2",mid+.023,end,b0+rail,b1);
      }else fill(loggia?"schematicLoggia":"schematicWindow",loggia?"glass3":mode==="near"&&rhythm<2?"glass3":"glass",begin,end,b0,b1);
     }
    }
    fill("observedRoofLip",ev.paint,0,len,raw.height-.32,raw.height);
    if(entry){
     rect("observedEntrance","door",eCenter-halfDoor,eCenter+halfDoor,0,hDoor);
     if(mode!=="far"){
      const u=[e/len,n/len] as const,v=[normal[0],normal[2]] as const,depth=entry.protectedDepthM,halfCanopy=1.28;
      s.box(wall+".canopy","observedEntranceCanopy","panelConcrete",anchor(depth*.49,2.67),u,v,halfCanopy*2,.23,depth+.08);
      for(const delta of [-1,1]){
       const c=P(eCenter+delta*(halfCanopy-.14),1.26),p=[c[0]+depth*.83*normal[0],c[1],c[2]+depth*.83*normal[2]] as const;
       s.box(wall+".canopy-post."+delta,"observedEntranceSupport","seamConcrete",p,u,v,.12,2.52,.12);
      }
      const landing=entry.landingDepthM??depth*1.572;
      s.box(wall+".landing","archiveAlignedEntranceLanding","footwayLinkPaving",anchor(landing/2,.012),u,v,2.05,.044,landing);
     }
    }
   }
  }
  if(ev?.portal){
   // The two photographs see through the same void. The long sides and soffit
   // are interior faces; both coplanar exterior wall quads stop at the portal.
   const {heightM:h,footprint}=ev.portal,p=footprint.slice(0,-1);
   const area=p.reduce((sum,a,i)=>{const b=p[(i+1)%p.length]!;return sum+a[0]!*b[1]!-b[0]!*a[1]!;},0);
   const inward=-Math.sign(area);
   for(const [i,a] of p.entries()){
    const b=p[(i+1)%p.length]!,e=b[0]!-a[0]!,n=b[1]!-a[1]!,L=Math.hypot(e,n);
    if(L<5)continue; // Portal dressing only; the two mouths stay open.
    s.quad(key+".throughArcade.reveal."+i,"observedArcadeWall","civicCream",
     xyz(a,0),xyz(b,0),xyz(b,h),xyz(a,h),[inward*n/L,0,-inward*e/L]);
   }
   for(let i=1;i<p.length-1;i++){
    s.tri(key+".throughArcade.soffit","observedArcadeSoffit","pale",xyz(p[0]!,h),xyz(p[i]!,h),xyz(p[i+1]!,h),[0,-1,0]);
   }
  }
  return true;
 };
 return {observed:!!ev,place:draw,card:observedCard("perm-kondratovo-archive-"+id,
  ev?.entry?.label??(ev?"Жилой корпус ":"Архивная группа ")+id,"Пермь / Кондратово / Северо-восток",
  ev?"Исходный контур, высота и сверенные по панорамам стороны. Окна схематичны.":"Исходный объём. Фасады не сверены.",
  lod=>{const s=new Survey(lod);draw(s,undefined,true);
   return s.model({sourceGroup:id,sourcePartCount:1,maxHeightM:raw.height,sourceFrame:source.frame,
    evidence:ev?.portal?"Observed through arcade and selected facade finishes; windows approximate":ev?"Selected facade colors observed; apertures schematic":"Original archive shell only"});})};
}

export function drawEastResidentialGround(s:Survey,cell?:string):void{
 const colors={observedLawn:["roadsideTurf",.018],rubber:["eastCourtRubber",.026],site:["seamConcrete",-.04],green:["roadsideTurf",.018],walk:["footwayLinkPaving",.032],road:["roadWingTarmac",.029]} as const;
 for(const [id,block] of Object.entries(baked.cells)){
  if(cell!==undefined&&cell!==id)continue;
  for(const [kind,ts] of Object.entries(block)){
   const [ink,h]=colors[kind as keyof typeof colors],p=(a:readonly number[]):XYZ=>[a[0]!/1000,h,a[1]!/1000];
   for(const [a,b,c] of ts)s.tri("kondratovo.mulyanka.eastResidential."+id+"."+kind,
    kind==="site"?"neutralPreviewGround":kind==="rubber"?"observedPublicRubber":kind==="observedLawn"?"observedPublicLawn":"archivePublic"+kind,ink,p(a!),p(b!),p(c!),up);
  }
 }
 drawKufoninaEastThroughWalk(s,cell);
 drawObservedPublicCourt(s,cell);
 drawKufoninaPublicLawnPlants(s,cell);
 for(const [i,t] of baked.trees.entries()){
  if(cell!==undefined&&cell!==t.cell)continue;
  const {e,n}=t,v=.88+(i*3%5)*.11,k="kondratovo.mulyanka.eastResidential.schematicTree."+i,ring=s.lod==="near"?8:5;
  if(drawKufoninaLawnSapling(s,k,t.ref,e,n))continue;
  s.rod(k+".trunk","schematicTreeTrunk","bark",[e,.02,n],[e,2.4*v,n],.12,.06,ring);
  s.rod(k+".lower","schematicTreeCanopy","canopyOlive",[e,1.9*v,n],[e,3.54*v,n],.34,1.69*v,ring);
  s.rod(k+".upper","schematicTreeCanopy","canopyLeafTip",[e,3.52*v,n],[e,5.2*v,n],1.69*v,.13,ring);
 }
}
