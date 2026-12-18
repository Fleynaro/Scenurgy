import {observedCard,Survey,type Ink,type LOD,type XZ,type XYZ} from "../../../construction/observed-model";
import type {ArchiveBuilding,Shape} from "../area/types";
import type {StudyHeightMode} from "./surveyed-house";

export type VerifiedSource=ArchiveBuilding&{
 readonly ownerTile:string;readonly label:string;
 readonly pitched?:{readonly part:string;readonly eaveM?:number;readonly triangles:readonly (readonly XYZ[])[];readonly borders:readonly (readonly XYZ[])[];
   readonly risers?:readonly {readonly points:readonly [XYZ,XYZ,XYZ,XYZ];readonly outward:XYZ}[]}
};
export interface FrontWall {
 readonly key:string;readonly length:number;readonly top:number;readonly lod:LOD;
 readonly part:string;readonly edge:number;readonly outward:XZ;readonly reverse:boolean;
 wall(tag:string,kind:string,ink:Ink,a:number,b:number,y:number,t:number,d?:number):void;
 solid(tag:string,kind:string,ink:Ink,u:number,y:number,w:number,h:number,depth:number):void;
 pediment(tag:string,ink:Ink,cap:Ink,u:number,width:number,start:number,rise:number,depth:number,offset?:number):void;
 /** Closed convex architectural plaque; edge-local [u,height] metres. */
 plaque(tag:string,role:string,ink:Ink,outline:readonly XZ[],offsetM:number,thicknessM:number):void;
 strut(tag:string,ink:Ink,x0:number,y0:number,x1:number,y1:number,r:number,depth?:number):void;
}
export interface FacadeDesign {
 readonly heading:string;readonly category:"Дома"|"Магазины";
 readonly description:string;readonly witnesses:readonly string[];
 readonly mainInk:Ink;readonly base:Ink;readonly roof:Ink;readonly gableInk?:Ink;
 /** Keep established owner prefixes when a draft builder gains a surveyed frontage. */
 readonly partNamespace?:string;
 /** Opt in to the full-district facade density budget without changing individual chunks or asset cards. */
 readonly useFacadeBudget?:boolean;
 readonly openSide?:(part:string,edge:number)=>boolean;
 readonly noRoof?:(part:string)=>boolean;
 readonly renderHeight?:(part:string,source:number,mode:StudyHeightMode)=>number;
 readonly draw:(w:FrontWall,mode:StudyHeightMode)=>void;
}
function area(p:readonly XZ[]){return p.reduce((sum,v,i)=>{const q=p[(i+1)%p.length]!;return sum+(v[0]*q[1]-q[0]*v[1])/2;},0);}
/** Deterministic stock for a real frontage, not a gallery card with free layout parameters.
 * Draw the archive boundary verbatim. Facade rules and roof treatment belong to the individual address. */
export function observedFrontage(source:VerifiedSource,design:FacadeDesign){
 const ownerKey=(design.partNamespace??"kondratovo")+"."+source.id+".";
 function place(scene:Survey,mode:StudyHeightMode="panorama",center=false){
  const original=source.parts.flatMap(p=>p.polys.flatMap(q=>q.rings.flat()));
  const tx=original.map(p=>p[0]/100),tz=original.map(p=>p[1]/100);
  const offset:XZ=center?[(Math.max(...tx)+Math.min(...tx))/2,(Math.max(...tz)+Math.min(...tz))/2]:[0,0];
  const orient=(x:number,z:number,y:number):XYZ=>[x-offset[0],y,z-offset[1]];
  const geo=(q:Shape)=>q.rings.map(r=>r.map(([x,z])=>[x/100,z/100] as XZ));
  let top=0,edges=0,archiveMissingHeight=0;
  for(const p of source.parts){
   const roof=mode==="panorama"&&source.pitched?.part===p.id?source.pitched:undefined;
   if(p.h===null)archiveMissingHeight++;
   if(p.h===null&&!roof){
    // Match the archive's established footprint-only fallback. The source
    // has no evidence for a height, so do not accidentally render the
    // photograph refinement when the caller asks to compare archive mode.
    for(const [pi,q] of p.polys.entries()){
     const v=[...geo(q).flat(),...(q.extra??[]).map(([x,z])=>[x/100,z/100] as XZ)];
     for(let j=0;j<q.roof.length;j+=3)scene.tri(ownerKey+p.id+".outline"+pi+".footprint","sourceFootprint","stone",
      orient(...v[q.roof[j]!]!,.013),orient(...v[q.roof[j+1]!]!,.013),orient(...v[q.roof[j+2]!]!,.013),[0,1,0]);
    }
    continue;
   }
   const roofTop=Math.max(0,...(roof?.triangles??[]).flatMap(t=>t.map(v=>v[1])));
   const sourceOrRefined=p.h??roofTop;
   const tall=design.renderHeight?.(p.id,sourceOrRefined,mode)??sourceOrRefined;
   const slab=roof?(roof.eaveM??3.35):tall;
   const openPlan=mode==="panorama";
   top=Math.max(top,tall,roofTop);
   for(const [pi,q] of p.polys.entries()){
    const id=ownerKey+p.id+".outline"+pi, rings=geo(q);
    const v=[...rings.flat(),...(q.extra??[]).map(([x,z])=>[x/100,z/100] as XZ)];
    for(let j=0;j<q.roof.length;j+=3){
     const a=v[q.roof[j]!]!,b=v[q.roof[j+1]!]!,c=v[q.roof[j+2]!]!;
     scene.tri(id+".closedBase","foundation","stone",orient(...a,.008),orient(...b,.008),orient(...c,.008),[0,-1,0]);
     if(!roof&&(!openPlan||!design.noRoof?.(p.id)))scene.tri(id+".roof","roofSurface",design.roof,orient(...a,tall),orient(...b,tall),orient(...c,tall),[0,1,0]);
    }
    if(roof&&pi===0)for(const t of roof.triangles){
     const [a,b,c]=t as readonly[XYZ,XYZ,XYZ];scene.tri(id+".foldedRoof","metalRoof",design.roof,orient(a[0],a[2],a[1]),orient(b[0],b[2],b[1]),orient(c[0],c[2],c[1]),[0,1,0]);
    }
    if(roof&&pi===0)for(const [i,r] of (roof.risers??[]).entries()){
     const q=r.points.map(([x,y,z])=>orient(x,z,y)) as unknown as readonly[XYZ,XYZ,XYZ,XYZ];
     scene.quad(id+".roofRiser"+i,"upperWall",design.gableInk??design.mainInk,...q,r.outward);
    }
    for(const [ri,r] of rings.entries()){const sign=Math.sign(area(r))*(ri?-1:1);
     for(const [i,a] of r.entries()){
      const b=r[(i+1)%r.length]!,len=Math.hypot(b[0]-a[0],b[1]-a[1]);if(len<.025)continue;
      const t:XZ=[(b[0]-a[0])/len,(b[1]-a[1])/len],n:XZ=[sign*t[1],-sign*t[0]],normal:XYZ=[n[0],0,n[1]];
      const edge=id+".edge"+ri+"."+i,out=(u:number,y:number,d=0)=>orient(a[0]+t[0]*u+n[0]*d,a[1]+t[1]*u+n[1]*d,y);
      function wall(tag:string,kind:string,ink:Ink,x0:number,x1:number,y0:number,y1:number,d=0){
       const x=Math.max(.001,x0),u=Math.min(len-.001,x1);if(u-x<.004||y1-y0<.004)return;
       scene.quad(edge+"."+tag,kind,ink,out(x,y0,d),out(u,y0,d),out(u,y1,d),out(x,y1,d),normal);
      }
      function solid(tag:string,kind:string,ink:Ink,u:number,y:number,w:number,h:number,d:number){
       const width=Math.min(w,2*u-.002,2*(len-u)-.002);if(width>.006)scene.box(edge+"."+tag,kind,ink,out(u,y,d/2),t,n,width,h,d);
      }
      function pediment(tag:string,ink:Ink,cap:Ink,u:number,width:number,start:number,rise:number,depth:number,offset=0){
       const a=Math.max(.001,u-width/2),q=Math.min(len-.001,u+width/2);if(q-a<.25||rise<=0||depth<=0)return;
       const xl=out(a,start,-offset),xr=out(q,start,-offset),peak=out(u,start+rise,-offset);
       const yl=out(a,start,-offset-depth),yr=out(q,start,-offset-depth),ridge=out(u,start+rise,-offset-depth);
       scene.tri(edge+"."+tag+".front","roofPediment",ink,xl,xr,peak,normal);
       scene.tri(edge+"."+tag+".back","roofPediment",ink,yl,yr,ridge,[-n[0],0,-n[1]]);
       scene.quad(edge+"."+tag+".slopeLeft","roofFlashing",cap,xl,yl,ridge,peak,[0,1,0]);
       scene.quad(edge+"."+tag+".slopeRight","roofFlashing",cap,peak,ridge,yr,xr,[0,1,0]);
       top=Math.max(top,start+rise);
      }
      function plaque(tag:string,role:string,ink:Ink,q:readonly XZ[],offsetM:number,thicknessM:number){
       if(q.length<3||thicknessM<=0||q.some(([x,y])=>x<0||x>len||y<0||!Number.isFinite(y)))return;
       const front=q.map(([x,y])=>out(x,y,offsetM+thicknessM)),back=q.map(([x,y])=>out(x,y,offsetM));
       const name=edge+"."+tag,inv:XYZ=[-normal[0],0,-normal[2]],sign=Math.sign(area(q));
       if(!sign)return;
       for(let j=2;j<q.length;j++){
        scene.tri(name,role,ink,front[0]!,front[j-1]!,front[j]!,normal);
        scene.tri(name,role,ink,back[0]!,back[j-1]!,back[j]!,inv);
       }
       for(const [j,[x,y]] of q.entries()){
        const k=(j+1)%q.length,[a,b]=q[k]!;
        scene.quad(name,role,ink,back[j]!,back[k]!,front[k]!,front[j]!,
         [t[0]*(b-y)*sign,-(a-x)*sign,t[1]*(b-y)*sign]);
       }
       top=Math.max(top,...q.map(v=>v[1]));
      }
      function strut(tag:string,ink:Ink,x0:number,y0:number,x1:number,y1:number,r:number,depth=0){
       if(Math.min(x0,x1)<0||Math.max(x0,x1)>len)return;
       scene.rod(edge+"."+tag,"visibleBrace",ink,out(x0,y0,depth),out(x1,y1,depth),r,r,4);
       top=Math.max(top,y0+r,y1+r);
      }
      // Exact shell walls do not use the decorative clearances above.
      const open=openPlan&&design.openSide?.(p.id,i),plinth=open?.11:.46;
      scene.quad(edge+".base","plinth",design.base,out(0,.008),out(len,.008),out(len,plinth),out(0,plinth),normal);
      if(!open)scene.quad(edge+".wall","masonryWall",design.mainInk,out(0,plinth),out(len,plinth),out(len,slab),out(0,slab),normal);
      if(roof&&pi===0&&ri===0){
       const row=roof.borders[i]??[];for(let j=0;j+1<row.length;j++){
        const p=row[j]!,q=row[j+1]!,l=(p[0]-a[0])*t[0]+(p[2]-a[1])*t[1],h=(q[0]-a[0])*t[0]+(q[2]-a[1])*t[1];
        scene.quad(edge+".gable","atticWall",design.gableInk??"russet",out(l,slab),out(h,slab),out(h,q[1]),out(l,p[1]),normal);
       }
      }
      if(ri===0)design.draw({key:edge,length:len,top:tall,lod:design.useFacadeBudget?(scene.wholeDistrictPreview&&scene.baseFacadeLod==="mid"?"far":scene.baseFacadeLod):scene.lod,part:p.id,edge:i,outward:n,reverse:sign<0,wall,solid,pediment,plaque,strut},mode);
      edges++;
     }
    }
   }
  }
  return {sourceGroup:source.id,archiveOwner:source.ownerTile,archivedParts:source.parts.length,exactWallEdges:edges,archiveRoofMaxM:Math.max(...source.parts.map(p=>p.h??0)),archiveMissingHeight,displayedRoofMaxM:top,verifiedPublicStations:design.witnesses.length,selectedHeight:mode};
 }
 const card=observedCard("perm-kondratovo-"+source.id,design.heading,"Пермь / Кондратово / "+design.category,design.description,
  lod=>{const d=new Survey(lod);return d.model(place(d,"panorama",true));});
 return {id:source.id,place,card};
}
/** Two clear material planes; Near and Mid retain mullions, Far only the dark opening. */
export function windows(w:FrontWall,key:string,left:number,right:number,bottom:number,top:number,panes=1,shade:Ink="glass2",frame:Ink="frame"){
 w.wall(key+".trim","windowTrim",frame,left-.042,right+.042,bottom-.044,top+.044,.051);
 w.wall(key+".glass","windowGlazing",shade,left,right,bottom,top,.064);
 if(w.lod!=="far"){
  for(let n=1;n<panes;n++){const x=left+(right-left)*n/panes;w.wall(key+".mullion"+n,"windowMullion",frame,x-.027,x+.027,bottom,top,.075);}
 }
}
/** Short, hand-authored Cyrillic architectural captions: no image decal, no baked lighting. */
// Five columns, seven rows. Outer zeroes stay blank, and horizontal runs use a single quad.
const glyphs:Readonly<Record<string,readonly number[]>>={
 "Б":[31,16,16,30,17,17,30],"Д":[14,10,10,10,10,31,17],"Ж":[21,21,14,4,14,21,21],
 "З":[14,17,1,6,1,17,14],"Л":[7,9,9,9,9,9,17],"П":[31,17,17,17,17,17,17],
 "У":[17,17,17,15,1,17,14],"Ф":[4,14,21,21,21,14,4],"Х":[17,17,10,4,10,17,17],"Ц":[18,18,18,18,18,31,1],"Ч":[17,17,17,15,1,1,1],
 "Ь":[16,16,16,30,17,17,30],
 "А":[14,17,17,31,17,17,17],"В":[30,17,17,30,17,17,30],"Г":[31,16,16,16,16,16,16],"И":[17,17,19,21,25,17,17],
 "Й":[10,4,17,19,21,25,17],"К":[17,18,20,24,20,18,17],"Е":[31,16,16,30,16,16,31],"О":[14,17,17,17,17,17,14],"М":[17,27,21,21,17,17,17],
 "Н":[17,17,17,31,17,17,17],"Р":[30,17,17,30,16,16,16],"С":[15,16,16,16,16,16,15],
 "Т":[31,4,4,4,4,4,4],"Ы":[17,17,17,29,21,21,29]
};
export function sign(w:Pick<FrontWall,"lod"|"reverse"|"wall">,tag:string,text:string,u:number,y:number,width:number,height:number,ink:Ink,depth=.114){
 // Excessive fascia projection can hide raised letters. Callers with a deep
 // eave place the glyph plane in front of it without changing the wall.
 const sy=height/7,sc=Math.min(width/(text.length*6-1),sy*1.72);if(!Number.isFinite(sc)||sc<.021)return;
 if(w.lod==="far"){w.wall(tag,"signBand",ink,u-width*.34,u+width*.34,y+height*.30,y+height*.62,depth-.006);return;}
 const dir=w.reverse?-1:1,off=(text.length*6-1)*sc*.5;
 for(const [i,c] of [...text].entries())for(const [row,bits] of (glyphs[c]??[]).entries()){
  for(let x=0;x<5;){if(!(bits&(1<<(4-x)))){x++;continue;}let q=x+1;while(q<5&&(bits&(1<<(4-q))))q++;
   const a=u+dir*((i*6+x)*sc-off),b=u+dir*((i*6+q)*sc-off);
   w.wall(tag+".glyph"+i+"."+row+"."+x,"raisedSign",ink,Math.min(a,b),Math.max(a,b),y+(6-row)*sy,y+(7-row)*sy,depth);x=q;
  }
 }
}
