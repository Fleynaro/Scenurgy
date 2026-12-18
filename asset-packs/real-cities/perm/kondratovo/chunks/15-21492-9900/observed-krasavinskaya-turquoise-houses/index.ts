import type {Ink,Survey,XZ,XYZ} from "../../../../../construction/observed-model";

type Wall=readonly [number,number,number,number,number,number];
const hip="1580102954",gable="6790829304",up:XYZ=[0,1,0];
const a="2025-09-15:1408505610_648843649_23_1758788806",b="2025-09-15:1408504226_648841100_23_1758788415";
const c="2025-09-15:1408507704_648846132_23_1758788814",d="2025-09-15:1408505503_648839864_23_1758788406";
const e="2025-09-15:1408504292_648855477_23_1758789786", f="2026-09-15:1408500200_648857318_23_1788410848";
const g="2025-09-15:1408501554_648857174_23_1758789792";

/** The source plate remains 3m. Ridges are visual estimates from parallax,
 * not archived heights or derived from pixels as if surveyed. */
export const krasavinskayaTurquoiseEvidence={
 [hip]:{source:[["15/21491/9900",320],["15/21492/9900",697]],plate:3,ridge:6.42,refs:[a,b,c,d,e],walls:[3,9,10]},
 [gable]:{source:[["15/21491/9900",327]],plate:3,ridge:5.25,refs:[a,c,e,f,g],walls:[0]},
} as const;
export type TurquoiseOwner=keyof typeof krasavinskayaTurquoiseEvidence;
const owns=(id:string):id is TurquoiseOwner=>id===hip||id===gable;
const key=(id:string)=>"kondratovo.krasavinskaya.pitched.b"+id;
const midpoint=(a:XZ,b:XZ):XZ=>[(a[0]+b[0])/2,(a[1]+b[1])/2];

/** Substitute only the original owner cap. Keep the stitched signed ENU ring,
 * including its archive bay and both sub-tile seam edges. */
export function drawKrasavinskayaTurquoiseRoof(s:Survey,id:string,wall:readonly Wall[],origin:XZ):boolean{
 if(!owns(id)||wall.length!==(id===hip?14:4))return false;
 const plate=wall[0]![1],ridge=krasavinskayaTurquoiseEvidence[id].ridge;
 if(plate!==3||wall.some((w,i)=>w[0]!==0||w[1]!==plate||w[4]!==wall[(i+1)%wall.length]![2]||w[5]!==wall[(i+1)%wall.length]![3]))return false;
 const rim=wall.map(([, ,x,z])=>[x,z] as const),[ox,oz]=origin;
 const v=(p:XZ,y:number):XYZ=>[p[0]-ox,y,p[1]-oz];
 const roof:Ink=id===hip?"weatheredTealRoof":"weatheredGreenRoof";
 const name=id===hip?"observedKrasavinskayaHip":"observedKrasavinskayaGable";
 const tri=(a:XZ,h:number,b:XZ,H:number,c:XZ,j:number)=>s.tri(key(id)+".roof",name,roof,v(a,h),v(b,H),v(c,j),up);
 let h1:XZ,h2:XZ;
 if(id===hip){
  h1=[893.804,1488.015];h2=[898.175,1493.224];
  // Two ridge ends split the exact ring into two radial fans. The two
  // seam triangles attach the fans to each other without duplicate caps.
  for(let i=0;i<rim.length;i++)tri(rim[i]!,plate,rim[(i+1)%rim.length]!,plate,i<9?h1:h2,ridge);
  tri(rim[0]!,plate,h1,ridge,h2,ridge);
  tri(rim[9]!,plate,h2,ridge,h1,ridge);
 }else{
  const [a,b,c,d]=rim as [XZ,XZ,XZ,XZ];
  h1=midpoint(a,b);h2=midpoint(c,d);
  tri(b,plate,c,plate,h2,ridge);tri(b,plate,h2,ridge,h1,ridge);
  tri(d,plate,a,plate,h1,ridge);tri(d,plate,h1,ridge,h2,ridge);
 }
 if(s.baseFacadeLod==="near"&&!s.wholeDistrictPreview){
  s.rod(key(id)+".ridge","observedKrasavinskayaRidgeSpline",roof,v(h1,ridge-.035),v(h2,ridge-.035),.035,.035,5);
 }
 return true;
}

/** Walls retain their source plane; only observed viewing sides get windows.
 * No inferred doors, porch, interior, private routes or extra owner are emitted. */
export function paintKrasavinskayaTurquoiseWall(s:Survey,id:string,index:number,w:Wall,origin:XZ):boolean{
 if(!owns(id)||w[0]!==0||w[1]!==3)return false;
 const [lo,hi,x,z,X,Z]=w,[ox,oz]=origin,l=Math.hypot(X-x,Z-z),dx=(X-x)/l,dz=(Z-z)/l;
 if(!Number.isFinite(dx)||!Number.isFinite(dz))return false;
 const k=key(id)+".w"+index,n:XYZ=[dz,0,-dx],lod=s.wholeDistrictPreview?"far":s.baseFacadeLod;
 const pt=(u:number,y:number,nudge=0):XYZ=>[x-ox+dx*u+dz*nudge,y,z-oz+dz*u-dx*nudge];
 const rect=(tag:string,ink:Ink,a:number,b:number,y:number,Y:number,d=0)=>{
  if(b-a>.001&&Y-y>.001)s.quad(k+"."+tag,tag,ink,pt(a,y,d),pt(b,y,d),pt(b,Y,d),pt(a,Y,d),n);
 };
 const plaster:Ink=id===hip?"civicCream":"chalk";
 rect("observedKrasavinskayaMasonry",plaster,0,l,lo+.37,hi);
 rect("observedKrasavinskayaPlinth","seamConcrete",0,l,lo,lo+.37);
 const glazing=(f:number,width:number,y:number,Y:number,dark=false)=>{
  const a=f*l-width/2,b=f*l+width/2;
  rect("observedKrasavinskayaCasing",dark?"shopCharcoal":"frame",a-.062,b+.062,y-.053,Y+.051,.024);
  rect("observedKrasavinskayaGlass",dark?"glass2":"smokeGlass",a,b,y,Y,.030);
  if(lod==="near"&&!dark){
   rect("observedKrasavinskayaMullion","frame",f*l-.030,f*l+.030,y,Y,.039);
   rect("observedKrasavinskayaSill","sill",a-.095,b+.095,y-.089,y-.055,.039);
  }
 };
 if(id===hip){
  const lights=index===10?[.265,.725]:index===3?[.48]:index===9?[.54]:[];
  for(const [i,t] of lights.entries())glazing(t,index===10?.99:.72,hi-1.42,hi-.48,i===1&&index===10);
 }else if(index===0||index===2){
  s.tri(k+".gable","observedKrasavinskayaGableMasonry",plaster,pt(0,hi),pt(l,hi),pt(l/2,krasavinskayaTurquoiseEvidence[gable].ridge),n);
  if(index===0)for(const t of [.34,.68])glazing(t,.61,hi+.27,hi+.83,true);
 }
 if(lod!=="far")rect("observedKrasavinskayaEave",id===hip?"weatheredTealRoof":"weatheredGreenRoof",0,l,hi-.073,hi,.014);
 return true;
}