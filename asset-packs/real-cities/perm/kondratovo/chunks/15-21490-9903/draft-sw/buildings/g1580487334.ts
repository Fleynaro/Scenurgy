import {southwestDraft,type SouthwestDraw} from "../builder";
import type {XYZ,XZ} from "../../../../../../construction/observed-model";

/** No.19 has a measured plan but no recorded height. Two public, tree-screened
 * views support a pale upper gable and dark pitched roof, not a fully observed
 * house. Keep the missing-height archival reference strictly flat on request. */
const flat=southwestDraft({id:"1580487334",number:"19",parts:{"1580487334":"residential"}});
export const g1580487334:SouthwestDraw=(s,g,mode="panorama")=>{
 const p=g.parts[0],poly=p?.polys[0],loop=poly?.rings[0];
 if(mode==="archive"||g.id!=="1580487334"||g.parts.length!==1||p?.h!==null||p.id!==g.id||
    p.polys.length!==1||!loop||loop.length!==4||poly?.rings.length!==1)return flat(s,g,mode);
 const ring=loop.map(([e,n]):XZ=>[e/100,n/100]);
 const front=[ring[1]!,ring[2]!] as const,back=[ring[0]!,ring[3]!] as const;
 const V=(p:XZ,y:number):XYZ=>[p[0],y,p[1]];
 const mix=(a:XZ,b:XZ,t:number):XZ=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
 // Projecting the observed apex azimuth onto this existing east face puts
 // the ridge at 0.666 of that edge. The two eaves are substantially obscured;
 // a single representative elevation is preferable to a fake measured asymmetry.
 const ridge=9.90,eave=6.55,f=mix(...front,.666),b=mix(...back,.666);
 const mid=mix(mix(...front,.5),mix(...back,.5),.5),up:XYZ=[0,1,0],id="swDraft.g1580487334.p1580487334";
 for(let i=0;i<4;i++){const a=ring[i]!,c=ring[(i+1)%4]!,m=mix(a,c,.5);
  s.quad(id+".unseenLowerWall","inferredDraftWall","stone",V(a,0),V(c,0),V(c,eave),V(a,eave),[m[0]-mid[0],0,m[1]-mid[1]]);}
 for(const [end,peak,verified] of [[front,f,true],[back,b,false]] as const){
  s.tri(id+(verified?".eastGable":".unseenGable"),verified?"partialPhotoGable":"inferredDraftGable",verified?"chalk":"stone",
   V(end[0],eave),V(end[1],eave),V(peak,ridge),[peak[0]-mid[0],0,peak[1]-mid[1]]);}
 for(const side of [0,1] as const)s.quad(id+".pitch"+side,"partialPhotoPitchedRoof","roof",
  V(front[side],eave),V(back[side],eave),V(b,ridge),V(f,ridge),up);
 if(s.lod==="far")return;
 // The eastern street view resolves a light rake against the dark roof.
 // Keep it coplanar to the roof silhouette; don't invent a door, window
 // count, fence or lower-floor treatment behind mature trees.
 const ae=front[1][0]-front[0][0],an=front[1][1]-front[0][1],m=Math.hypot(ae,an),n:XZ=[-an/m,ae/m];
 const on=(p:XZ,h:number):XYZ=>[p[0]+n[0]*.013,h,p[1]+n[1]*.013];
 for(const side of [0,1] as const){const a=front[side];
  s.quad(id+".eastRake"+side,"partialPhotoGableRake","sill",on(a,eave),on(f,ridge),
   on(f,ridge-.105),on(a,eave-.105),[n[0],0,n[1]]);}
};
