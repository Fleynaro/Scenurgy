import type {GalleryMesh} from "@scenurgy/asset-sdk";
import {streetParking} from "./parking";
/** Debug-only ruler, never pavement paint or a vehicle. The source stores native metres and
 * geographic clockwise yaw. Receiving the optional game cell generates just its own marks. */
export function parkingPoseGuides(cell?:string):GalleryMesh[]{
 return streetParking.slots.filter(s=>!cell||"x"+Math.floor(s.position[0]/96)+"-z"+Math.floor(s.position[2]/96)===cell).map(s=>{
 const angle=s.yawDegrees*Math.PI/180,fx=Math.sin(angle),fz=Math.cos(angle),[cx,,cz]=s.position;
 const p:number[]=[],n:number[]=[],idx:number[]=[],y=.156;
 const at=(u:number,v:number)=>[cx+u*fx+v*fz,y,cz+u*fz-v*fx] as const;
 function tri(a:readonly[number,number],b:readonly[number,number],c:readonly[number,number]){
  let b1=b,c1=c;const a1=at(...a),bb=at(...b),cc=at(...c);
  if((bb[2]-a1[2])*(cc[0]-a1[0])-(bb[0]-a1[0])*(cc[2]-a1[2])<0){b1=c;c1=b;}
  const i=p.length/3;p.push(...a1,...at(...b1),...at(...c1));n.push(0,1,0,0,1,0,0,1,0);idx.push(i,i+1,i+2);
 }
 function rect(u:number,v:number,w:number,h:number){const l=Math.min(u,u+w),r=Math.max(u,u+w),b=Math.min(v,v+h),t=Math.max(v,v+h);
  tri([l,b],[r,b],[r,t]);tri([l,b],[r,t],[l,t]);}
 const halfL=1.9,halfW=.81;
 for(const a of [-1,1])for(const b of [-1,1]){rect(a*halfL,b*halfW,-a*.58,-b*.10);rect(a*halfL,b*halfW,-a*.10,-b*.48);}
 // A visible long axis does not establish which end was the front.
 if("headingPolarityReviewed" in s&&s.headingPolarityReviewed===false)rect(-.91,-.10,1.82,.20);
 else{rect(-.72,-.10,1.26,.2);tri([.46,-.37],[1.15,0],[.46,.37]);}
 const reserved=s.access==="reserved-accessible",review=s.access!=="ordinary";
 return {part:"diagnostic/virtual-parking/"+s.id,material:reserved?"review-reserved-accessible":review?"review-measurement":"review-pose",color:reserved?[.18,.48,1]:review?[1,.53,.05]:[.06,.77,.80],
   positions:new Float32Array(p),normals:new Float32Array(n),indices:new Uint16Array(idx)};
 });
}
