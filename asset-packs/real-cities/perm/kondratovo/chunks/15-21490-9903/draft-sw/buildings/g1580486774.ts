import {southwestDraft,type SouthwestDraw} from "../builder";
import type {XYZ, XZ} from "../../../../../../construction/observed-model";

/** No. 52's visible green gable can be separated from roofs along the same sightline
 * using the parallax AND the apparent vertical span across several archived public stations.
 * This is a provisional silhouette with only its public-facing upper window modelled. */
const archive=southwestDraft({id:"1580486774",number:"52",parts:{"1580486774":"residential"}});
export const g1580486774:SouthwestDraw=(s,g,mode="panorama")=>{
 if(mode==="archive")return archive(s,g,mode);
 const part=g.parts[0],poly=part?.polys[0],source=poly?.rings[0];
 // The source is a surveyed four-corner envelope. Guard against silently applying this
 // fixed-face recipe to a later revision with another topology or another geographic owner.
 if(g.id!=="1580486774"||g.parts.length!==1||part?.id!=="1580486774"||
  !source||source.length!==4||poly?.rings.length!==1)return archive(s,g,mode);
 const p=source.map(([x,z]):XZ=>[x/100,z/100]);
 const eave=5.45,ridge=7.65,front=[p[3]!,p[0]!] as const,back=[p[2]!,p[1]!] as const;
 const mid=(a:XZ,b:XZ):XZ=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
 const to=(q:XZ,h:number):XYZ=>[q[0],h,q[1]];
 const fm=mid(...front),bm=mid(...back),c=mid(fm,bm),up:XYZ=[0,1,0];
 const id="swDraft.g1580486774.p1580486774";
 for(let i=0;i<4;i++){const a=p[i]!,b=p[(i+1)%4]!,fc=mid(a,b);
  const out:XYZ=[fc[0]-c[0],0,fc[1]-c[1]];const face=i===3;
  s.quad(id+(face?".gableWall":".unseenWall"),face?"partialPhotoWall":"inferredDraftWall",face?"shutterBuff":"pale",
   to(a,0),to(b,0),to(b,eave),to(a,eave),out);
 }
 for(const [j,end] of [front,back].entries()){
  const m=mid(...end);s.tri(id+".gable"+j,j===0?"partialPhotoGable":"inferredDraftGable",
    j===0?"shutterBuff":"pale",to(end[0],eave),to(end[1],eave),to(m,ridge),[m[0]-c[0],0,m[1]-c[1]]);
 }
 for(let side=0;side<2;side++)s.quad(id+".roof"+side,"partialPhotoPitchedRoof","weatheredGreenRoof",
   to(front[side]!,eave),to(back[side]!,eave),to(bm,ridge),to(fm,ridge),up);
 if(s.lod==="far")return;
 // An isolated double-leaf attic opening is positively visible; the lower facade is behind a boundary.
 const dx=front[1][0]-front[0][0],dz=front[1][1]-front[0][1],len=Math.hypot(dx,dz),u:XZ=[dx/len,dz/len];
 let n:XZ=[-u[1],u[0]];if(n[0]*(fm[0]-c[0])+n[1]*(fm[1]-c[1])<0)n=[-n[0],-n[1]];
 const f=(t:number,y:number,d:number):XYZ=>[fm[0]+u[0]*t+n[0]*d,y,fm[1]+u[1]*t+n[1]*d];
 const normal:XYZ=[n[0],0,n[1]];
 s.quad(id+".atticTrim","partialPhotoWindowFrame","sill",f(-.63,5.47,.014),f(.63,5.47,.014),f(.63,6.85,.014),f(-.63,6.85,.014),normal);
 for(const k of [-1,1]){const x=k*.275;s.quad(id+".atticPane"+(k+1),"partialPhotoWindowPane","glass2",f(x-.225,5.59,.022),f(x+.225,5.59,.022),f(x+.225,6.74,.022),f(x-.225,6.74,.022),normal);}
 if(s.lod==="near"){
  // Only the observed gable face receives horizontal cladding, clipped inside its rake.
  for(let i=0;i<5;i++){const y=eave+i*.34,w=len*.5*(1-(y-eave)/(ridge-eave));if(w<.3)continue;
   for(const [a,b] of [[-w,-.66],[.66,w]])if(b!>a!)
    s.quad(id+".gableCourse","partialPhotoSiding","stone",f(a!,y,.012),f(b!,y,.012),f(b!,y+.024,.012),f(a!,y+.024,.012),normal);
  }
 }
};
