import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";

type Wall=readonly [number,number,number,number,number,number];
type Style="roundLoggias"|"plainEnd"|"whiteBows";
type Evidence=Readonly<{style:Style;refs:readonly string[]}>;
const {west,south,small}={"west":["2025-09-15:1408494431_648862778_23_1758789809","2025-09-15:1408496835_648861015_23_1758789804","2026-09-15:1408494026_648864550_23_1788409503"],"south":["2025-09-15:1408500241_648877785_23_1758789873","2025-09-15:1408502657_648875999_23_1758789880","2025-09-15:1408497849_648879705_23_1758789864","2025-09-15:1408505127_648874078_23_1758789890"],"small":["2025-09-15:1408499299_648859049_23_1758789797","2026-09-15:1408500200_648857318_23_1788410848","2025-09-15:1408501554_648857174_23_1758789792"]} as const;
export const krasavinskayaWestPavilionFaces:Readonly<Record<string,Evidence>>={
 "1562720954.7":{style:"roundLoggias",refs:west},
 "1562720954.8":{style:"plainEnd",refs:[west[2],"2025-09-15:1408492093_648864733_23_1758789814"]},
 "1562720955.0":{style:"whiteBows",refs:[south[0],south[2],south[3]]},
 "1562720955.2":{style:"whiteBows",refs:[south[0],"2026-09-15:1408502823_648877525_23_1788408304"]},
 "1562720955.4":{style:"whiteBows",refs:[south[0],south[1],south[2]]},
 "1562720955.6":{style:"whiteBows",refs:[south[1],south[3]]},
 "1562720955.8":{style:"whiteBows",refs:[south[3]]},
};
export const krasavinskayaWhitePavilion={id:"4123370382",source:["15/21491/9900",326],plate:3,estimatedTop:3.56,refs:small,seen:[0,1,3]} as const;
const up:XYZ=[0,1,0];

/** Only photograph-readable surfaces. Curved glazed banks are closed against
 * their original signed plane, so no standalone floating slab is emitted. */
export function paintKrasavinskayaWestPavilionFace(s:Survey,id:string,index:number,w:Wall,origin:XZ):boolean {
 const e=krasavinskayaWestPavilionFaces[id+"."+index];if(!e)return false;
 const [lo,hi,x,z,X,Z]=w,l=Math.hypot(X-x,Z-z),dx=(X-x)/l,dz=(Z-z)/l,h=hi-lo;
 if(l<2.8||h<2.9)return false;
 const n:XYZ=[dz,0,-dx],k="kondratovo.krasavinskaya.westPavilion.b"+id+".w"+index;
 const lod=s.wholeDistrictPreview?"far":s.baseFacadeLod,near=lod==="near",far=lod==="far";
 const pt=(u:number,y:number,d=0):XYZ=>[x+dx*u+dz*d-origin[0],y,z+dz*u-dx*d-origin[1]];
 const rect=(tag:string,ink:Ink,a:number,b:number,y:number,Y:number,d=0)=>{
  if(b-a>.007&&Y-y>.007)s.quad(k+"."+tag,tag,ink,pt(a,y,d),pt(b,y,d),pt(b,Y,d),pt(a,Y,d),n);
 };
 const plinth=lo===0?.37:lo;
 rect("signedLightConcrete",e.style==="plainEnd"?"civicCream":"chalk",0,l,plinth,hi);
 if(plinth>lo)rect("baseConcretePlinth","civicFoundation",0,l,lo,plinth);
 const bases=Math.round(h/3),rows=far?Math.min(bases,4):bases,step=h/rows;
 if(e.style==="plainEnd"){
  if(!far)for(let f=1;f<rows;f++){const y=lo+f*step;rect("blindPanelJoint","sill",.01,l-.01,y-.023,y+.006,.009);}
  return true;
 }
 const shorter=e.style==="whiteBows",balance=shorter?(l>10?[.24,.72]:[.34]):[.12,.315,.528,.718,.91];
 const relief=far?.034:near?.46:.25,bow=far?0:near?.21:.12;
 const store=(e.style==="roundLoggias"&&lo===0),storeA=l*.329,storeB=l*.423;
 const light=(a:number,b:number,y:number,Y:number)=>{
  if(b-a<.08)return;
  rect("windowCasing","frame",a-.041,b+.041,y-.052,Y+.036,.032);
  rect("plainFacadeGlass","glass3",a,b,y,Y,.041);
  if(near)rect("windowCenterRail","frame",(a+b)*.5-.017,(a+b)*.5+.017,y,Y,.050);
 };
 if(store){
  // Visible glazing only: no signage, interior or new navigable doorway.
  rect("groundFloorShopGlass","smokeGlass",storeA,storeB,.64,2.38,.037);
  rect("groundFloorShopHeader","baseGray",storeA,storeB,2.38,2.57,.039);
  if(!far)for(let i=1;i<4;i++){const u=storeA+(storeB-storeA)*i/4;rect("shopfrontMullion","frame",u-.023,u+.023,.64,2.36,.049);}
 }
 for(let f=0;f<rows;f++){
  const y=lo+f*step,L=y+.15*step,M=y+.42*step,T=y+.83*step;
  if(near&&f>0)rect("panelJoint","sill",.01,l-.01,y-.023,y+.006,.009);
  for(const [j,c] of balance.entries()){
   const half=shorter?Math.min(l*.167,2.10):l*.047;
   const a=l*c-half,b=l*c+half;
   if(a<.03||b>l-.03||(!f&&store&&a<storeB+.04&&b>storeA-.04))continue;
   const segments=near?5:far?1:3;
   const u=(i:number)=>a+(b-a)*i/segments,d=(i:number)=>relief+bow*Math.sin(Math.PI*i/segments);
   for(let i=0;i<segments;i++){
    const A=u(i),B=u(i+1),q=d(i),r=d(i+1);
    const out:XYZ=[dz*(B-A)-dx*(r-q),0,-dx*(B-A)-dz*(r-q)];
    const glaze:Ink=(near&&i===segments-1&&((f+j)%3===0))?"glass3":"smokeGlass";
    const draw=(name:string,ink:Ink,S:number,U:number,v=0)=>s.quad(k+"."+name,name,ink,pt(A,S,q+v),pt(B,S,r+v),pt(B,U,r+v),pt(A,U,q+v),out);
    draw("bowedMetalApron",shorter?"sill":"baseGray",L,M);
    draw("bowedLoggiaRibbon",glaze,M,T,.008);
    if(!far){
     s.quad(k+".soffit","attachedBowSoffit","baseGray",pt(A,L),pt(B,L),pt(B,L,r),pt(A,L,q),[0,-1,0]);
     s.quad(k+".upperLip","attachedBowTop",shorter?"sill":"baseGray",pt(A,T),pt(B,T),pt(B,T,r),pt(A,T,q),up);
     const w=Math.min(.036,(B-A)*.15),start=i===0?.009:0;
     const at=(f:number)=>q+(r-q)*f/(B-A);
     s.quad(k+".paneRail","bowedPVCMullion","frame",pt(A+start,M,at(start)+.018),pt(A+start+w,M,at(start+w)+.018),
      pt(A+start+w,T,at(start+w)+.018),pt(A+start,T,at(start)+.018),out);
    }
   }
   if(!far)for(const [u,sign] of [[a,-1],[b,1]] as const)
    s.quad(k+".side","attachedBowReturn","baseGray",pt(u,L),pt(u,L,relief),pt(u,T,relief),pt(u,T),[dx*sign,0,dz*sign]);
  }
  const ordinary=shorter?(l>10?[.49,.94]:[.78]):[.21,.42,.625,.81];
  for(const c of ordinary){
   const u=l*c,half=Math.min(.58,l*.063);
   if(u-half<=.046||u+half>=l-.046||(!f&&store&&u-half<storeB+.07&&u+half>storeA-.07))continue;
   light(u-half,u+half,M+.03,T-.07);
  }
 }
 return true;
}

/** One unchanged signed plan. Panoramas show a low shed roof and three
 * pale outer sides; no unobserved mechanism, door or compound scenery. */
export function drawKrasavinskayaWhitePavilion(s:Survey,id:string,wall:readonly Wall[],origin:XZ):boolean{
 if(id!==krasavinskayaWhitePavilion.id||wall.length!==4||wall.some((w,i)=>w[0]!==0||w[1]!==3||w[4]!==wall[(i+1)%4]![2]||w[5]!==wall[(i+1)%4]![3]))return false;
 const key="kondratovo.krasavinskaya.whitePavilion.b"+id;
 const pts=wall.map(([, ,x,z])=>[x,z] as const),y=[3.04,3.56,3.56,3.04] as const,
    v=(p:XZ,h:number):XYZ=>[p[0]-origin[0],h,p[1]-origin[1]];
 const lod=s.wholeDistrictPreview?"far":s.baseFacadeLod;
 for(const [i,p] of pts.entries()){
  const j=(i+1)%4,q=pts[j]!,dx=q[0]-p[0],dz=q[1]-p[1],l=Math.hypot(dx,dz),n:XYZ=[dz/l,0,-dx/l];
  const known=krasavinskayaWhitePavilion.seen.some(face=>face===i);
  s.quad(key+".wall."+i,"pavilionSignedOuterPanel",known?"chalk":"baseGray",v(p,.12),v(q,.12),v(q,y[j]!-.14),v(p,y[i]!-.14),n);
  s.quad(key+".plinth."+i,"pavilionPlinth","seamConcrete",v(p,0),v(q,0),v(q,.12),v(p,.12),n);
  s.quad(key+".fascia."+i,"pavilionDarkFascia","weatheredAnthraciteRoof",v(p,y[i]!-.14),v(q,y[j]!-.14),v(q,y[j]!),v(p,y[i]!),n);
  if(known&&lod!=="far")for(let t=.58;t<2.9;t+=.58){
   const h=t+.013,a=[p[0]+n[0]*.017,p[1]+n[2]*.017] as const,b=[q[0]+n[0]*.017,q[1]+n[2]*.017] as const;
   s.quad(key+".sheet."+i,"pavilionPanelJoint","sill",v(a,t),v(b,t),v(b,h),v(a,h),n);
  }
 }
 s.quad(key+".roof","pavilionObservedShedRoof","weatheredAnthraciteRoof",v(pts[0]!,y[0]),v(pts[1]!,y[1]),v(pts[2]!,y[2]),v(pts[3]!,y[3]),up);
 return true;
}