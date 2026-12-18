import {Survey,observedCard,type Ink,type XYZ,type XZ} from "../../../../../construction/observed-model";
import type {IndustrialSource} from "../../15-21491-9901/vodoprovodnaya-industrial/industrial-shell";
import {sceneFrame,outside} from "../vodoprovodnaya-brick-front/source-frame";
type Span=readonly [left:number,right:number];
type HeightRange=readonly [bottom:number,top:number];
type Mode="serviceBlock"|"metalBlock";
interface Style {
 readonly heading:string;readonly description:string;
 readonly mode:Mode;readonly wall:Ink;readonly roof:Ink;readonly viewedEdges:readonly number[];
 readonly stations:readonly string[];
}
/**
 * Two public elevations with the same source measuring contract, not one
 * parametric replacement for the individual frontages. The style here
 * selects only documented banding and a limited geometric cladding pass.
 */
export function terminalBuilder(src:IndustrialSource,style:Style){
 const frame=sceneFrame(src),{a,origin,ownerCell}=frame;
 const stem="kondratovo.vodoprovodnaya.terminal."+src.id;
 function shape(s:Survey,local:boolean,detailed:boolean){
  let visibleGlazing=0,observedServiceLeaves=0;
  const point=(p:XZ,y:number):XYZ=>[p[0]-(local?origin[0]:0),y,p[1]-(local?origin[1]:0)];
  for(const [j,g] of src.parts.entries())for(const [i,f] of g.fragments.entries()){
   const h=g.heightM,k=stem+"."+j+"."+i;
   for(const [m,p] of f.polygons.entries())for(const [y,z,t] of p.top)
    s.tri(k+".cap."+m,"sourceRoof",style.roof,point(a(p.ring[y!]!),h),point(a(p.ring[z!]!),h),point(a(p.ring[t!]!),h),[0,1,0]);
   for(const [m,l] of f.walls.entries())for(let n=1;n<l.length;n++){
    const x=a(l[n-1]!),y=a(l[n]!),dx=y[0]-x[0],dz=y[1]-x[1],w=Math.hypot(dx,dz);if(w<.002)continue;
    const u:XZ=[dx/w,dz/w],v=outside(x,y,f.polygons.map(g=>g.ring)),no:XYZ=[v[0],0,v[1]],wall=k+".wall."+m+"."+n;
    const pos=(u0:number,y:number,d=0)=>point([x[0]+u[0]*u0+v[0]*d,x[1]+u[1]*u0+v[1]*d],y);
    const rect=(role:string,ink:Ink,l:number,r:number,b:number,t:number,d=0)=>{
     if(r-l>1e-5&&t-b>1e-5)s.quad(wall+"."+role,role,ink,pos(l,b,d),pos(r,b,d),pos(r,t,d),pos(l,t,d),no);
    };
    const infill=(sill:number,top:number,withOpenings:readonly Span[],lo:number,hi:number,finish:Ink,open:Ink)=>{
     let prev=0;
     for(const [l,r] of withOpenings){
      rect("pouredWall",finish,prev,l,sill,top);
      rect("pouredWall",finish,l,r,sill,lo);
      rect("pouredWall",finish,l,r,hi,top);
      const hasFrame=s.lod!=="far",pad=hasFrame?.063:0;
      if(hasFrame){
       rect("revealJamb","frame",l,l+pad,lo,hi,-.018);
       rect("revealJamb","frame",r-pad,r,lo,hi,-.018);
       rect("revealHead","frame",l+pad,r-pad,hi-pad,hi,-.018);
       rect("revealSill","sill",l+pad,r-pad,lo,lo+pad,-.018);
      }
      rect("industrialGlazing",open,l+pad,r-pad,lo+pad,hi-pad,-.063);
      if(s.lod==="near")rect("oneMullion","frame",(r+l)/2-.023,(r+l)/2+.023,lo+pad,hi-pad,-.017);
      prev=r;visibleGlazing++;
     }
     rect("pouredWall",finish,prev,w,sill,top);
    };
    const seen=detailed&&style.viewedEdges.includes(m)&&w>5;
    if(style.mode==="serviceBlock"){
     // Exterior appearance only: two pale service leaves do not register an
     // entrance/path, openable door or route into a fenced industrial area.
     const y0=.26,y1=3.63;
     rect("darkerFoundation","seamConcrete",0,w,0,y0);
     if(seen&&m===2){
      const holes:Span[]=[[w*.092,w*.252],[w*.278,w*.438]];
      let a=0;
      for(const [l,r] of holes){
       rect("serviceFooting","pale",a,l,y0,y1);
       rect("serviceFooting","pale",l,r,3.04,y1);
       rect("serviceLeaf","shutterBuff",l,r,y0,3.04,-.048);
       if(s.lod==="near"){
        rect("leafPanel","panelConcrete",l+.07,r-.07,2.38,2.64,-.037);
        rect("meetingStile","seamConcrete",(l+r)*.5-.026,(l+r)*.5+.026,y0,2.38,-.035);
       }
       a=r;observedServiceLeaves++;
      }
      rect("serviceFooting","pale",a,w,y0,y1);
      const l=w*.066,r=w*.452,c=(l+r)*.5,t=4.37,pitch=3.52,ext=s.lod==="far"?.04:.61;
      s.tri(wall+".servicePediment","plainServicePediment","seamConcrete",pos(l,pitch,ext),pos(r,pitch,ext),pos(c,t,ext),no);
      s.quad(wall+".shedFlashing","lightCanopyRoof","fadedZincRoof",pos(l,pitch,ext),pos(l,pitch,0),pos(c,t,0),pos(c,t,ext),[0,1,0]);
      s.quad(wall+".shedFlashing","lightCanopyRoof","fadedZincRoof",pos(c,t,ext),pos(c,t,0),pos(r,pitch,0),pos(r,pitch,ext),[0,1,0]);
     }else rect("serviceFooting","pale",0,w,y0,y1);
     if(seen&&m===2){
      const count=s.lod==="far"?6:10;
      const spans=Array.from({length:count},(_,i):Span=>{
       const c=w*(i+.64)/(count+.29),width=s.lod==="far"?1.43:1.04;
       return [c-width/2,c+width/2];
      });
      const bands:readonly HeightRange[]=[[3.63,6.12],[6.12,8.80]];
      for(const [b,t] of bands)infill(b,t,spans,b+.63,b+1.93,"deepBrick","glass2");
     }else rect("upperMasonry","deepBrick",0,w,3.63,8.80);
     rect("eaveBand",style.roof,0,w,8.80,h);
    }else{
     rect("lowStoneFooting","seamConcrete",0,w,0,.52);
     if(seen){
      const fractions=m===3?(s.lod==="far"?[.22,.55,.77]:[.16,.24,.35,.47,.59,.72,.84]):[.62],width=m===3?.89:1.46;
      const spans=fractions.map((f):Span=>[f*w-width*.5,f*w+width*.5]);
      infill(.52,3.18,spans,1.42,2.5,"fadedZincRoof","glass3");
     }else rect("sheetWall",style.wall,0,w,.52,3.18);
     rect("sheetWall",style.wall,0,w,3.18,h-.28);
     rect("lightEave",seen?"sill":"seamConcrete",0,w,h-.28,h);
    }
   }
  }
  return {sourceGroup:src.id,maxSourceHeightM:src.parts[0]!.heightM,visibleGlazing,observedServiceLeaves,archiveEntrances:0,verifiedPublicStations:style.stations.length};
 }
 const place=(s:Survey,cell?:string,detailed=true)=>{
  if(cell!==undefined&&cell!==ownerCell)return;
  return shape(s,false,detailed);
 };
 const card=observedCard("perm-kondratovo-vodoprovodnaya-terminal-"+src.id,style.heading,"Пермь / Кондратово / Водопроводная",
  style.description,lod=>{const s=new Survey(lod);return s.model(shape(s,true,true));});
 return {src,frame,place,card} as const;
}