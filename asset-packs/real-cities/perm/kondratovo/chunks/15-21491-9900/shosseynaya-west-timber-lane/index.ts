import type {Ink,Survey,XYZ,XZ} from "../../../../../construction/observed-model";

type W=readonly [number,number,number,number,number,number];
type Profile=readonly (readonly [number,number])[];
type Plate={id:string;row:number;refs:readonly number[];a:XZ;b:XZ;profile:Profile;roof:Ink;wall:Ink;cap:number|null};
const cottage=(p:Plate)=>p;
const larch=cottage({id:"2001222137",row:385,refs:[1758789389,1758789383],a:[610.801,1250.413],b:[614.927,1244.702],profile:[[0,4.52],[.5,6.53],[1,4.52]],roof:"weatheredAnthraciteRoof",wall:"shopWalnut",cap:6});
const mansard=cottage({id:"1580110894",row:738,refs:[1759223026,1758789367],a:[534.929,1209.746],b:[539.372,1202.448],profile:[[0,4.14],[.19,5.85],[.5,6.58],[.81,5.85],[1,4.14]],roof:"agedBrownRibbedMetal",wall:"agedBrownRibbedMetal",cap:6});
const cream=cottage({id:"1580367234",row:822,refs:[1758789389,1758789383],a:[620.641,1226.259],b:[625.402,1220.548],profile:[[0,3.05],[.5,5.84],[1,3.05]],roof:"roof",wall:"creamSlat",cap:null});
const yellow=cottage({id:"1580109614",row:823,refs:[1759223012,1758789367],a:[570.194,1185.595],b:[574.955,1179.567],profile:[[0,3.25],[.5,5.76],[1,3.25]],roof:"brownSlateRoof",wall:"yablokovaMuralOutline",cap:null});
export const shosseynayaWestTimberEvidence=[larch,mansard,cream,yellow] as const;
const profiles=new Map(shosseynayaWestTimberEvidence.map(p=>[p.id,p]));
const up:XYZ=[0,1,0];
const lerp=(a:XZ,b:XZ,t:number):XZ=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
function across(p:Plate,q:XZ) {
 const dx=p.b[0]-p.a[0],dz=p.b[1]-p.a[1];
 return ((q[0]-p.a[0])*dx+(q[1]-p.a[1])*dz)/(dx*dx+dz*dz);
}
const segments=(p:Plate)=>p.profile.slice(0,-1).map(([v,h],i)=>[v,h,...p.profile[i+1]!] as const);
function roofY(p:Plate,t:number) {
 const sites=segments(p);
 const [a,h,b,H]=sites.find(([_,__,r])=>t<=r)??sites.at(-1)!;
 return h+(H-h)*Math.max(0,Math.min(1,(t-a)/(b-a)));
}
const pos=(p:XZ,y:number,o:XZ):XYZ=>[p[0]-o[0],y,p[1]-o[1]];
function clip(poly:readonly XZ[],p:Plate,v:number,sign:number){
 const out:XZ[]=[];
 for(let i=0;i<poly.length;i++){
  const a=poly[i]!,b=poly[(i+1)%poly.length]!,x=(across(p,a)-v)*sign,y=(across(p,b)-v)*sign;
  if(x>=0)out.push(a);
  if((x<0&&y>0)||(x>0&&y<0))out.push(lerp(a,b,x/(x-y)));
 }
 return out;
}
/** Only cuts input triangles at crease planes. End strips extend mathematical
 * side intervals instead of clipping the exact archive outline to a nominal box. */
function roofs(d:Survey,p:Plate,triangles:readonly number[][],o:XZ){
 const k="kondratovo.shosseynaya.west.b"+p.id+".roof",ss=segments(p);
 for(const q of triangles){
  const tri:[[number,number],[number,number],[number,number]]=[[q[0]!,q[1]!],[q[2]!,q[3]!],[q[4]!,q[5]!]];
  for(const [i,[a,,b]] of ss.entries()){
   const lo=i===0?tri:clip(tri,p,a,1),poly=i===ss.length-1?lo:clip(lo,p,b,-1);
   const v=(t:XZ)=>pos(t,roofY(p,across(p,t)),o);
   for(let j=1;j<poly.length-1;j++)d.tri(k,"observedWestTimberRoof",p.roof,v(poly[0]!),v(poly[j]!),v(poly[j+1]!),up);
  }
 }
}
const outlines:Readonly<Record<string,readonly XZ[]>>={
 [cream.id]:[[620.641,1226.259],[625.402,1220.548],[640.314,1232.291],[635.871,1238.319]],
 [yellow.id]:[[570.194,1185.595],[574.955,1179.567],[582.887,1185.597],[578.444,1191.625],[577.492,1190.99]],
};
function face(d:Survey,p:Plate,i:number,w:W,o:XZ,upper:boolean){
 const [bottom,top,x,z,X,Z]=w,a:XZ=[x,z],b:XZ=[X,Z],len=Math.hypot(X-x,Z-z),dx=(X-x)/len,dz=(Z-z)/len,normal:XYZ=[dz,0,-dx];
 const k="kondratovo.shosseynaya.west.b"+p.id+".wall"+i;
 const pt=(u:number,h:number,n=0):XYZ=>[x+dx*u+dz*n-o[0],h,z+dz*u-dx*n-o[1]];
 const rect=(tag:string,ink:Ink,u:number,v:number,h:number,H:number,n=0)=>{
  if(v-u>.003&&H-h>.003)d.quad(k+"."+tag,tag,ink,pt(u,h,n),pt(v,h,n),pt(v,H,n),pt(u,H,n),normal);
 };
 const pane=(u:number,v:number,h:number,H:number)=>{
  rect("windowCasing",p===cream?"shopWalnut":"sill",u-.052,v+.052,h-.05,H+.05,.027);
  rect("windowPane","smokeGlass",u,v,h,H,.044);
  if(d.lod!=="far")rect("mullion","frame",(u+v)*.5-.018,(u+v)*.5+.018,h,H,.056);
 };
 if(upper){
  const s=across(p,a),t=across(p,b),eave=p.profile[0]![1],anchors=[0,...p.profile.slice(1,-1).map(([g])=>(g-s)/(t-s)).filter(v=>v>0&&v<1).sort((a,b)=>a-b),1];
  for(let j=1;j<anchors.length;j++){
   const L=anchors[j-1]!,R=anchors[j]!,H=roofY(p,s+L*(t-s)),h=roofY(p,s+R*(t-s));
   rect("wallBody",p.wall,L*len,R*len,bottom,eave);
   d.quad(k+".gable","documentedGableFinish",p===yellow||p===cream?"agedBrownRibbedMetal":p.wall,pt(L*len,eave),pt(R*len,eave),pt(R*len,h),pt(L*len,H),normal);
  }
  if((p===larch&&i===12)||(p===mansard&&i===11)||(p===cream&&i===2)||(p===yellow&&i===0)){
   const h=p===larch?4.54:p===mansard?4.40:eave+.18,H=h+(p===mansard?1.02:.66);
   if(Math.min(roofY(p,s+.37*(t-s)),roofY(p,s+.63*(t-s)))>H+.07)pane(len*.37,len*.63,h,H);
  }
  return;
 }
 if(p===larch){
  rect("darkTimberWall","umber",0,len,.18,top);
  rect("plinth","darkBrick",0,len,0,.18);
  if(i===3){rect("garageDoorSurround","shopCharcoal",len*.17,len*.83,.14,2.52,.045);rect("closedGarageDoor","door",len*.21,len*.79,.19,2.47,.063);}
  if(d.lod==="near")for(let y=.32;y<2.72;y+=.18)rect("timberCourse","agedBrownRibbedMetal",.03,len-.03,y,y+.021,.019);
 }else {
  rect("paintedWall",p.wall,0,len,.27,top);
  rect("baseCourse","seamConcrete",0,len,0,.27);
  if((p===cream&&(i===2||i===3))||(p===yellow&&(i===0||i===1))){
   pane(len*.22,len*.30,.83,2.22);if(len>8)pane(len*.49,len*.56,.83,2.22);
   if(len>12)pane(len*.77,len*.83,.83,2.22);
  }
 }
}
/** Detailed renderer preserves existing source caps and footprints outside these two signed roof tops. */
export function drawWestTimberRoofs(d:Survey,id:string,roofTops:readonly number[][],o:XZ){
 const p=profiles.get(id);if(!p||p.cap===null)return false;
 roofs(d,p,roofTops.filter(t=>t[0]===p.cap).map(t=>t.slice(1)),o);return true;
}
export function paintWestTimberMeasured(d:Survey,id:string,i:number,w:W,o:XZ){
 const p=profiles.get(id);if(!p||p.cap===null)return false;
 if(w[0]>0){face(d,p,i,w,o,true);return true;}
 if(p===larch&&[1,2,3,9].includes(i)){face(d,p,i,w,o,false);return true;}
 return false;
}
export function drawWestTimberPlanOwners(d:Survey,id:string,plans:readonly number[][],o:XZ){
 const p=profiles.get(id),ring=outlines[id];
 if(!p||p.cap!==null||!ring)return false;
 const eave=p.profile[0]![1];
 for(let i=0;i<ring.length;i++){
  const a=ring[i]!,b=ring[(i+1)%ring.length]!;
  face(d,p,i,[0,eave,...a,...b],o,false);
  face(d,p,i,[eave,eave,...a,...b],o,true);
 }
 roofs(d,p,plans,o);return true;
}

export {across as projectedRoofCoordinate,roofY as evaluatedRoofHeight,roofs as drawPhotoRoofSlices};
export type {Plate as PhotoRoofPlate};
