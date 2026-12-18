import type {GalleryBuilder,GalleryValues} from "@scenurgy/asset-sdk";
import {gableProfile, type GableRoof} from "./gable-roof";
import {dutchHipProfile} from "./dutch-hip-roof";
import {crossroadsRoof} from "./cross-gable-roof";
import {steppedGableRoof} from "./stepped-gable-roof";
import {facadeKey,facadePointCovered,sharedFacadeCovers,visibleWallRects} from "./shared-facade-ownership";
import {observedCard,Survey,type Ink,type LOD,type XZ,type XYZ} from "../../../construction/observed-model";
import {sourcePoint} from "../coords";
import {displayHeightM,readRoof,type HeightSurvey} from "../chunks/15-21490-9903/houses/vertical-survey";

type EdgeSide="east"|"west"|"north"|"south";
type Family="russet-loggia"|"red-rhythm"|"cocoa-gallery"|"ochre-columns"|"warm-patchwork"|"brick-pier"|"pale-panel"|"two-tone"|"open-balcony"|"plain";
export type StudyHeightMode="archive"|"panorama";
/** When archiveHeightUnavailable is set, zero is only the plan buffer height,
  * never an observed or nominal building height. */
type Part={id:string;height:number;archiveHeightUnavailable?:boolean;rings:number[][][];roof:number[];source:(number|string)[][]};
export interface SurveyedHouse {
  id:string;group:string;label:string;number:string;ownerTile:string;anchorTile:number[];units:number;parts:Part[];
  doors:{source:(number|string)[];point:number[];part:string;edge:number}[];
}
export interface SurveyFacade {
  family:Family;
  /** Typical opening spacing and non-repeating course break, pinned to this
   * elevation, not shared controls users could morph into another address. */
  bayM:number;
  wall:Ink;
  detail:Ink;
}
export interface ReviewedWall {
  partId:string; length:number; h:number; archiveHeight:number; plinth:number; lod:LOD; outward:XZ; tangent:XZ;
  northFrom:number; edgeIndex:number; base:number;
  /** Position tests use the source outline, both for sharing a wall and for
   * leaving mapped ground level residential openings at their true points. */
  showAt(u:number,y:number):boolean;
  rect(tag:string,kind:string,ink:Ink,from:number,to:number,bottom:number,top:number,offset?:number):void;
  box(tag:string,kind:string,ink:Ink,centreU:number,centreY:number,width:number,height:number,depth:number):void;
  /** Small observed architectural skin in edge-local [u,height,outward]
   * metres. It does not change the wall line or the archived source. */
  projectedQuad?(tag:string,kind:string,ink:Ink,points:readonly [XYZ,XYZ,XYZ,XYZ],
    normal:"in"|"out"|"left"|"right"|"up"|"down"):void;
  /** Rounded, sighted exterior relief on the fixed wall plane, not a
   * second footprint; owners which only use flat surfaces need not use it. */
  bowedCourse?(tag:string,kind:string,ink:Ink,from:number,to:number,mid:number,height:number,bulge:number):void;
}
/** A solid exterior pocket, not a pass-through opening. Coordinates live in
 * the reviewed source wall frame; the archive roof and foundation never move. */
export interface WallRecess {
  readonly id:string;
  readonly left:number; readonly right:number;
  readonly bottom:number; readonly top:number; readonly depth:number;
  readonly back:Ink; readonly returns:Ink;
}
export interface HouseReview {
  readonly description:string;
  /** Optional viewer disambiguation; the archive address is still unchanged. */
  readonly displayNote?:string;
  readonly unobserved:SurveyFacade;
  readonly fronts:Partial<Record<EdgeSide,SurveyFacade>>;
  /** Street photo IDs are evidence only. No textures or stored photographic pixels. */
  readonly sightings:readonly string[];
  readonly floors?:(part:Part)=>number;
  readonly streetPlinth?:Ink;
  /** Owner-specific photographic ridge, only where independently observed. */
  readonly photographedRoof?:Readonly<Record<string,GableRoof>>;
  /** Material can be observed even where a roof profile cannot be reconciled. */
  readonly flatRoofPigments?:Readonly<Record<string,Ink>>;
  readonly limitedFrontage?:boolean;
  /** Distinguish a checked roof-only silhouette from an observed facade. */
  readonly facadeEvidence?:string;
  /** Exact directional detail is optional and belongs to a single frozen house.
   * Returning undefined requests the general compatible unobserved treatment. */
  readonly buildObservedWall?:(wall:ReviewedWall,mode:StudyHeightMode)=>number|undefined;
  /* Only independently observed recesses; no positive projection or navigation
   * hole is inferred. Archive and unobserved facades keep their original field. */
  readonly wallRecesses?:(w:{edgeIndex:number;partId:string;length:number;wallBottom:number;h:number},mode:StudyHeightMode)=>readonly WallRecess[];
  readonly calibratedFlat?:HeightSurvey;
  /** Extra roof volumes inside a lower footprint; their facade starts only at
   * the supporting roof to avoid drawing a second wall over the same brick. */
  readonly raisedRoofParts?:Readonly<Record<string,string>>;
  /** Separate source volumes with confirmed identical outer wall planes. */
  readonly overlappingExteriorParts?:boolean;
  /** A verified upper volume continues on precisely the same exterior plane. Do not invent a
   * metal eave or raised-volume plinth halfway up that wall. Absent by default. */
  readonly continuousWallAt?:(partId:string,edgeIndex:number)=>"rises-above"|"rises-from-below"|undefined;
}
const roundedGlass=["smokeGlass","skyGlass","glass2","curtain","glass","glass3"] as const;
const outlineArea=(points:readonly XZ[])=>points.reduce((sum,a,i)=>{const n=points[(i+1)%points.length]!;return sum+a[0]*n[1]-a[1]*n[0];},0)/2;
const asPoint=(s:SurveyedHouse,p:number[]):XZ=>sourcePoint(s.anchorTile[1]!,p[0]!/s.units,p[1]!/s.units,s.anchorTile[0]!);
function inPolygon(p:XZ,r:readonly XZ[]){
  let hit=false;for(let i=0,j=r.length-1;i<r.length;j=i++){
    const a=r[i]!,b=r[j]!;
    if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])hit=!hit;
  }return hit;
}
/** A small reusable exterior grammar. Identity, roof and plan are fixed to the
 * address. Visible course/finish rules are supplied by its independent file.
 * In an unobserved elevation use an explicit, compatible approximation. */
export function drawSurveyedHouse(d:Survey,s:SurveyedHouse,design:HouseReview,centered=false,mode:StudyHeightMode="panorama") {
  const pos=s.parts.map(part=>part.rings.map(r=>r.map(v=>asPoint(s,v))));
  const flatTop=s.parts.map(part=>displayHeightM(readRoof(part,design.calibratedFlat),mode));
  const top=s.parts.map((part,i)=>
    mode==="panorama"?(design.photographedRoof?.[part.id]?.ridgeM??flatTop[i]!):part.height);
  const base=s.parts.map((part,index)=>{
    const support=design.raisedRoofParts?.[part.id];
    if(!support)return 0;
    const i=s.parts.findIndex(p=>p.id===support);
    // A cap can be above the archive wall but below the calibrated supporting
    // roof. Compare effective wall tops in the same edition, never survey to archive.
    const capWallTop=mode==="panorama"?(design.photographedRoof?.[part.id]?.eaveM??flatTop[index]!):part.height;
    if(i<0||top[i]!>=capWallTop)throw Error("Invalid roof support: "+part.id);
    return top[i]!;
  });
  // Only full-height flat-walled parts can mask a wall. Raised caps and gables
  // have their own lower/profile geometry and must not mask an unseen volume.
  const shared=design.overlappingExteriorParts?sharedFacadeCovers(s.parts.flatMap((part,i)=>
    base[i]===0&&!(mode==="panorama"&&design.photographedRoof?.[part.id])&&!part.archiveHeightUnavailable?
    [{id:part.id,rings:pos[i]!,height:flatTop[i]!}]:[])):undefined;
  const flat=pos.flat(2), along=flat.map(p=>p[0]), north=flat.map(p=>p[1]);
  const ox=centered?(Math.min(...along)+Math.max(...along))/2:0,oz=centered?(Math.min(...north)+Math.max(...north))/2:0;
  let windowGroups=0,anchoredDoors=0,renderedRoofMaxM=0;
  for(const [p,part] of s.parts.entries()){
    const roof=mode==="panorama"?design.photographedRoof?.[part.id]:undefined;
    if(roof&&roof.sourceHeightM!==part.height)throw Error("Recheck a changed roof source: "+part.id);
    const h=roof?.eaveM??flatTop[p]!,ground=base[p]!,id="kondratovo."+s.group+"."+part.id;
    renderedRoofMaxM=Math.max(renderedRoofMaxM,roof?.ridgeM??h);
    const rings=pos[p]!.map(r=>r.map(([x,z])=>[x-ox,z-oz] as XZ)),verts=rings.flat();
    if(part.archiveHeightUnavailable&&!roof){
      for(let i=0;i<part.roof.length;i+=3){
        const xyz=(j:number):XYZ=>[verts[part.roof[i+j]!]![0],.013,verts[part.roof[i+j]!]![1]];
        d.tri(id+".footprint","sourceFootprint","stone",xyz(0),xyz(1),xyz(2),[0,1,0]);
      }
      continue; // An unavailable source h is not an invented extrusion or entrance.
    }
    const gable=roof?(roof.steppedGable?steppedGableRoof(roof,rings[0]!,part.roof,id,d):
      roof.crossWing?crossroadsRoof(roof,verts,id,d):
      roof.dutchHip?dutchHipProfile(roof,verts,id,d):gableProfile(roof,verts,id,d)):undefined;
    const floors=design.floors?.(part)??Math.max(1,Math.round(h/3));
    const plinth=ground+Math.min((h-ground)*.27,ground===0?1.06:.19), step=(h-ground-.70)/floors,roofMargin=Math.min(.5,step*.15);
    const covered=(v:XYZ)=>pos.some((other,j)=>j!==p&&top[j]!>v[1]+.04&&base[j]!<=v[1]&&
      inPolygon([v[0]+ox,v[2]+oz],other[0]!)&&!other.slice(1).some(r=>inPolygon([v[0]+ox,v[2]+oz],r)));
    for(let idx=0;idx<part.roof.length;idx+=3){
      const a=verts[part.roof[idx]!]!,b=verts[part.roof[idx+1]!]!,c=verts[part.roof[idx+2]!]!;
      if(gable)gable.slope([a,b,c]);
      else d.tri(id+".roof","flatRoof",design.flatRoofPigments?.[part.id]??"roof",[a[0],h,a[1]],[b[0],h,b[1]],[c[0],h,c[1]],[0,1,0]);
      if(ground===0)d.tri(id+".base","foundation","stone",[a[0],0,a[1]],[b[0],0,b[1]],[c[0],0,c[1]],[0,-1,0]);
    }
    for(const [ri,r] of rings.entries()){
      const sign=Math.sign(outlineArea(r))*(ri? -1:1);
      for(const [i,a] of r.entries()){
        const b=r[(i+1)%r.length]!,length=Math.hypot(b[0]-a[0],b[1]-a[1]);if(length<=.003)continue;
        const t:XZ=[(b[0]-a[0])/length,(b[1]-a[1])/length],n:XZ=[sign*t[1],-sign*t[0]],normal:XYZ=[n[0],0,n[1]];
        const at=(u:number,y:number,depth=0):XYZ=>[a[0]+t[0]*u+n[0]*depth,y,a[1]+t[1]*u+n[1]*depth];
        const face=id+".wall."+ri+"."+i;
        const covers=shared?.get(facadeKey(part.id,ri,i))??[];
        const side:EdgeSide=Math.abs(n[0])>=Math.abs(n[1])?(n[0]>0?"east":"west"):(n[1]>0?"north":"south");
        const palette=(!ri&&design.fronts[side])||design.unobserved,type=palette.family;
        const box=(tag:string,kind:string,ink:Ink,u:number,y:number,w:number,dy:number,dep:number)=>{
          if(!covers.length||tag.startsWith("entry.")){d.box(face+"."+tag,kind,ink,at(u,y,dep/2),t,n,w,dy,dep);return;}
          for(const [left,right,bottom,top] of visibleWallRects([u-w/2,u+w/2,y-dy/2,y+dy/2],covers)){
            d.box(face+"."+tag,kind,ink,at((left+right)/2,(bottom+top)/2,dep/2),t,n,right-left,top-bottom,dep);
          }
        };
        function rect(tag:string,kind:string,ink:Ink,xa:number,xb:number,lo:number,hi:number,depth=0){
          if(xb-xa<.002||hi-lo<.002)return;
          const emit=(l:number,r:number,bottom:number,top:number)=>
            d.quad(face+"."+tag,kind,ink,at(l,bottom,depth),at(r,bottom,depth),at(r,top,depth),at(l,top,depth),normal);
          if(!covers.length||tag.startsWith("entry.")){emit(xa,xb,lo,hi);return;}
          for(const a of visibleWallRects([xa,xb,lo,hi],covers))emit(...a);
        }
        function bowedCourse(tag:string,kind:string,ink:Ink,from:number,to:number,mid:number,diameter:number,bulge:number){
          if(to-from<.04||diameter<=0||bulge<=0)return;
          const shape=(u:number,theta:number)=>at(u,mid+Math.sin(theta)*diameter*.5,Math.cos(theta)*bulge+.004);
          const faces=d.lod==="near"?6:d.lod==="mid"?3:1;
          for(let i=0;i<faces;i++){
            const a=i*Math.PI/faces-Math.PI/2,b=(i+1)*Math.PI/faces-Math.PI/2;
            d.quad(face+"."+tag,kind,ink,shape(from,a),shape(to,a),shape(to,b),shape(from,b),normal);
          }
        }
        const projectedQuad:NonNullable<ReviewedWall["projectedQuad"]>=(key,kind,ink,points,winding)=>{
          const inward:XYZ=[-n[0],0,-n[1]],l:XYZ=[-t[0],0,-t[1]],r:XYZ=[t[0],0,t[1]];
          const orient:Record<typeof winding,XYZ>={in:inward,out:normal,left:l,right:r,up:[0,1,0],down:[0,-1,0]};
          const toWorld=([u,y,q]:XYZ)=>at(u,y,q);
          d.quad(face+"."+key,kind,ink,toWorld(points[0]),toWorld(points[1]),toWorld(points[2]),toWorld(points[3]),orient[winding]);
        };
        const roofH=h-roofMargin;
        const baseStyle=design.streetPlinth??"stone";
        // Shape follows the archivable wall plane. Thin architectural stock is an
        // overlay, with separated intervals where practical instead of image decals.
        const join=design.continuousWallAt?.(part.id,i);
        if(join!=="rises-from-below")rect("foot",ground===0?"plinth":"roofCapFlashing",baseStyle,0,length,ground,plinth);
        const wallBottom=join==="rises-from-below"?ground:plinth;
        const voids=ri===0?design.wallRecesses?.({edgeIndex:i,partId:part.id,length,wallBottom,h},mode)??[]:[];
        if(!voids.length)rect("field","brickWall",palette.wall,0,length,wallBottom,h);
        else {
          // A true recessed loggia has four reveal surfaces, not dark glazing
          // pasted onto the outside masonry. Preserve the unmodified outside
          // plane around it, then close the pocket so the building stays solid.
          for(const [k,v] of voids.entries()){
            const {left:l,right:r,bottom:lo,top:hi,depth}=v;
            if(covers.length||l<=.002||r>=length-.002||lo<=wallBottom+.002||hi>=h-.002||l>=r||lo>=hi||
              !(depth>.01&&depth<=2)||![l,r,lo,hi].every(Number.isFinite)||
              voids.slice(0,k).some(q=>q.left<r&&q.right>l&&q.bottom<hi&&q.top>lo)||
              ![l,r].every(u=>inPolygon([a[0]+ox+u*t[0]-depth*n[0],a[1]+oz+u*t[1]-depth*n[1]],pos[p]![ri]!)))
              throw Error("Invalid exterior recess "+face+"."+v.id);
            const tag="recess."+v.id, atBack=(u:number,y:number)=>at(u,y,-depth);
            rect(tag+".back","recessBack",v.back,l,r,lo,hi,-depth);
            d.quad(face+"."+tag+".left","recessReveal",v.returns,at(l,lo),atBack(l,lo),atBack(l,hi),at(l,hi),[t[0],0,t[1]]);
            d.quad(face+"."+tag+".right","recessReveal",v.returns,at(r,lo),atBack(r,lo),atBack(r,hi),at(r,hi),[-t[0],0,-t[1]]);
            d.quad(face+"."+tag+".sill","recessThreshold",v.returns,at(l,lo),at(r,lo),atBack(r,lo),atBack(l,lo),[0,1,0]);
            d.quad(face+"."+tag+".ceiling","recessReveal",v.returns,at(l,hi),at(r,hi),atBack(r,hi),atBack(l,hi),[0,-1,0]);
          }
          const cuts=[...new Set([0,length,...voids.flatMap(v=>[v.left,v.right])])].sort((a,b)=>a-b);
          for(let k=1;k<cuts.length;k++){
            const l=cuts[k-1]!,r=cuts[k]!,u=(l+r)/2;
            let y=wallBottom;
            for(const v of voids.filter(v=>v.left<u&&v.right>u).sort((a,b)=>a.bottom-b.bottom)){
              rect("field","brickWall",palette.wall,l,r,y,v.bottom);y=v.top;
            }
            rect("field","brickWall",palette.wall,l,r,y,h);
          }
        }
        if(gable)gable.wall(face+".atticWall",a,b,palette.wall,normal);
        if(!gable&&join!=="rises-above"&&d.lod!=="far"&&!covered(at(length/2,h-.10,.08)))
          box("eave","metalRainEdge","roof",length/2,h-.07,length,.12,.12);
        const doors=s.doors.filter(x=>ri===0&&x.part===part.id&&x.edge===i).map(door=>{
          const [x,z]=asPoint(s,door.point),dx=x-ox-a[0],dz=z-oz-a[1];
          return {door,u:dx*t[0]+dz*t[1],depth:Math.max(.04,dx*n[0]+dz*n[1])};});
        function drawDoors() {
          for(const {door,u,depth} of doors){
            const tag="entry."+door.source[2],p=at(u,1.16,depth);
            if(covered(p))continue;
            rect(tag+".reveal","entranceReveal","stone",u-.74,u+.74,.04,2.49,depth+.014);
            rect(tag+".leaf","entranceDoor","door",u-.53,u+.53,.10,2.29,depth+.035);
            if(d.lod!=="far"){
              box(tag+".shelter","entranceCanopy","sill",u,2.58,2.0,.115,1.10);
              box(tag+".landing","entranceLanding","stone",u,.108,1.57,.216,.89);
            }
            anchoredDoors++;
          }
        }
        const exactFront=ri===0?design.buildObservedWall?.({partId:part.id,length,h,archiveHeight:part.height,
          plinth,lod:d.lod,outward:n,tangent:t,northFrom:a[1]+oz,edgeIndex:i,base:ground,
          showAt:(u,y)=>!facadePointCovered(covers,u,y)&&!covered(at(u,y,.14))&&(y>2.6||!doors.some(v=>Math.abs(v.u-u)<1.64)),rect,box,projectedQuad,bowedCourse},mode):undefined;
        if(exactFront!==undefined){windowGroups+=exactFront;drawDoors();continue;}
        if(ground>0)continue; // Raised roof volumes have their own observed cap styling, not new living floors.
        const crossEnd=side==="north"||side==="south";
        if(type==="pale-panel")for(let j=1;j<floors;j++){
          const y=.36+j*step;rect("panelSeam."+j,"precastPanelSeam","seamConcrete",0,length,y,y+.032,.027);}
        if(type==="two-tone")for(let k=0,n=Math.max(1,Math.round(length/palette.bayM));k<n;k++){
          const w=length/n;if(k%3!==1)
            rect("whiteStuccoPier."+k,"contrastingPlaster","chalk",w*k+.05,w*(k+1)-.05,plinth,h-.09,.029);
        }
        if(type==="russet-loggia"&&crossEnd){
          for(let k=1;k<floors;k++){
            const y=step*k+.53;rect("plainStripe."+k,"brickBelt","chalk",0,length,y,y+.19,.014);}
        }
        if(type==="russet-loggia"||type==="red-rhythm"){
          const top=Math.min(step+.51,3.1);
          rect("russetBase","brickBelt","russet",0,length,plinth,top,.025);
          if(type==="russet-loggia"&&d.lod!=="far")for(let k=1;k<=3;k++){
            const y=plinth+(top-plinth)*k/4;rect("whiteCourse."+k,"brickBelt","chalk",0,length,y,y+.047,.044);}
          if(type==="red-rhythm")for(const [k,y]of [roofH-1.20,roofH-3.74].entries())
            if(y>plinth)rect("redUpperCourse."+k,"brickBelt","russet",0,length,y,y+.37,.028);
        }
        if(length<1.80)continue;
        const bays=Math.max(1,Math.round(length/palette.bayM)),wBay=length/bays;
        for(let k=0;k<bays;k++){
          const u=(k+.5)*wBay;
          const r1=palette.family==="russet-loggia"&&!crossEnd&&k%3!==1;
          const r2=(type==="red-rhythm"&&!crossEnd&&k%3!==2)||(type==="two-tone"&&k%3===1);
          const r3=type==="cocoa-gallery"&&k%4!==2;
          const r4=type==="ochre-columns"&&k%3!==2;
          const broad=r1||r2||r3||r4;
          const wide=Math.min(wBay*.87,type==="cocoa-gallery"?5.45:4.15);
          const projection=r1?.60:r2?.27:r3?.34:r4?.48:0;
          if((r3||r4||r2)&&wide>1.55){
            const c=Math.min(step+.47,h-.6);
            rect("loggiaTint."+k,"verticalBrickField",palette.detail,u-wide/2,u+wide/2,c,h-.11,.038);
          }
          if(type==="brick-pier"){
            // №35A uses vertical red and straw bands rather than a ribbon
            // of glazing. Different solids above windows remain actual brick.
            const w=wBay*(k%2===0?.65:.48),ink=k%3===0?"russet":k%3===1?"warmBand":"goldBrick";
            rect("pier."+k,"brickPier",ink,u-w/2,u+w/2,plinth,h-.13,.033);
            if(d.lod!=="far"&&k%2===1)for(let j=0;j<floors*2;j++){
              const y=plinth+(h-plinth-.2)*(j+.45)/(floors*2);
              rect("pierCourse."+k+"."+j,"brickCourse","honey",u-w*.46,u+w*.46,y,y+.087,.043);}
          }
          if(type==="warm-patchwork"){
            const cellN=d.lod==="far"?1:Math.max(2,Math.trunc(wBay/1.3));
            for(let j=0;j<floors;j++)for(let l=0;l<cellN;l++){
              const band=(i*7+k*17+j*23+l*11+p*3)%13;
              const color=band<3?"honey":band<6?"warmBand":band<9?"russet":band<11?"darkBrick":"warmBrick";
              rect("patch."+k+"."+j+"."+l,"variegatedBrick",color,
                u-wBay/2+l*wBay/cellN,u-wBay/2+(l+1)*wBay/cellN,.50+j*step,.50+(j+1)*step,.032);
            }
          }
          for(let f=0;f<floors;f++){
            const y=.41+(f+.57)*step;if(y>roofH-.45||facadePointCovered(covers,u,y)||covered(at(u,y,.14)))continue;
            // Retain visible photograph-derived rhythm (full-depth red loggias,
            // or widely separated multi-pane groups) even in the Far model.
            const floorIsGallery=broad&&f>=1&&wide>1.58;
            const openPlatform=type==="open-balcony"&&f>0&&k%4===1&&d.lod!=="far"&&wBay>=2.55;
            if(f===0&&doors.some(v=>Math.abs(v.u-u)<1.64))continue;
            const name="bay."+k+"."+f;
            const paneHeight=Math.min(floorIsGallery?1.47:1.37,step*.55);
            const wp=floorIsGallery?wide:Math.min(crossEnd&&type==="russet-loggia"?1.12:1.57,wBay*.67);
            const x0=u-wp/2,x1=u+wp/2;
            if(openPlatform){
              // This particular five-storey building has open landings, not
              // enclosed oriels. Build the physical slab and its porous guardrail.
              const pw=Math.min(2.0,wBay*.83),bottom=y-.95,front=.69,cap=.63;
              box(name+".openSlab","balconySlab","sill",u,bottom,pw,.18,front+0.04);
              const y0=bottom+.08, y1=bottom+.80;
              d.rod(face+"."+name+".openGuardTop","metalBalconyGuard","zinc",at(u-pw*.48,y1,cap),at(u+pw*.48,y1,cap),.02,.02,5);
              for(const [j,x] of [u-pw*.48,u+pw*.48].entries())
                d.rod(face+"."+name+".openGuardSide."+j,"metalBalconyGuard","zinc",at(x,y1,.04),at(x,y1,cap),.018,.018,5);
              const bars=d.lod==="near"?7:4;
              for(let i=0;i<bars;i++){const x=u+pw*.94*(i/(bars-1)-.5);
                d.rod(face+"."+name+".openVertical."+i,"metalBalconyGuard","zinc",at(x,y0,cap),at(x,y1,cap),.011,.011,5);}
            }
            if(d.lod!=="far"&&floorIsGallery){
              const dep=projection;
              const low=y-paneHeight/2-.4, baseH=r1?.74:.40;
              box(name+".spandrel","balconyParapet",r1||r2?"russet":palette.detail,u,low,wp,baseH,dep+.039);
              box(name+".returns","glazedBay",type==="two-tone"?"warmBand":"frame",u,y,wp,paneHeight,dep+.024);
              if(d.lod==="near")box(name+".sill","windowSill","sill",u,y-paneHeight/2-.025,wp+.07,.076,dep+.092);
            }else rect(name+".frame","windowFrame","frame",x0,x1,y-paneHeight/2,y+paneHeight/2,.06);
            const dep=d.lod!=="far"&&floorIsGallery?projection+.037:.074;
            const lights=floorIsGallery?(d.lod==="far"?2:Math.max(3,Math.round(wp/.68))):d.lod==="far"?1:2;
            for(let c=0;c<lights;c++){
              const l=x0+c*wp/lights+.038,v=x0+(c+1)*wp/lights-.037;
              rect(name+".pane."+c,"windowPane",roundedGlass[(i*5+c+k*3+f*7+p)%roundedGlass.length]!,
                l,v,y-paneHeight/2+.068,y+paneHeight/2-.066,dep);
            }
            windowGroups++;
          }
        }
        drawDoors();
      }
    }
  }
  return {windowGroups,sourceVolumes:s.parts.length,anchoredDoors,sourceDoorAnchors:s.doors.length,
    facadeObservations:design.sightings.length,archiveRoofMaxM:Math.max(...s.parts.map(p=>p.height)),renderedRoofMaxM};
}
export function surveyedHouse(source:SurveyedHouse,design:HouseReview){
  const build=(lod:LOD,mode:StudyHeightMode="panorama")=>{
    const d=new Survey(lod);const facts=drawSurveyedHouse(d,source,design,true,mode);
    return d.model({...facts,sourceGroup:source.group,sourceOwner:source.ownerTile,address:source.number,
      ...(source.parts.some(p=>p.archiveHeightUnavailable)?{archiveHeightNote:"height unavailable in source; archive mode shows the affected plan only"}:{}),
      facadeEvidence:design.facadeEvidence??(design.limitedFrontage?"one clear public face; other elevations provisional":"visible finishes and rhythm from street panoramas; hidden elevations inferred"),
      elevationEvidence:mode==="panorama"&&design.calibratedFlat?"independently corroborated photo elevation; archive stored separately":
        design.photographedRoof&&mode==="panorama"?"visible relative roof profile; elevation estimated":
        source.parts.some(p=>p.archiveHeightUnavailable)?"archive height unavailable; plan only for affected parts":"archive nominal; no survey-to-roof correction"});
  };
  const card=observedCard(source.id,"Кондратово, дом "+source.number,"Пермь / Кондратово / Дома",design.description,build);
  const name=design.displayNote?card.name+" · "+design.displayNote:card.name;
  const withEdition = design.photographedRoof||design.calibratedFlat ? {
    fields:[...card.fields,{key:"heightMode",label:"Крыша",group:"Обмер",kind:"select" as const,
      options:[{value:"panorama",label:"По панорамам"},{value:"archive",label:"Исходные отметки"}]}],
    presets:[
      {name:"Видимая кровля",description:design.description,values:{lod:"near",heightMode:"panorama"}},
      {name:"Исходная карта",description:"Исходная высота без визуального контура кровли.",values:{lod:"near",heightMode:"archive"}},
    ],
  } : {};
  const cardWithEdition = {...card,...withEdition,name,
    build:(v:GalleryValues)=>build(v.lod==="far"?"far":v.lod==="mid"?"mid":"near",
      v.heightMode==="archive"?"archive":"panorama")
  } satisfies GalleryBuilder;
  return {card:cardWithEdition,place:(draw:Survey,mode:StudyHeightMode="panorama")=>drawSurveyedHouse(draw,source,design,false,mode)};
}
