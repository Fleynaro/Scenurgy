import type {Survey,XYZ,XZ} from "../../../../../construction/observed-model";
import {shopWall,type ShopWall} from "./surface";

export const WestStoreObservation={id:"3908399380",refs:[1758789826,1758789819],row:325,annexRow:334,sourceTop:5,eaveEstimate:3.72,ridgeEstimate:5.82} as const;
const a:XZ=[744.108,1273.916],b:XZ=[749.186,1267.571],c:XZ=[759.061,1275.506],e:XZ=[753.943,1281.534];
const mix=(p:XZ,q:XZ):XZ=>[(p[0]+q[0])*.5,(p[1]+q[1])*.5];
const p=(v:XZ,y:number,o:XZ):XYZ=>[v[0]-o[0],y,v[1]-o[1]];
const up:XYZ=[0,1,0];
export function drawWestStoreRoof(d:Survey,id:string,o:XZ){
 if(id!==WestStoreObservation.id)return false;
 const k="kondratovo.stroiteley.west-store",h=WestStoreObservation.eaveEstimate,H=WestStoreObservation.ridgeEstimate,u=mix(a,b),v=mix(e,c);
 d.quad(k+".roof","evidenceOfGabledShop","brownSlateRoof",p(a,h,o),p(e,h,o),p(v,H,o),p(u,H,o),up);
 d.quad(k+".roof","evidenceOfGabledShop","brownSlateRoof",p(u,H,o),p(v,H,o),p(c,h,o),p(b,h,o),up);
 if(d.lod!=="far")d.rod(k+".ridge","ridgeCapping","weatheredAnthraciteRoof",p(u,H,o),p(v,H,o),.040,.041,5);
 return true;
}
export function drawWestStoreWall(d:Survey,id:string,i:number,w:ShopWall,o:XZ){
 if(id!==WestStoreObservation.id||!(i===1||i===2||i>=6))return false;
 const k="kondratovo.stroiteley.west-store.wall"+i,f=shopWall(d,k,w,o),l=f.len,h=WestStoreObservation.eaveEstimate,H=WestStoreObservation.ridgeEstimate;
 if(w[0]===0){
   f.rect("paleBlockShopWall","stone",0,l,.24,3);
   f.rect("concreteBase","seamConcrete",0,l,0,.24);
   if(i===2){
    f.rect("verticalClaretAccent","marketRoseFascia",l*.27,l*.65,0,3,.016);
    for(const [u,v] of [[.15,.28],[.66,.81]] as const)f.glazed("streetFacingDisplay",l*u,l*v,.30,2.50,"shopCharcoal");
    f.glazed("observedShopEntrance",l*.43,l*.57,.035,2.39,"shopCharcoal");
    f.rect("storeSignBand","shopCharcoal",l*.39,l*.61,2.44,2.67,.048);
    // Keep hardware and threshold on the original entrance side. No invented public route.
    d.quad(k+".landing","observedShopLanding","pavement",f.pt(l*.33,.019,.016),f.pt(l*.68,.019,.016),f.pt(l*.68,.019,1.14),f.pt(l*.33,.019,1.14),up);
    if(d.lod!=="far"){
     for(const u of [.34,.67]){
      const x=u*l;
      d.rod(k+".entryRail","entranceHandrail","zinc",f.pt(x,.72,.11),f.pt(x,.65,1.08),.023,.024,6);
      for(const r of [.11,1.08])d.rod(k+".entryRail","entranceHandrail","zinc",f.pt(x,.024,r),f.pt(x,r>.5?.65:.72,r),.022,.023,6);
     }
    }
   }else{
    f.glazed("sideWindow",l*.19,l*.33,.94,2.20,"creamSlat");
    f.glazed("sideWindow",l*.63,l*.76,.94,2.20,"creamSlat");
   }
   return true;
 }
 f.rect("upperPaleSheet","stone",0,l,3,h);
 f.rect("eaveFascia","shopWalnut",0,l,h-.067,h+.043,.021);
 if(i===7||i===9)d.tri(k+".gable","roofGableFace","stone",f.pt(0,h),f.pt(l,h),f.pt(l*.50,H),f.normal);
 if(i===9){
  f.rect("gableClaretAccent","marketRoseFascia",l*.36,l*.62,3,h+.63,.019);
  f.glazed("atticShopWindow",l*.443,l*.548,h+.28,h+.98,"shopCharcoal");
 }
 return true;
}
