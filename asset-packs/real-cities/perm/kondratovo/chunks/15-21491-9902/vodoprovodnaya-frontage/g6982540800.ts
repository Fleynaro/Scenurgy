
import {observedCard,Survey,type XYZ,type XZ} from "../../../../../construction/observed-model";
export const shelterSource={
 id:"6982540800",tile:"15/21491/9902",index:802,archiveHeightM:3,
 station:"1408492291_648946111_23_1788420848",
 ring:[[824.268,507.790],[829.982,502.396],[826.491,498.904],[820.777,504.615]] as const,
};
const [a,b,c,d]=shelterSource.ring,keys="kondratovo.sadovyi.shelter6982540800.";
export const shelterCell="x8-z5";
export const shelterBounds={ [shelterCell]:[820.77,498.90,829.99,507.80] as const };
const mix=(p:XZ,q:XZ,t:number):XZ=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t];
/** Observed ribbed open-sided metal enclosure, not a hermetic building.
 * No cars, gate mechanisms or additional parking markings. */
function shape(s:Survey,local=false){
 const mid=mix(a,c,.5),val=(v:XZ,h:number):XYZ=>[v[0]-(local?mid[0]:0),h,v[1]-(local?mid[1]:0)];
 const e=2.39,peak=3,a0=mix(a,d,.5),b0=mix(b,c,.5);
 s.quad(keys+"concreteFloor","shelterFloor","seamConcrete",val(a,.034),val(b,.034),val(c,.034),val(d,.034),[0,1,0]);
 s.quad(keys+"roofNorth","shelterRoof","weatheredAnthraciteRoof",val(a,e),val(b,e),val(b0,peak),val(a0,peak),[0,1,0]);
 s.quad(keys+"roofSouth","shelterRoof","weatheredAnthraciteRoof",val(a0,peak),val(b0,peak),val(c,e),val(d,e),[0,1,0]);
 if(s.lod==="far"){
  s.quad(keys+"sparseScreen","shelterScreen","shopCharcoal",val(a,0),val(b,0),val(b,2),val(a,2),[0,0,1]);
  return;
 }
 for(const v of [a,b,c,d])s.rod(keys+"post","shelterPost","zinc",val(v,.021),val(v,e),.047,.047,6);
 const opening=mix(d,c,.51);
 s.rod(keys+"post","shelterPost","zinc",val(opening,.021),val(opening,e),.043,.043,6);
 for(const [j,[m,n]] of [[a,b],[b,c],[d,opening],[d,a]].entries()){
  const p=m!,q=n!,height=j===2?1.98:2.08;
  const U:XZ=[q[0]-p[0],q[1]-p[1]],l=Math.hypot(...U);const N:XYZ=[-U[1]/l,0,U[0]/l];
  s.quad(keys+"metalScreen."+j,"shelterScreen","shopCharcoal",val(p,.03),val(q,.03),val(q,height),val(p,height),N);
  const step=Math.ceil(l/(s.lod==="near"?.195:.38));
  for(let i=1;i<step;i++){
   const t=mix(p,q,i/step),x:XZ=[t[0]+N[0]*.013,t[1]+N[2]*.013];
   s.rod(keys+"metalRib."+j,"shelterSheetRib","darkBlue",val(x,.035),val(x,height),.013,.013,4);
  }
  s.rod(keys+"lintelRail","shelterLintel","zinc",val(p,e),val(q,e),.029,.029,5);
 }
 s.rod(keys+"openFrame","shelterLintel","zinc",val(d,e),val(c,e),.033,.033,6);
}
export function drawVodoprovodnayaShelter(s:Survey,cell?:string){if(cell===undefined||cell===shelterCell)shape(s);}
export const vodoprovodnayaShelterCard=observedCard("perm-kondratovo-sadovyi-shelter-6982540800","Пермь / Кондратово / хозяйственный навес","Пермь / Кондратово / Водопроводная",
 "Открытый металлический навес по панораме. Исходный контур и высота сохранены.",lod=>{const s=new Survey(lod);shape(s,true);return s.model({sourceGroup:shelterSource.id,evidence:shelterSource.station});});
