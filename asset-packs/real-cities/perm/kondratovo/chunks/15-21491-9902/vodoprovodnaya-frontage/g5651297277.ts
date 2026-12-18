
import {observedCard,Survey,type XYZ,type XZ,type Ink} from "../../../../../construction/observed-model";
import {baseFacadeStyle,paintBaseFacade} from "../../../construction/base-facade";
import receipt from "./g5651297277.source.json";
import {drawReviewedEastFace,reviewedEastEdge} from "./east-public-wall";
export const vodoprovodnayaHousingSource=receipt.source;
const src=receipt.source;
const named="kondratovo.vodoprovodnaya."+src.id;
type Box=readonly [number,number,number,number];
const ext=(a:readonly (readonly number[])[]):Box=>[Math.min(...a.map(p=>p[0]!)),Math.min(...a.map(p=>p[1]!)),Math.max(...a.map(p=>p[0]!)),Math.max(...a.map(p=>p[1]!))];
const points=src.parts.flatMap(p=>p.fragments.flatMap(f=>f.polygons.flatMap(g=>g.ring)));
const q=ext(points),C:XZ=[(q[0]+q[2])*.5,(q[1]+q[3])*.5];
export const vodoprovodnayaHousingCell=`x${Math.floor(C[0]/96)}-z${Math.floor(C[1]/96)}`;
export const vodoprovodnayaHousingBounds:Readonly<Record<string,Box>>=Object.freeze({
 [vodoprovodnayaHousingCell]:[q[0]-.0002,q[1]-.0002,q[2]+.0002,q[3]+.0002],
});
const view=[677.99247,576.82371] as const;
const looks={
 "5650953427":{wall:"baseGray",stripe:"warmBand",accentU:.18},
 "5650954577":{wall:"shopCharcoal",stripe:"chalk",accentU:.72},
 "5650955007":{wall:"deepBrick",stripe:"baseGray",accentU:.53},
} as const satisfies Record<string,{wall:Ink;stripe:Ink;accentU:number}>;
/** Primary housing volumes are the signed source file. Only a visibly facing
 * elevation gets the 2026 photo's cladding and bay rhythm. Five segments of the two east walls use jointly verified 2026 views; hidden returns remain neutral. */
function shape(s:Survey,local:boolean,detailed:boolean){
 let featured=0,eastReviewedWalls=0,eastReviewedBanks=0;
 const at=(p:readonly number[],Y:number):XYZ=>[p[0]!-(local?C[0]:0),Y,p[1]!-(local?C[1]:0)];
 for(const [j,g] of src.parts.entries())for(const [i,f] of g.fragments.entries()){
  const H=g.heightM;if(H==null)continue;
  const key=named+"."+j+"."+i,v=looks[g.id as keyof typeof looks];
  for(const [m,p] of f.polygons.entries())for(const [a,b,c] of p.top)
   s.tri(key+".roof."+m,"sourceRoof","roof",at(p.ring[a!]!,H),at(p.ring[b!]!,H),at(p.ring[c!]!,H),[0,1,0]);
  for(const [m,r] of f.physicalWallRuns.entries())for(let k=1;k<r.length;k++){
   const a=r[k-1]!,b=r[k]!,l=Math.hypot(b[0]!-a[0]!,b[1]!-a[1]!);if(l<1e-5)continue;
   const u:XZ=[(b[0]!-a[0]!)/l,(b[1]!-a[1]!)/l],n:XZ=[-u[1],u[0]], no:XYZ=[n[0],0,n[1]];
   const origin=at(a,0),wall=key+".w"+m+"."+k;
   const east=detailed?reviewedEastEdge(g.id,f.tile,f.index,m,k):undefined;
   if(east){eastReviewedWalls++;eastReviewedBanks+=drawReviewedEastFace(s,wall,origin,u,[-n[0],-n[1]],l,H,east);continue;}
   if(!detailed||!v||((view[0]-(a[0]!+b[0]!)*.5)*n[0]+(view[1]-(a[1]!+b[1]!)*.5)*n[1])<7||l<1.6){
    s.quad(wall,"sourceWall","baseGray",origin,at(b,0),at(b,H),at(a,H),no);
    continue;
   }
   if(s.lod==="far"||l<4){
    paintBaseFacade(s,{id:wall,a:[origin[0],origin[2]],b:[at(b,H)[0],at(b,H)[2]],outward:n,top:H,blank:l<2},
     baseFacadeStyle(src.id,H,undefined,"urban-residential",{wall:v.wall,glass:"glass3",floors:16,accentPattern:"none"}));
    continue;
   }
   const p=(x:number,y:number,d=0):XYZ=>[origin[0]+u[0]*x-n[0]*d,y,origin[2]+u[1]*x-n[1]*d];
   const rect=(id:string,ink:Ink,a:number,b:number,c:number,d:number,depth=0)=>{
    if(b-a<1e-6||d-c<1e-6)return;
    s.quad(wall+"."+id,id,ink,p(a,c,depth),p(b,c,depth),p(b,d,depth),p(a,d,depth),no);
   };
   const rows=16,base=2.9,dy=(H-base-.21)/rows,M=Math.max(2,Math.round(l/2.95)),dx=l/M;
   rect("neutralPlinth","seamConcrete",0,l,0,.52);
   rect("closedSiteBase",v.wall,0,l,.52,base);
   rect("coping","baseGray",0,l,H-.21,H);
   for(let j=0;j<rows;j++){
    const y=base+j*dy,hi=y+dy, wy=y+.36,wh=hi-.38;
    for(let i=0;i<M;i++){
     const a=i*dx,b=a+dx,focus=Math.abs((i+.5)/M-v.accentU)<.16,side=focus?v.stripe:v.wall;
     const trim=Math.min(.57,dx*(focus?.23:.17)),p0=a+trim,p1=b-trim*.86;
     rect("verticalPanel",side,a,p0,y,hi);
     rect("verticalPanel",side,p1,b,y,hi);
     rect("panelApron",side,p0,p1,y,wy);
     rect("panelHead",side,p0,p1,wh,hi);
     const ink:Ink=(i*17+j*11+m)%8===0?"glass3":focus?"glass":"glass2";
     rect("recessedGlazing",ink,p0,p1,wy,wh,.034);
     if(s.lod==="near"){
      const mid=(p0+p1)*.5;
      rect("narrowFrame",focus?"frame":"zinc",mid-.025,mid+.025,wy,wh,.023);
     }
     featured++;
    }
   }
  }
 }
 return {sourceGroup:src.id,sourceParts:src.parts.length,maxHeightM:48,registeredEntrances:src.archiveEntranceCount,windowBanks:featured,eastReviewedWalls,eastReviewedBanks,
  evidence:"2026 street view, selected apparent elevations; no ready-state claim or access through construction fence"};
}
export function drawVodoprovodnayaHousing(s:Survey,cell?:string,detailed=true){
 if(cell!==undefined&&cell!==vodoprovodnayaHousingCell)return;
 return shape(s,false,detailed);
}
export const vodoprovodnayaHousingCard=observedCard("perm-kondratovo-vodoprovodnaya-5","Пермь / Кондратово / Водопроводная, 5","Пермь / Кондратово / Водопроводная",
 "Четыре исходных объёма жилой группы; достоверно видимые фасады обработаны по панораме, закрытый подход не добавлен.",lod=>{const s=new Survey(lod);return s.model(shape(s,true,true));});
