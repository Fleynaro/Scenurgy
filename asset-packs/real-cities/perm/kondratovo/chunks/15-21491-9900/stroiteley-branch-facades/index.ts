import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";

type FaceKind="mintLoggia"|"yellowLoggia"|"yellowBlindGable";
type Wall=readonly [number,number,number,number,number,number];
interface FacadeEvidence {
 readonly refs:readonly number[];
 readonly walls:Readonly<Record<number,FaceKind>>;
}
/** Authored from the signed wall/photographic station directions; no corners,
 * heights, or roof caps of the MapToGame source envelope are replaced. */
export const stroiteleyBranchFacades:Readonly<Record<string,FacadeEvidence>>={
 "1562720954":{refs:[1691905406,1691905392],walls:{0:"mintLoggia",9:"mintLoggia"}},
 "1562720955":{refs:[1691905352,1691905423,1691905435],walls:{16:"yellowLoggia",18:"yellowLoggia",32:"yellowBlindGable"}},
};
const clamped=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));

/** The recessed end of the yellow block is visibly opaque; it must not get
 * the base-facade builder's default windows. Lower entryways remain unchanged
 * unless independently located; there are no new generic door markers. */
export function paintStroiteleyBranchFace(d:Survey,id:string,i:number,raw:Wall,o:XZ):boolean {
 const kind=stroiteleyBranchFacades[id]?.walls[i];if(!kind)return false;
 const [lo,hi,x,z,X,Z]=raw,l=Math.hypot(X-x,Z-z);
 const tx=(X-x)/l,tz=(Z-z)/l,n:XYZ=[tz,0,-tx],k="kondratovo.stroiteley.branch.b"+id+".face"+i;
 const pt=(u:number,y:number,nm=0):XYZ=>[x+tx*u+tz*nm-o[0],y,z+tz*u-tx*nm-o[1]];
 const rect=(tag:string,ink:Ink,a:number,b:number,h:number,H:number,p=0)=>{
  if(b-a>.009&&H-h>.009)d.quad(k+"."+tag,tag,ink,pt(a,h,p),pt(b,h,p),pt(b,H,p),pt(a,H,p),n);
 };
 const levels=Math.round((hi-lo)/3),far=d.baseFacadeLod==="far",detail=d.baseFacadeLod==="near";
 const rows=far?Math.min(3,levels):levels,h=(hi-lo)/rows,blind=kind==="yellowBlindGable",mint=kind==="mintLoggia";
 const plinth=lo===0?.37:0;
 if(plinth)rect("plinth","baseGray",0,l,0,plinth);
 const tintY=hi-(mint?12:6);
 rect("creamPanel","chalk",0,l,lo+plinth,tintY);
 rect("paintedUpperPanel",mint?"mint":"honey",0,l,tintY,hi-.22);
 rect("roofParapetBand","chalk",0,l,hi-.22,hi);
 for(let row=0;row<rows;row++){
  const y=lo+row*h,windowBase=y+h*.33,glassTop=y+h*.8;
  if(!far&&row>0)rect("panelJoint","sill",.01,l-.01,y-.027,y+.006,.009);
  if(blind){
   if(!far&&row===0)for(let u=l/3;u<l-.3;u+=l/3)rect("blindPanelJoint","sill",u-.019,u+.019,lo+plinth,hi-.22,.013);
   continue;
  }
  const pace=mint?6.25:7.1,slots=clamped(Math.round(l/pace),1,7),pitch=l/slots;
  for(let place=0;place<slots;place++){
   const u=(place+.36)*pitch,span=Math.min(mint?1.98:1.04,pitch*(mint?.305:.245)),u0=u-span,u1=u+span;
   const lower=y+h*.16,split=y+h*.43,upper=y+h*.83,depth=mint?.46:.39;
   const lip=Math.min(.30,span*.16),p0=u0+lip,p1=u1-lip;
   const face=(material:Ink,tag:string,a:number,b:number,p:number,P:number,H:number,h0:number,away:XYZ)=>
    d.quad(k+"."+tag,tag,material,pt(a,h0,p),pt(b,h0,P),pt(b,H,P),pt(a,H,p),away);
   if(far){
    rect("loggiaApron","baseGray",u0,u1,lower,split,.04);
    rect("loggiaGlass","smokeGlass",u0,u1,split,upper,.047);
   }else{
    // One chamfer at each end reads as a rounded Soviet panel loggia
    // without adding subdivided curves to every balcony in 7–9 storeys.
    for(const [a,b,p,P] of [[u0,p0,.025,depth],[p0,p1,depth,depth],[p1,u1,depth,.025]] as const){
     face("baseGray","loggiaApron",a,b,p,P,split,lower,n);
     face("smokeGlass","loggiaGlass",a,b,p,P,upper,split,n);
    }
    const below:XYZ=[0,-1,0];
    d.quad(k+".loggiaSoffit","loggiaSoffit","baseGray",pt(u0,lower,.025),pt(p0,lower,depth),pt(p1,lower,depth),pt(u1,lower,.025),below);
    if(detail){
     const panes=mint?5:3;
     for(let j=0;j<=panes;j++){
      const bar=p0+(p1-p0)*j/panes;
      rect("whiteLoggiaMullion","frame",bar-.016,bar+.016,split+.008,upper,depth+.008);
     }
    }
   }
   const wu=(place+.815)*pitch,w=Math.min(.54,pitch*.11);
   rect("unitWindowFrame","frame",wu-w-.047,wu+w+.047,windowBase-.042,glassTop+.042,.023);
   rect("unitWindow","glass3",wu-w,wu+w,windowBase,glassTop,.039);
   if(detail)rect("windowMeetingRail","frame",wu-.018,wu+.018,windowBase,glassTop,.051);
  }
 }
 return true;
}
