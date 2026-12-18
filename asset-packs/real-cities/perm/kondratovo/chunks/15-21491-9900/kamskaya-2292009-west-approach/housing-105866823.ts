import type {Survey,XZ,XYZ} from "../../../../../construction/observed-model";
import {wallFrame,type SourceShell} from "../kamskaya-south-frontages/facade-frame";

export const observedKamskayaBrickWalkUp={
 id:"105866823",row:1419,part:"105866823",stations:[1759222495,1759222499,1759222503,1691908153],
 roofY:12,wallY:9.55,east:0,south:3,
} as const;
const mix=(a:XZ,b:XZ,t:number):XZ=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];

/** Pale Soviet brick/slab with three horizontal red joints between the
 * visible window pairs. Only the two photographed elevations are detailed. */
export function drawKamskayaBrickWalkUp(s:Survey,id:string,g:SourceShell,o:XZ):boolean{
 const p=observedKamskayaBrickWalkUp;
 if(id!==p.id||g.walls.length!==4||g.plans.length||g.walls.some(([lo,hi])=>lo!==0||hi!==12)||g.tops.some(([y])=>y!==12))return false;
 const k="kondratovo.kamskaya.older-brick-walk-up.b"+id;
 for(const [i,seg] of g.walls.entries()){
  const f=wallFrame(s,k+".wall"+i,seg,o),{face,inset,len}=f;
  face("plinth","observedKamskayaApartmentPlinth","panelConcrete",0,len,0,.62);
  face("brick","observedKamskayaPaleBrickWall","pale",0,len,.62,p.wallY-.19);
  face("gable-frieze","observedKamskayaEavesFrieze",i===0||i===3?"russet":"seamConcrete",0,len,p.wallY-.19,p.wallY);
  if(i!==p.east&&i!==p.south)continue;
  const east=i===p.east;
  const u=east?[.063,.139,.227,.317,.405,.506,.620,.696,.783,.868,.940]:[.30,.64];
  for(const [floor,y] of [1.71,4.59,7.44].entries()){
   for(const [j,t] of u.entries()){
    if(!east&&floor===0)continue; // Street vegetation obscures this ground-level end.
    const c=t*len,w=east?(j===4||j===8?1.54:1.28):1.24;
    if(s.lod!=="far")inset("window"+floor+"-"+j,"smokeGlass",c,w,y-.57,y+.65,"frame",2);
    // The thin red-brick lines are masonry, not floating stripes across glass.
    const a=c+w/2+.11,b=Math.min(len-.15,a+(east?1.14:.58));
    if(east)for(let band=0;band<3;band++)face("red-brick-joints","observedKamskayaRedBrickBelt","russet",a,b,y-.39+band*.32,y-.25+band*.32,.008);
   }
  }
 }
 const [a,b,c,d]=g.walls.map(v=>[v[2]!,v[3]!] as XZ) as [XZ,XZ,XZ,XZ];
 const aa=mix(a,d,.5),bb=mix(b,c,.5),l=mix(aa,bb,.15),r=mix(aa,bb,.85);
 const V=([x,z]:XZ,y:number=p.wallY):XYZ=>[x-o[0],y,z-o[1]];
 const A=V(a),B=V(b),C=V(c),D=V(d),L=V(l,p.roofY),R=V(r,p.roofY);
 // All four sloping panels project to precisely the original quadrilateral.
 s.quad(k+".roof","observedKamskayaHippedZinc","fadedZincRoof",A,B,R,L,[0,1,0]);
 s.quad(k+".roof","observedKamskayaHippedZinc","fadedZincRoof",C,D,L,R,[0,1,0]);
 s.tri(k+".roof","observedKamskayaHippedZinc","fadedZincRoof",B,C,R,[0,1,0]);
 s.tri(k+".roof","observedKamskayaHippedZinc","fadedZincRoof",D,A,L,[0,1,0]);
 return true;
}
