import type {AddressElevationReader} from "./address-elevation";
import { sixAEastFront } from "./six-a-east";
import {isSixASouthShop,sixASouthShop} from "./six-a-south-shop";
import {fourNorthGlazing,fourNorthPlinthM,isFourNorthWall} from "./four-north-brick";
import { facadeKey, facadePointCovered, sharedFacadeCovers, visibleWallRects } from "../../../construction/shared-facade-ownership";
import { displayHeightM, readRoof, selectedHeightMode, type HeightMode, type HeightSurvey } from "./vertical-survey";
import type { GalleryValues } from "@scenurgy/asset-sdk";
import { Survey, observedCard, type Ink, type LOD, type XZ, type XYZ } from "../../../../../construction/observed-model";
import { sourcePoint } from "../../../coords";
import {getNorthPorch,observedNorthPorch} from "../../15-21490-9902/residential-four-north/porch";
/** The calibrated dimensions and source part IDs belong to this edition of the archive.
 * Local integer coordinates are tile fractions (1/16384), not metres or game chunks. */
export interface HouseSource {
  id:string;group:string;label:string;number:string;anchorTile:number[];units:number;
  parts:{id:string;height:number;rings:number[][][];roof:number[];source:(string|number)[][]}[];
  doors:{source:(string|number)[];no:string;point:number[];part:string;edge:number}[];
}
interface Arch {
  key:string;
  style:"silicate"|"ochre"|"mixed6";
  levels:(part:HouseSource["parts"][number])=>number;
  roofSurvey?:HeightSurvey;
  overlappingExteriorParts?:boolean;
  publicElevation?:AddressElevationReader;
}
/** №4 only, independently observed from the west: retail/plaster at grade,
 * an ordinary window row above it, then four red enclosed balconies. The
 * same observed window scale is retained; these are not scaled archive meshes.
 * Five upper rows from two near-normal street views; elevations rounded to
 * useful modelling precision. Away from the street, house style is inferred. */
const fourCourseBottomM=[.48,3.46,6.37,9.30,12.23,15.16] as const;
const fourPlainGlazing=[
  [-31.75,-27.45,3,6], // western reveal above the photographed road arch
  [-63.35,-53.95,1,11], // west storefront, multiple white sashes in one recessed corridor
  [-91.10,-85.40,1,7], // next corridor down the same street, visibly narrower
] as const;
const position=(s:HouseSource,p:number[]):XZ=>sourcePoint(s.anchorTile[1]!,p[0]!/s.units,p[1]!/s.units,s.anchorTile[0]!);
const mag=(a:XZ,b:XZ)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const area=(p:readonly XZ[])=>p.reduce((v,a,i)=>{const b=p[(i+1)%p.length]!;return v+a[0]*b[1]-a[1]*b[0]},0)/2;
function inside(p:XZ,r:readonly XZ[]){let odd=false;for(let i=0,j=r.length-1;i<r.length;j=i++){const a=r[i]!,b=r[j]!;if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])odd=!odd;}return odd;}
/** Draw facade/roof in the exact same space as the street. Only the standalone card
 * is recentered for an easy orbit; survey points, entrance anchors and HUD coordinates do not change. */
export function drawHouse(draw:Survey,s:HouseSource,arch:Arch,centered=false,mode:HeightMode="panorama"){
  const roofReadings=s.parts.map(part=>readRoof(part,arch.roofSurvey));
  const displayHeights=roofReadings.map(roof=>displayHeightM(roof,mode));
  const absolute=s.parts.map(p=>p.rings.map(r=>r.map(v=>position(s,v))));
  const shared=arch.overlappingExteriorParts?sharedFacadeCovers(s.parts.map((part,i)=>({id:part.id,rings:absolute[i]!,height:displayHeights[i]!}))):undefined;
  const all=absolute.flat(2);const xs=all.map(p=>p[0]),zs=all.map(p=>p[1]);
  const ox=centered?(Math.min(...xs)+Math.max(...xs))/2:0,oz=centered?(Math.min(...zs)+Math.max(...zs))/2:0;
  let windows=0,loggias=0,doors=0,verifiedPublicArches=0;
  // Checked against five independent outdoor 360 stations. The red silhouette
  // is used only to measure each continuous material band in metres; no source
  // pixels are used by the runtime. One isolated low-confidence red patch was discarded.
  const westBalconyExtents=[[-103.8,-99.3],[-95.4,-91.8],[-82.5,-78.15],[-72.45,-66.15],[-50.85,-46.2],
    [-38.85,-34.35],[-25.95,-22.05],[-18.0,-13.05]] as const;
  for(const [pi,part] of s.parts.entries()){
    const raw=absolute[pi]!,rings=raw.map(r=>r.map(([x,z])=>[x-ox,z-oz] as XZ)),verts=rings.flat();
    const root=arch.key+"."+part.id,H=displayHeights[pi]!,archiveH=part.height;
    const photoFour=arch.key==="karlmarx4"&&H!==archiveH;
    const floors=photoFour?fourCourseBottomM.length:arch.levels(part), step=(archiveH-.5)/arch.levels(part);
    // For the larger towers, archive establishes plausible storey count, not
    // their visual extent. Only the upper bays absorb the audited roof delta.
    // Street-level entrances, three-metre storefronts, architectural base
    // courses, and the bottom two window levels stay as drawn.
    const liftUpperFloor=(fl:number)=>(H-archiveH)*Math.max(0,fl-1)/Math.max(1,floors-1);
    const lowerFloor=(fl:number)=>photoFour?fourCourseBottomM[fl]!:.48+fl*step+liftUpperFloor(fl);
    const community=arch.style==="mixed6";
    const painted:Ink=community?(archiveH>=29?"umber":"warmBrick"):arch.style==="ochre"?(archiveH>=29.9?"deepBrick":"honey"):"pale";
    // Adjacent wings have recorded heights. Do not populate interior shared
    // walls with windows; test each window centre at its own storey height.
    const hidden=(p:XZ,y:number)=>s.parts.some((_,i)=>i!==pi&&displayHeights[i]!>y+.05&&
      inside([p[0]+ox,p[1]+oz],absolute[i]![0]!)&&!absolute[i]!.slice(1).some(r=>inside([p[0]+ox,p[1]+oz],r)));
    for(let i=0;i<part.roof.length;i+=3){
      const ps=part.roof.slice(i,i+3).map(j=>{const [x,z]=verts[j]!;return [x,H,z] as XYZ});
      draw.tri(root+".roof","flatRoof","roof",ps[0]!,ps[1]!,ps[2]!,[0,1,0]);
      const base=ps.map(([x,,z])=>[x,0,z] as XYZ);
      draw.tri(root+".foundation","foundation","stone",base[0]!,base[1]!,base[2]!,[0,-1,0]);
    }
    const arcadeSides:{south:XYZ;north:XYZ;exteriorX:number}[]=[];
    for(const [ri,ring] of rings.entries()){
      const winding=Math.sign(area(ring))*(ri===0?1:-1);
      for(const [i,a] of ring.entries()){
        const next=ring[(i+1)%ring.length]!,len=mag(a,next);if(len<.002)continue;
        const t:XZ=[(next[0]-a[0])/len,(next[1]-a[1])/len],n:XZ=[t[1]*winding,-t[0]*winding], normal:XYZ=[n[0],0,n[1]];
        const at=(u:number,y:number,d=0):XYZ=>[a[0]+t[0]*u+n[0]*d,y,a[1]+t[1]*u+n[1]*d];
        const face=root+".facade."+ri+"."+i;
        const reviewedNorth=mode==="panorama"&&arch.key==="karlmarx4"&&isFourNorthWall(part.id,ri,i);
        const southRetail=mode==="panorama"&&arch.key==="karlmarx6a"&&isSixASouthShop(part.id,ri,i);
        const covers=shared?.get(facadeKey(part.id,ri,i))??[];
        const faceHidden=(p:XZ,y:number)=>hidden(p,y)||facadePointCovered(covers,(p[0]-a[0])*t[0]+(p[1]-a[1])*t[1],y);
        const midWorldX=(a[0]+next[0])/2+ox;
        const observedWest=arch.style==="silicate"&&n[0]<-.87&&midWorldX<17&&midWorldX>2&&len>2.0;
        // The archive public road 6504970 traverses №4; the first segment fixes its
        // real axis. At the two wall crossings there is a photographed open arch.
        // Cut the actual below-arch wall and draw reveals; a dark decal will not do.
        const du=t[1]+.06752*t[0], axisZ=-28.29-.06752*(a[0]+ox+1.61);
        const midArc=(axisZ-(a[1]+oz))/du, half=1.512/Math.max(.001,Math.abs(du));
        const arc=arch.style==="silicate"&&ri===0&&Math.abs(t[1])>.72&&midWorldX>10&&midWorldX<27&&midArc>half&&midArc+half<len?
          {lo:midArc-half,hi:midArc+half,top:5.54}:undefined;
        if(arc){const l=at(arc.lo,0),r=at(arc.hi,0);
          arcadeSides.push({south:l[2]<r[2]?l:r,north:l[2]<r[2]?r:l,exteriorX:midWorldX});}
        const rect=(id:string,kind:string,ink:Ink,u:number,y:number,w:number,h:number,d:number)=>{
          const left=u-w/2,right=u+w/2,bottom=y-h/2,top=y+h/2;
          const part=(x1:number,x2:number,y1:number,y2:number)=>{
            if(x2-x1<=.001||y2-y1<=.001)return;
            const drawRect=(lo:number,hi:number,bottom:number,top:number)=>
              draw.quad(id,kind,ink,at(lo,bottom,d),at(hi,bottom,d),at(hi,top,d),at(lo,top,d),normal);
            if(!covers.length||id.startsWith(root+".entrance.")){drawRect(x1,x2,y1,y2);return;}
            for(const span of visibleWallRects([x1,x2,y1,y2],covers))drawRect(...span);
          };
          if(!arc||top<=0||bottom>=arc.top||right<=arc.lo||left>=arc.hi){part(left,right,bottom,top);return;}
          part(left,Math.min(right,arc.lo),bottom,top);part(Math.max(left,arc.hi),right,bottom,top);
          part(Math.max(left,arc.lo),Math.min(right,arc.hi),Math.max(bottom,arc.top),top);
        };
        const box=(id:string,kind:string,ink:Ink,u:number,y:number,d:number,w:number,h:number,gauge:number)=>{
          if(!covers.length||id.startsWith(root+".entrance.")){draw.box(id,kind,ink,at(u,y,d),t,n,w,h,gauge);return;}
          // Clip visible projected trim as well as the material field. An overlap
          // should not leave a second set of glazing/caps on the winning facade.
          for(const [lo,hi,bottom,top] of visibleWallRects([u-w/2,u+w/2,y-h/2,y+h/2],covers)){
            draw.box(id,kind,ink,at((lo+hi)/2,(bottom+top)/2,d),t,n,hi-lo,top-bottom,gauge);
          }
        };
        const plinth=reviewedNorth?fourNorthPlinthM:photoFour?3.39:arch.style==="silicate"?.86:Math.min(1.0,H*.2);
        // A continuous surface at actual height. Its base and field are physically different
        // stocks; we never sample panoramic shadows or people for either material.
        rect(face+".plinth","plinth",(photoFour||southRetail)?"baseGray":"stone",len/2,plinth/2,len,plinth,0);
        if(photoFour)rect(face+".baseSill","cornice",reviewedNorth?"sill":"zinc",len/2,plinth+.024,len,.075,.018);
        const middle:Ink=southRetail?"warmBrick":H<=3.2&&arch.style==="ochre"?"rust":painted;
        rect(face+".wall","brickWall",middle,len/2,(H+plinth)/2,len,H-plinth,0);
        if(arch.style==="ochre"&&H>3.2){
          const height=Math.min(part.id==="1580524314"?9.6:4.65,H);
          rect(face+".basecourse","basecourse","deepBrick",len/2,(height+plinth)/2,len,height-plinth,.013);
          if(H>18)for(const y of [height+.14,height+2.55])rect(face+".band"+Math.round(y*10),"brickCourse","warmBand",len/2,y,len,.21,.019);
        }
        // Matched public E267/D272 views: the tall residential faces of №6 are
        // yellow clay brick above a broad cocoa lower field. Narrow light courses
        // return around corners. The low shared wing stays pale; no interior is modelled.
        if(community){
          if(H>6.2){
            const top=Math.min(H-.25,10.05);
            rect(face+".brownBase","brickCourse","deepBrick",len/2,(top+plinth)/2,len,top-plinth,.013);
            for(const y of [5.1,7.88,10.0,12.78])if(y<H-.3)
              rect(face+".stripe"+Math.round(y*100),"brickCourse",y<10?"goldBrick":"warmBand",len/2,y,len,.32,.022);
            // The dark vertical return borders the tall central gap near the inner
            // corners. Slice against the original wall chain; no widening or moving.
            if(H>=24){
              const tracks=[0,len,...[-144.5,-109.4].map(z=>(z-oz-a[1])/t[1]).filter(x=>x>0&&x<len)].sort((l,r)=>l-r);
              for(let j=1;j<tracks.length;j++){const lo=tracks[j-1]!,hi=tracks[j]!,u=(lo+hi)/2,z=at(u,0)[2]+oz;
                if(z>-144.5&&z< -109.4 && (n[0]>.24||Math.abs(n[1])>.72))
                  rect(face+".towerReturn"+j,"recessBrick","darkBrick",u,H/2,hi-lo,H,.026);}
            }
          }else{
            for(let band=0;band<3;band++){const hh=[.26,.105,.14][band]!,y=H-[.31,.69,1.08][band]!;
              if(y>1.0)rect(face+".lowBands."+band,"brickCourse",band===0?"warmBand":"goldBrick",len/2,y,len,hh,.027);}
            if(H>=5.6)rect(face+".bandBelowWindows","brickCourse","warmBand",len/2,2.50,len,.21,.03);
          }
        }
        // September archive images A and C document retail conversions on the western wall of
        // №4. They meet the actual angled wall rather than allocating a freestanding shop or
        // crossing the south return. The survey stores housing entrance anchors separately.
        const shopfront=arch.style==="silicate" && n[0]<-.87 && len>3.0 && Math.max(a[1],next[1])+oz>-101 && Math.min(a[1],next[1])+oz<-25;
        if(shopfront){
          // Split the facade exactly at colour transitions registered on the public street
          // photos; leave a known pale strip either side of the shorter mint retail unit.
          const cuts=[0,len,...[-83,-64].map(z=>(z-oz-a[1])/t[1]).filter(x=>x>0&&x<len)].sort((a,b)=>a-b);
          for(let j=1;j<cuts.length;j++){const lo=cuts[j-1]!,hi=cuts[j]!,u=(lo+hi)/2,z=at(u,0)[2]+oz;
            rect(face+".storePaint."+j,"paintedShopfront",z>=-83&&z<=-64?"mint":"chalk",u,1.53,hi-lo,2.77,.018);}
        }
        if((draw.lod!=="far"||photoFour) && !hidden([at(len/2,H,.09)[0],at(len/2,H,.09)[2]],H-.02))
          box(face+".cap","parapet",photoFour?"roof":"sill",len/2,H-.075,.025,len,.15,photoFour?.18:.11);
        // One independent composition per observed tower, not a row of equally-sized bays
        // repeated all the way across both facades. On E267 the southern yellow field
        // contains one narrow light and one short gallery; the north tower has two
        // differently wide sets. Coordinates below are FRACTIONS OF THE ORIGINAL
        // front range, so no wall or roof is displaced to fit the panorama.
        const towerEast=community && (part.id==="105897675"||part.id==="1580517614") && n[0]>.62&&Math.abs(t[1])>.6;
        const lowPublicEast=community && part.id==="1580518574" && H>=5.6 && len>10 && n[0]>.75;
        const archiveGlass=["smokeGlass","skyGlass","glass2","skyGlass","curtain","glass","smokeGlass"] as const;
        const street6a=arch.style==="ochre"&&n[0]>.67&&midWorldX>-51&&Math.abs(t[1])>.65;
        const observed6aGlass=street6a&&H>12;
        if(street6a&&!southRetail)windows+=sixAEastFront({face,originZ:a[1]+oz,tangentZ:t[1],height:H,plinth,step,floors,length:len,lod:draw.lod,rect,box,point:at,hidden:faceHidden,liftUpperFloor});
        if(southRetail)windows+=sixASouthShop({face,edge:i,height:H,plinth,length:len,originZ:a[1]+oz,tangentZ:t[1],
          reverse:t[0]*-n[1]+t[1]*n[0]<0,lod:draw.lod,rect,box});
        if(towerEast){
          const south=part.id==="105897675",z0=south?-162.60:-116.90,span=south?25.00:26.70;
          // centre / width of group / number of white-framed lights; on the
          // dark return there is just one modest paired window, not a wide strip.
          const clusters=south?[[.296,.035,1],[.548,.236,5],[.850,.066,2]]:[[.208,.067,2],[.549,.292,6],[.817,.175,4]];
          const zAt0=a[1]+oz,fromZ=(z:number)=>(z-zAt0)/t[1];
          const clip=(za:number,zb:number)=>{const a0=fromZ(za),a1=fromZ(zb);
            return [Math.max(0,Math.min(a0,a1)),Math.min(len,Math.max(a0,a1))] as const;};
          for(const [gi,g] of clusters.entries()){const [fc,fw,panes]=g as [number,number,number];
            const za=z0+span*(fc-fw/2),zb=za+span*fw,[lo,hi]=clip(za,zb);if(hi-lo<.08)continue;
            for(let fl=0;fl<floors;fl++){
              const cy=.55+(fl+.52)*step+liftUpperFloor(fl),h=1.36,u=(lo+hi)/2,pt=at(u,cy,.16);
              if(hidden([pt[0],pt[2]],cy))continue;
              const id=face+".observedGroup."+gi+"."+fl,w=hi-lo;
              rect(id+".frame","windowFrame","frame",u,cy,w,h,.050);
              for(let k=0;k<panes;k++){const a1=za+.065+(zb-za-.13)*k/panes,b1=za-.020+(zb-za-.13)*(k+1)/panes;
                const [l,hz]=clip(a1,b1);if(hz-l<.035)continue;
                rect(id+".pane."+k,"windowPane",archiveGlass[(k+3*gi+5*fl+pi)%archiveGlass.length]!,
                  (l+hz)/2,cy,hz-l,h-.12,.060);}
              if(draw.lod==="near"){
                rect(id+".head","windowReveal","sill",u,cy+h/2+.033,w,.061,.061);
                box(id+".sill","windowSill","sill",u,cy-h/2-.025,.082,w+.032,.076,.16);
              }
              windows++;
            }
          }
        }
        if(lowPublicEast){
          const groups=[[.18,.15,2],[.49,.22,3],[.80,.15,2]] as const;
          for(const [idx,[u0,f,panes]] of groups.entries()){const u=len*u0,w=len*f;
            for(const upper of [false,true]){const cy=upper?4.11:1.55,h=upper?1.38:1.55,id=face+".pavilion."+idx+"."+Number(upper);
              rect(id+".surround","windowFrame","frame",u,cy,w,h,.05);
              for(let k=0;k<panes;k++)rect(id+".light."+k,"windowPane",archiveGlass[(k+idx+Number(upper))%archiveGlass.length]!,
                u-w/2+(k+.5)*w/panes,cy,w/panes-.085,h-.13,.06);
              if(upper)rect(id+".sill","windowSill","sill",u,cy-h/2-.023,w+.08,.067,.067);
              windows++;}}
        }
        if(photoFour&&observedWest){
          // Clip the flush glazing to the true wall edges. In particular the
          // N-facing view above the road shows three distinct bands with solid
          // masonry between them, not a featureless blank above the arch.
          const clip=(za:number,zb:number)=>{
            const x=(za-a[1]-oz)/t[1],y=(zb-a[1]-oz)/t[1];
            return [Math.max(0,Math.min(x,y)),Math.min(len,Math.max(x,y))] as const;};
          for(const [gi,[za,zb,first,count]] of fourPlainGlazing.entries()){
            const [lo,hi]=clip(za,zb),w=hi-lo;if(w<.10)continue;
            for(let fl=first;fl<floors;fl++){
              const y=lowerFloor(fl)+1.49,u=(lo+hi)/2,h=1.40,id=face+".streetInfill."+gi+"."+fl;
              const pt=at(u,y,.13);if(hidden([pt[0],pt[2]],y))continue;
              rect(id+".frame","windowFrame","frame",u,y,w,h,.042);
              const lights=draw.lod==="far"?Math.max(2,Math.ceil(count/2)):count;
              for(let k=0;k<lights;k++){
                const [l,r]=clip(za+.06+(zb-za-.1)*k/lights,za-.025+(zb-za-.1)*(k+1)/lights);
                if(r-l>.035)rect(id+".light."+k,"windowPane",archiveGlass[(gi+fl+2*k)%archiveGlass.length]!,
                  (l+r)/2,y,r-l,h-.107,.053);}
              if(draw.lod==="near")box(id+".sill","windowSill","sill",u,y-h/2-.028,.077,w,.065,.16);
              windows++;
            }
          }
        }
        if(observedWest){
          // Measured positions and widths replace the procedural guesses. Use the
          // nearest true wall chain and orient the side glass perpendicular to it.
          for(const [index,[z1,z2]] of westBalconyExtents.entries()){
           const u=((z1+z2)/2-a[1]-oz)/t[1];if(u<=0||u>=len)continue;
           const w=Math.min((z2-z1)/Math.abs(t[1]),2*Math.min(u,len-u)-.09);if(w<1.38)continue;
           const d=1.03,paneH=1.46,lights=draw.lod==="far"?2:Math.max(3,Math.round(w/.78));
           for(let fl=photoFour?2:1;fl<floors;fl++){const y=lowerFloor(fl),id=face+".measuredLoggia."+index+"."+fl,base=y+.87;
             box(id+".masonry","balconyParapet","balconyBrick",u,y+.43,d/2,w,.91,d);
             box(id+".slab","balconySlab","sill",u,y+(photoFour?2.44:step-.1),d/2,w+.08,.14,d+.08);
             box(id+".cage","enclosedBalconyFrame","frame",u,base+paneH/2,d/2,w,paneH,d);
             for(let k=0;k<lights;k++)rect(id+".glass."+k,"balconyPane",archiveGlass[(k+index*3+fl*2)%archiveGlass.length]!,
               u-w/2+(k+.5)*w/lights,base+paneH/2,w/lights-.060,paneH-.12,d+.007);
             for(const side of [-1,1]){const xx=u+side*(w/2+.011);
               draw.quad(id+".endglass."+String(side+1),"glazingReturn",archiveGlass[(fl+index+2)%archiveGlass.length]!,
                at(xx,base+.075,.055),at(xx,base+.075,d-.065),at(xx,base+paneH-.07,d-.065),
                at(xx,base+paneH-.07,.055),[side*t[0],0,side*t[1]]);}
             if(draw.lod==="near")rect(id+".transom","balconyFrame","frame",u,base+paneH*.73,w,.034,d+.010);
             loggias++;
           }
          }
        }
        const northLight=reviewedNorth?fourNorthGlazing({id:face,edge:i,length:len,lod:draw.lod,floors,floorDatum:lowerFloor,rect,box}):undefined;
        if(northLight)windows+=northLight.rows;
        const actual=mode==="panorama"?arch.publicElevation?.({partId:part.id,ring:ri,edge:i,face,
          originX:a[0]+ox,tangentX:t[0],length:len,height:H,lod:draw.lod,rect,box}):undefined;
        if(actual)windows+=actual.windows;
        if(len<2.1)continue;
        const nearestDoors=s.doors.filter(d=>d.part===part.id&&ri===0&&d.edge===i).map(d=>{
          const p=position(s,d.point),u=(p[0]-ox-a[0])*t[0]+(p[1]-oz-a[1])*t[1];
          const dn=(p[0]-ox-a[0])*n[0]+(p[1]-oz-a[1])*n[1];
          return {d,u,dn};});
        // The southern gable of №4 is unfenestrated above the shop band in B0.
        // The west-facing 13 m frontage next to it is NOT a gable: it has loggias.
        const isBlankEnd=arch.style==="silicate"&&n[1]<-.88 && (a[1]+next[1])/2+oz < -102 && len>=6.15;
        const pitch=arch.style==="silicate"?3.46:community?(H>6.2?3.19:3.25):3.26;
        const bays=isBlankEnd?1:Math.max(1,Math.floor((len-.4)/pitch+.38));
        const spacing=len/bays;
        for(let bay=0;bay<bays;bay++){
          const u=(bay+.5)*spacing;
          // The street front of №4 has repeated enclosed *projecting* balconies,
          // not paint polygons. Stay off short stair returns. The opposite house
          // instead uses longer, continuous enclosed glazing on the ochre slabs.
          const projects=arch.style==="silicate"&&!observedWest&&!reviewedNorth&&len>=9&&!isBlankEnd&&((bay===1||bay===bays-2)&&bays>=5 || bays===4&&bay===2 || bays===3&&bay===1)&&
            (n[0]<-.7||n[1]<-.65||n[1]>.6);
          const easting=n[0]>.65,physicalZ=at(u,0)[2]+oz;
          // Sun rooms on the public east faces of №6 are long horizontal sets, with
          // individual light frames. The outer yellow bay normally has narrow windows.
          const ribbon=arch.style==="ochre"&&painted==="honey"&&len>10&&(Math.abs(n[0])>.72||Math.abs(n[1])>.72)
          || community && easting && (H>6.2?(physicalZ > -156.7 && physicalZ < -100.2):H>=5.5);
          for(let fl=0;fl<floors;fl++){
            if(towerEast||lowPublicEast||observed6aGlass||southRetail||actual?.replacesLevel(fl))continue;
            const lower=lowerFloor(fl),wid=Math.min(spacing*.79,ribbon?3.35:1.55),cy=lower+(photoFour&&fl>0?1.49:step*.52);
            if(arc&&u>arc.lo-1&&u<arc.hi+1&&cy<arc.top+.11)continue;
            if(northLight&&fl<northLight.rows&&u+wid*.53>northLight.left&&u-wid*.53<northLight.right)continue;
            if(observedWest&&fl>=(photoFour?2:1)&&westBalconyExtents.some(([a,b])=>physicalZ>=a-.53&&physicalZ<=b+.53))continue;
            if(photoFour&&observedWest&&fourPlainGlazing.some(([z1,z2,first])=>fl>=first&&physicalZ>=z1-.27&&physicalZ<=z2+.27))continue;
            const sp=at(u,cy,.16);if(faceHidden([sp[0],sp[2]],cy))continue;
            if(fl===0&&nearestDoors.some(e=>Math.abs(u-e.u)<1.9))continue;
            if(isBlankEnd && fl>0)continue;
            const id=face+".bay."+bay+"."+fl, dark:Ink=archiveGlass[(i*17+bay*5+fl*3)%archiveGlass.length]!;
            if(fl===0&&shopfront){
              const z=at(u,0)[2]+oz,shopWidth=Math.min(spacing*.79,2.7),g=1.48;
              const shop=id+".retail";
              const open=(z>-63&&z<-50||z>-83&&z<-65)&&bay%3===1;
              const height=open?2.16:g,base=open?.22:.78,cy=base+height/2;
              rect(shop+".surround","shopFrame","frame",u,cy,shopWidth,height,.037);
              const lights=draw.lod==="far"?1:3;
              for(let c=0;c<lights;c++)rect(shop+".glazing."+c,"shopWindow",dark,u-shopWidth/2+(c+.5)*shopWidth/lights,cy,shopWidth/lights-.09,height-.12,.048);
              if(draw.lod==="near"){
                if(open)box(shop+".awning","shopAwning",z<-64?"darkBlue":"frame",u,2.7,.45,shopWidth+.24,.115,.96);
                if(open)rect(shop+".pull","doorHandle","zinc",u+.21,1.11,.037,.31,.053);
                if((z>-63&&z<-54||z>-77&&z<-67)&&bay%3===0){
                  const w=Math.min(3.35,spacing*.95);
                  box(shop+".fascia","shopSign",z>-64?"violet":"faceGreen",u,2.76,.083,w,.42,.13);
                  // Native physical lettering, no printed photograph or baked sign glow.
                  const glyphs=[[14,17,31,17,17],[31,17,17,17,17],[31,4,4,4,4],
                    [31,16,30,16,31],[17,18,28,18,17],[14,17,31,17,17]];
                  const cell=Math.min(.058,w/38);
                  for(let ci=0;ci<glyphs.length;ci++)for(let row=0;row<5;row++){
                    const bits=glyphs[ci]![row]!;let run=-1;
                    for(let col=0;col<=5;col++){const lit=col<5&&(bits&(1<<(4-col)))!==0;
                      if(lit&&run<0)run=col;
                      if(!lit&&run>=0){const count=col-run;
                        rect(shop+".letter."+ci,"signLetter","white",u+((ci*6+run+count/2)-17.5)*cell*(t[0]*-n[1]+t[1]*n[0]),2.76+(2-row)*cell,
                          count*cell,cell*.96,.152);run=-1;}}}
                }
              }
              windows++;continue;
            }
            if(projects&&fl>=(photoFour?2:1)){
              const w=Math.min(spacing*.88,3.55),d=.84,h=Math.min(1.47,step*.54),l=lower+.85;
              const k=arch.style==="silicate"?"rust":middle;loggias++;
              // Separate masonry front and end returns expose genuine depth at glancing angles.
              box(id+".sillblock","balconyParapet",k,u,lower+.44,d/2,w,.96,d);
              box(id+".ceiling","balconySlab","sill",u,lower+step-.1,d/2,w+.08,.16,d+.08);
              box(id+".loggia","enclosedBalconyFrame","frame",u,l+h/2,d/2,w,h,d);
              for(const side of [-1,1]){
                const gap=.055, x=u+side*(w/2+.006);
                const pts=[at(x,l+gap,gap),at(x,l+gap,d-gap),at(x,l+h-gap,d-gap),at(x,l+h-gap,gap)];
                draw.quad(id+".return."+String(side+1),"glazingReturn",dark,pts[0]!,pts[1]!,pts[2]!,pts[3]!,[side*t[0],0,side*t[1]]);
              }
              const panes=draw.lod==="far"?1:Math.max(3,Math.round(w/.78));
              for(let c=0;c<panes;c++)rect(id+".light."+c,"balconyPane",dark,u-w/2+(c+.5)*w/panes,l+h/2,w/panes-.065,h-.11,d+.009);
            }else{
              const w=ribbon?Math.min(spacing*.94,wid+.45):wid,h=Math.min(1.57,step*.55);
              if(draw.lod==="far"){rect(id+".pane","windowPane",dark,u,cy,w,h,.03);windows++;continue;}
              rect(id+".frame","windowFrame","frame",u,cy,w,h,.028);
              const lights=ribbon?3:2;
              for(let c=0;c<lights;c++)rect(id+".light."+c,"windowPane",dark,u-w/2+(c+.5)*w/lights,cy,w/lights-.088,h-.12,.039);
              if(draw.lod==="near"){
                box(id+".sill","windowSill","sill",u,cy-h/2-.022,.08,w+.13,.075,.19);
                if(ribbon)rect(id+".transom","windowFrame","frame",u,cy+h*.21,w,.045,.045);
              }
              windows++;
            }
          }
        }
        if(draw.lod==="near"&&len>13&&arch.style==="silicate"){
          // Galvanised downpipes and small attic openings in the photographed upper band.
          const u=len-.33,pt=at(u,H-.25,.092);
          if(!hidden([pt[0],pt[2]],H-.3)){
            draw.rod(face+".downpipe","rainLeader","zinc",at(u,.56,.11),pt,.045,.045,7);
            for(let av=0;av<Math.floor(len/8);av++)rect(face+".vent."+av,"atticVent","door",(av+.5)*len/Math.floor(len/8),H-.40,.30,.15,.020);
          }
        }
        for(const {d,u,dn} of nearestDoors){
          // Keep the address marker position untouched. A narrow reveal bridges
          // the small vector-survey-to-facade offset without moving that anchor.
          const id=root+".entrance."+d.source[2];doors++;const out=Math.max(.035,dn+.025);
          const north=getNorthPorch(s.group,String(d.source[2]));
          const lift=north?north.threshold-.055:0;
          box(id+".reveal","entranceRecess","stone",u,1.25+lift,out*.5,1.72,2.50,.095+out);
          rect(id+".leaf","entranceDoor","door",u,1.16+lift,1.10,2.21,out+.061);
          if(north)observedNorthPorch(draw,id+".measured",north,(x,y,o)=>at(u+x,y,o),t,n);
          else if(draw.lod!=="far"){
            box(id+".canopy","entranceCanopy","sill",u,2.58,.59,2.22,.13,1.28);
            box(id+".landing","entranceLanding","stone",u,.105,.51,1.96,.21,1.09);
          }
          if(draw.lod==="near"){
            rect(id+".transom","doorLight","glass2",u,2.25+lift,1.08,.22,out+.065);
            box(id+".handle","doorHandle","zinc",u+.38,1.08+lift,out+.083,.037,.24,.048);
          }
        }
      }
    }
    if(arcadeSides.length){if(arcadeSides.length!==2)throw new Error("Unmatched surveyed opening through №4");
      arcadeSides.sort((a,b)=>a.exteriorX-b.exteriorX);const A=arcadeSides[0]!,B=arcadeSides[1]!,at=(p:XYZ,y:number):XYZ=>[p[0],y,p[2]],H=5.54;
      const n=A.north,s=A.south,N=B.north,S=B.south;
      draw.quad(root+".publicArc.underside","archSoffit","stone",at(n,H),at(s,H),at(S,H),at(N,H),[0,-1,0]);
      draw.quad(root+".publicArc.north","archReveal","stone",n,N,at(N,H),at(n,H),[0,0,-1]);
      draw.quad(root+".publicArc.south","archReveal","stone",s,S,at(S,H),at(s,H),[0,0,1]);
      draw.quad(root+".publicArc.floor","archRoad","pavement",at(n,.022),at(N,.022),at(S,.022),at(s,.022),[0,1,0]);
      verifiedPublicArches++;
    }
  }
  return {windows,loggias,doors,verifiedPublicArches,sourceParts:s.parts.length,
    sourceOutlineVertices:s.parts.reduce((n,p)=>n+p.rings.reduce((m,r)=>m+r.length,0),0),
    heightMode:mode,
    photoRoofParts:roofReadings.filter(r=>r.evidence==="multi-panorama-silhouette").length,
    sourceRoofMaxM:Math.max(...roofReadings.map(r=>r.sourceHeightM)),
    renderedRoofMaxM:Math.max(...displayHeights),
  };
}
export function residenceCard(source:HouseSource,design:Arch,description:string){
  const build=(lod:LOD,mode:HeightMode)=>{
    const d=new Survey(lod),f=drawHouse(d,source,design,true,mode);
    return d.model({...f,address:source.number,sourceGroup:source.group,facadeEvidence:"street and yard; individual unobserved bays reconstructed"});};
  const card=observedCard(source.id,"ул. Карла Маркса, "+source.number,"Пермь / Кондратово / Дома",description,
    (lod:LOD)=>build(lod,"panorama"));
  return {...card,fields:[...card.fields,{
    key:"heightMode",label:"Высоты домов",group:"Обмер",kind:"select" as const,
    help:"Уточнённые по нескольким панорамам либо исходные отметки карты. Контур и положение не меняются.",
    options:[{value:"panorama",label:"По панорамам"},{value:"archive",label:"Исходные отметки"}],
  }],presets:[
    {name:"По панорамам",description,values:{lod:"near",heightMode:"panorama"}},
    {name:"Исходная карта",description:"Исходные высоты для проверки и сравнения.",values:{lod:"near",heightMode:"archive"}},
  ],previousSettings:[{fields:card.fields,additions:{heightMode:"archive" as const}}],
    build:(v:GalleryValues)=>build(v.lod==="far"?"far":v.lod==="mid"?"mid":"near",selectedHeightMode(v.heightMode))};
}
