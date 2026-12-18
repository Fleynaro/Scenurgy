import {Survey,type XYZ,type XZ} from "../../../../../construction/observed-model";

/** Public footway around the photographed turn of road 3495268. Station t is measured
 * along the original centreline, never by placing an unrelated straight fence in front
 * of the playground. This short visible run does not extrapolate private parcel limits
 * or add gates, entrances or building access. */
export const streetSideSurvey={
 sourceStreet:"3495268",cell:"x-2-z1",range:[35,91],
 axis:[[-192,123.97],[-181.34,142.56],[-174.36,153.66],[-170.19,158.74],[-164.48,162.55],[-154.96,166.99],[-114.33,181.95],[-96,188.47]],
 photos:[{station:"1408392038_648981026_23_1759223503",yaw:101,pitch:-2,hfov:76,
  roadCornerPx:[[106,315],[155,348],[215,384],[308,429]],walkFarEdgePx:[[137,313],[202,344],[312,375],[453,402]],grassFarEdgePx:[[184,303],[304,334],[408,354],[555,378]]},
  {station:"1408394710_648979409_23_1759223498",yaw:149,pitch:-2,hfov:76,
   roadCornerPx:[[90,401],[260,423],[405,441]],walkFarEdgePx:[[62,373],[262,386],[490,400],[670,420]],grassFarEdgePx:[[90,366],[395,377],[545,390]]},
  {station:"1408397448_648978454_23_1759223495",yaw:-160,pitch:-2,hfov:76,look:"independent northern view of the same pale street railing"}],
 heightSource:"Image-based estimate; physical kerb, strip end, rail heights and spacing are not survey-grade",
} as const;
const a=streetSideSurvey.axis, lengths=a.slice(1).map((b,i)=>Math.hypot(b[0]-a[i]![0],b[1]-a[i]![1])),ds=[0];
for(const l of lengths)ds.push(ds.at(-1)!+l);
function point(t:number,side:number,y:number):XYZ {
 let j=0;while(j<lengths.length-1&&t>ds[j+1]!+1e-8)j++;
 const b=a[j]!,c=a[j+1]!,l=lengths[j]!,dx=(c[0]-b[0])/l,dz=(c[1]-b[1])/l,u=t-ds[j]!;let nx=dz,nz=-dx;
 if(j+1<lengths.length&&Math.abs(t-ds[j+1]!)<1e-7){const h=a[j+2]!,l2=lengths[j+1]!,nx2=(h[1]-c[1])/l2,nz2=-(h[0]-c[0])/l2,k=1+nx*nx2+nz*nz2;nx=(nx+nx2)/k;nz=(nz+nz2)/k;}
 return[b[0]+u*dx+side*nx,y,b[1]+u*dz+side*nz];
}
const lerp=(a:number,b:number,q:number)=>a+(b-a)*q,progress=(t:number)=>Math.max(0,Math.min(1,(t-42)/26));
const walk=(t:number)=>lerp(4.24,4.14,progress(t)),rail=(t:number)=>lerp(5.81,5.51,progress(t));
function blade(s:Survey,id:string,x:XYZ,z:XYZ,side:XZ,width:number){
 const a:XYZ=[x[0]-side[0]*width,x[1],x[2]-side[1]*width],b:XYZ=[x[0]+side[0]*width,x[1],x[2]+side[1]*width],
 c:XYZ=[z[0]+side[0]*width,z[1],z[2]+side[1]*width],d:XYZ=[z[0]-side[0]*width,z[1],z[2]-side[1]*width],normal:XYZ=[-side[1],0,side[0]];
 s.quad(id,"streetRailingSpindle","shutterBuff",a,b,c,d,normal);s.quad(id,"streetRailingSpindle","shutterBuff",d,c,b,a,[-normal[0],0,-normal[2]]);
}
export function drawNorthwestSportFrontage(s:Survey,cell="x-2-z1"){
 if(cell!==streetSideSurvey.cell)return;
 const [start,end]=streetSideSurvey.range,knots=[start,...ds.filter(v=>v>start&&v<end),end];
 const id="nw.sports.publicFront",Y=.105;
 for(let j=1;j<knots.length;j++){const v=knots[j-1]!,w=knots[j]!;
  // End the asphalt at its native half-width and keep the path and the lawn separate.
  // Three measured right-of-centre offsets give a footway under 1.1m. The outer
  // grass strip gently changes width at the curve rather than filling the full lot.
  s.quad(id+".curb"+j,"streetCurb","stone",point(v,3.25,.025),point(w,3.25,.025),point(w,3.25,Y),point(v,3.25,Y),[0,0,1]);
  s.quad(id+".kerbLip"+j,"streetCurb","sill",point(v,3.25,Y),point(w,3.25,Y),point(w,3.38,Y),point(v,3.38,Y),[0,1,0]);
  s.quad(id+".walk"+j,"publicWalk","footwayLinkPaving",point(v,3.38,Y),point(w,3.38,Y),point(w,walk(w),Y),point(v,walk(v),Y),[0,1,0]);
  s.quad(id+".lawn"+j,"grassVerge","roadsideTurf",point(v,walk(v),Y-.012),point(w,walk(w),Y-.012),point(w,rail(w)+.18,Y-.019),point(v,rail(v)+.18,Y-.019),[0,1,0]);
  for(const [band,h] of (s.lod==="far"?[[0,.99]]:[[0,.32],[1,1.10]]) as [number,number][])
   s.rod(id+".cross"+j+"."+band,"streetRailingRail","shutterBuff",point(v,rail(v),h),point(w,rail(w),h),.019,.019,s.lod==="far"?4:6);
 }
 const n=Math.round((end-start)/2.54);
 for(let i=0;i<=n;i++){const t=lerp(start,end,i/n);const f=rail(t);
  s.rod(id+".frame"+i,"streetRailingPost","shutterBuff",point(t,f,.083),point(t,f,1.50),.044,.04,s.lod==="near"?7:5);
  if(s.lod==="far"||i===n)continue;
  const count=s.lod==="near"?12:6,u=lerp(start,end,(i+1)/n);
  for(let k=1;k<=count;k++){const tt=lerp(t,u,k/(count+1)),r=rail(tt),base=point(tt,r,.18),tip=point(tt,r,1.39-.08*Math.sin(k/(count+1)*Math.PI));
   const b=point(tt+.001,r,.18),l=Math.hypot(b[0]-base[0],b[2]-base[2])||1,tan:XZ=[(b[0]-base[0])/l,(b[2]-base[2])/l];
   blade(s,id+".pickets"+i,base,tip,tan,s.lod==="near"?.012:.016);
   if(s.lod==="near")blade(s,id+".pickets"+i,base,tip,[-tan[1],tan[0]],.009);
  }
 }
}
